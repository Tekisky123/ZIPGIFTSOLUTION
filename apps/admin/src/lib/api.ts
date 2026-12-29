import { useAdminAuthStore } from '../stores/auth-store';

const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000/api/v1';

export interface ApiEnvelope<T> {
  success: boolean;
  data?: T;
  meta?: { page: number; limit: number; total: number; totalPages: number };
  error?: { code: string; message: string; details?: unknown };
}

let inflightRefresh: Promise<string | null> | null = null;
const inflightGets = new Map<string, Promise<ApiEnvelope<unknown>>>();

function buildAdminHeaders(options: RequestInit, tokenOverride?: string | null): Headers {
  const state = useAdminAuthStore.getState();
  const headers = new Headers(options.headers);
  if (!headers.has('Content-Type') && options.body) {
    headers.set('Content-Type', 'application/json');
  }
  const token = tokenOverride !== undefined ? tokenOverride : state.accessToken;
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }
  if (state.activeBranchId && state.activeBranchId !== 'ALL') {
    headers.set('X-Branch-Id', state.activeBranchId);
  }
  return headers;
}

async function refreshAdminAccessToken(): Promise<string | null> {
  if (inflightRefresh) return inflightRefresh;

  inflightRefresh = (async () => {
    try {
      const refreshRes = await fetch(`${API_BASE}/auth/refresh`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ portal: 'ADMIN' }),
        credentials: 'include',
      });
      if (refreshRes.ok) {
        const refreshJson = (await refreshRes.json()) as ApiEnvelope<{ accessToken: string }>;
        if (refreshJson.success && refreshJson.data?.accessToken) {
          useAdminAuthStore.getState().setAccessToken(refreshJson.data.accessToken);
          return refreshJson.data.accessToken;
        }
      }
      useAdminAuthStore.getState().clearSession();
      return null;
    } catch {
      return null;
    } finally {
      inflightRefresh = null;
    }
  })();

  return inflightRefresh;
}

async function fetchAdminWithRefresh(path: string, options: RequestInit): Promise<Response> {
  const state = useAdminAuthStore.getState();
  const headers = buildAdminHeaders(options);
  let res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
    credentials: 'include',
  });

  if (res.status === 401 && state.accessToken) {
    const newToken = await refreshAdminAccessToken();
    if (newToken) {
      const retryHeaders = buildAdminHeaders(options, newToken);
      res = await fetch(`${API_BASE}${path}`, {
        ...options,
        headers: retryHeaders,
        credentials: 'include',
      });
    }
  }
  return res;
}

export async function apiFetch<T>(
  path: string,
  options: RequestInit = {}
): Promise<ApiEnvelope<T>> {
  const method = (options.method ?? 'GET').toUpperCase();
  const isDedupeEligible = method === 'GET' && !options.signal;

  if (isDedupeEligible) {
    const state = useAdminAuthStore.getState();
    const key = `${state.accessToken?.slice(-12) ?? 'anon'}|${state.activeBranchId ?? ''}|${path}`;
    const existing = inflightGets.get(key);
    if (existing) {
      return existing as Promise<ApiEnvelope<T>>;
    }
    const reqPromise = (async (): Promise<ApiEnvelope<T>> => {
      try {
        const res = await fetchAdminWithRefresh(path, options);
        return (await res.json()) as ApiEnvelope<T>;
      } catch {
        return {
          success: false,
          error: {
            code: 'NETWORK_ERROR',
            message: 'Unable to reach API server. Please ensure the backend is running.',
          },
        };
      } finally {
        inflightGets.delete(key);
      }
    })();
    inflightGets.set(key, reqPromise as Promise<ApiEnvelope<unknown>>);
    return reqPromise;
  }

  try {
    const res = await fetchAdminWithRefresh(path, options);
    return (await res.json()) as ApiEnvelope<T>;
  } catch {
    return {
      success: false,
      error: {
        code: 'NETWORK_ERROR',
        message: 'Unable to reach API server. Please ensure the backend is running.',
      },
    };
  }
}

export async function apiFetchBlob(
  path: string,
  options: RequestInit = {}
): Promise<{ ok: true; blob: Blob } | { ok: false; message: string }> {
  const res = await fetchAdminWithRefresh(path, options);

  if (!res.ok) {
    try {
      const errJson = (await res.json()) as ApiEnvelope<unknown>;
      return { ok: false, message: errJson.error?.message ?? `Request failed (${res.status})` };
    } catch {
      return { ok: false, message: `Request failed (${res.status})` };
    }
  }

  return { ok: true, blob: await res.blob() };
}
