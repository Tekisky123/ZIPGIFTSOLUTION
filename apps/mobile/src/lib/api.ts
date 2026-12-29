import { useMobileAuthStore } from '../stores/auth-store';

export interface MobileApiErrorDetails {
  fieldErrors?: Record<string, string[]>;
  formErrors?: string[];
}

export interface MobileApiEnvelope<T> {
  success: boolean;
  data?: T;
  meta?: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
    hasMore?: boolean;
    nextCursor?: string | null;
  };
  error?: { code: string; message: string; details?: MobileApiErrorDetails | unknown };
}

/**
 * Resolves full media URLs returned by the API (such as /uploads/...) against
 * the currently configured API host so both Android Emulator & LAN phones render images cleanly.
 */
export function resolveMediaUrl(url: string | undefined | null): string | null {
  const trimmed = url?.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) {
    const apiBase = useMobileAuthStore.getState().apiBaseUrl;
    if (
      trimmed.startsWith('http://localhost:4000') ||
      trimmed.startsWith('http://127.0.0.1:4000')
    ) {
      const origin = apiBase.replace(/\/api\/v1$/, '');
      return trimmed.replace(/^http:\/\/(?:localhost|127\.0\.0\.1):4000/, origin);
    }
    return trimmed;
  }
  const origin = useMobileAuthStore.getState().apiBaseUrl.replace(/\/api\/v1$/, '');
  return `${origin}${trimmed.startsWith('/') ? '' : '/'}${trimmed}`;
}

export function formatApiError(
  error: MobileApiEnvelope<unknown>['error'] | undefined,
  fallback = 'Something went wrong. Please try again.',
): string {
  if (!error) return fallback;
  const details = error.details as MobileApiErrorDetails | undefined;
  if (details?.fieldErrors) {
    const firstFieldMsg = Object.values(details.fieldErrors).flat().find(Boolean);
    if (firstFieldMsg) return firstFieldMsg;
  }
  if (details?.formErrors?.length) {
    return details.formErrors[0] ?? error.message ?? fallback;
  }
  return error.message || fallback;
}

async function parseJsonSafely<T>(res: Response): Promise<MobileApiEnvelope<T>> {
  const raw = await res.text();
  if (!raw) {
    return {
      success: res.ok,
      ...(res.ok
        ? {}
        : { error: { code: `HTTP_${res.status}`, message: `Server returned status ${res.status}` } }),
    };
  }
  try {
    return JSON.parse(raw) as MobileApiEnvelope<T>;
  } catch {
    return {
      success: false,
      error: {
        code: 'INVALID_RESPONSE',
        message: `Unexpected server response (${res.status})`,
      },
    };
  }
}

let inflightRefresh: Promise<string | null> | null = null;
const inflightGets = new Map<string, Promise<MobileApiEnvelope<unknown>>>();

async function refreshMobileAccessToken(baseUrl: string): Promise<string | null> {
  if (inflightRefresh) return inflightRefresh;

  inflightRefresh = (async () => {
    const state = useMobileAuthStore.getState();
    if (!state.refreshToken) return null;

    try {
      const refreshRes = await fetch(`${baseUrl}/auth/refresh`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Client-Platform': 'mobile',
        },
        body: JSON.stringify({
          portal: state.user?.userType === 'STAFF' ? 'ADMIN' : 'STOREFRONT',
          refreshToken: state.refreshToken,
        }),
      });

      if (refreshRes.ok) {
        const refreshJson = await parseJsonSafely<{
          accessToken: string;
          refreshToken?: string;
        }>(refreshRes);
        if (refreshJson.success && refreshJson.data?.accessToken) {
          await state.setTokens(refreshJson.data.accessToken, refreshJson.data.refreshToken);
          return refreshJson.data.accessToken;
        }
      }
      await state.clearSession();
      return null;
    } catch {
      return null;
    } finally {
      inflightRefresh = null;
    }
  })();

  return inflightRefresh;
}

async function executeMobileFetch<T>(
  path: string,
  options: RequestInit,
): Promise<MobileApiEnvelope<T>> {
  const state = useMobileAuthStore.getState();
  const baseUrl = state.apiBaseUrl;
  const headers = new Headers(options.headers);
  headers.set('X-Client-Platform', 'mobile');
  if (!headers.has('Content-Type') && options.body) {
    headers.set('Content-Type', 'application/json');
  }
  if (state.accessToken) {
    headers.set('Authorization', `Bearer ${state.accessToken}`);
  }

  let res: Response;
  try {
    res = await fetch(`${baseUrl}${path}`, {
      ...options,
      headers,
    });
  } catch {
    return {
      success: false,
      error: {
        code: 'NETWORK_ERROR',
        message: `Unable to reach server (${baseUrl}). Check your internet or Backend API URL in Account.`,
      },
    };
  }

  if (res.status === 401 && state.refreshToken) {
    const newAccessToken = await refreshMobileAccessToken(baseUrl);
    if (newAccessToken) {
      headers.set('Authorization', `Bearer ${newAccessToken}`);
      try {
        res = await fetch(`${baseUrl}${path}`, {
          ...options,
          headers,
        });
      } catch {
        return {
          success: false,
          error: {
            code: 'NETWORK_ERROR',
            message: `Unable to reach server (${baseUrl}). Check your internet or Backend API URL in Account.`,
          },
        };
      }
    }
  }

  return parseJsonSafely<T>(res);
}

export async function mobileApiFetch<T>(
  path: string,
  options: RequestInit = {},
): Promise<MobileApiEnvelope<T>> {
  const method = (options.method ?? 'GET').toUpperCase();
  const isDedupeEligible = method === 'GET' && !options.signal;

  if (isDedupeEligible) {
    const state = useMobileAuthStore.getState();
    const key = `${state.apiBaseUrl}|${state.accessToken?.slice(-12) ?? 'anon'}|${path}`;
    const existing = inflightGets.get(key);
    if (existing) {
      return existing as Promise<MobileApiEnvelope<T>>;
    }
    const reqPromise = executeMobileFetch<T>(path, options).finally(() => {
      inflightGets.delete(key);
    });
    inflightGets.set(key, reqPromise as Promise<MobileApiEnvelope<unknown>>);
    return reqPromise;
  }

  return executeMobileFetch<T>(path, options);
}

export async function mobileFetchBlob(
  path: string,
  options: RequestInit = {},
): Promise<{ ok: true; blob: Blob } | { ok: false; message: string }> {
  const state = useMobileAuthStore.getState();
  const headers = new Headers(options.headers);
  headers.set('X-Client-Platform', 'mobile');
  if (!headers.has('Content-Type') && options.body) {
    headers.set('Content-Type', 'application/json');
  }
  if (state.accessToken) {
    headers.set('Authorization', `Bearer ${state.accessToken}`);
  }
  try {
    const res = await fetch(`${state.apiBaseUrl}${path}`, { ...options, headers });
    if (!res.ok) {
      const parsed = await parseJsonSafely<unknown>(res);
      return { ok: false, message: formatApiError(parsed.error, 'Request failed') };
    }
    const blob = await res.blob();
    return { ok: true, blob };
  } catch {
    return { ok: false, message: 'Network error while downloading PDF' };
  }
}
