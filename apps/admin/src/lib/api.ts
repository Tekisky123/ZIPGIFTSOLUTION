import { useAdminAuthStore } from '../stores/auth-store';

const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000/api/v1';

export interface ApiEnvelope<T> {
  success: boolean;
  data?: T;
  meta?: { page: number; limit: number; total: number; totalPages: number };
  error?: { code: string; message: string; details?: unknown };
}

export async function apiFetch<T>(
  path: string,
  options: RequestInit = {}
): Promise<ApiEnvelope<T>> {
  const state = useAdminAuthStore.getState();
  const headers = new Headers(options.headers);
  if (!headers.has('Content-Type') && options.body) {
    headers.set('Content-Type', 'application/json');
  }
  if (state.accessToken) {
    headers.set('Authorization', `Bearer ${state.accessToken}`);
  }
  if (state.activeBranchId && state.activeBranchId !== 'ALL') {
    headers.set('X-Branch-Id', state.activeBranchId);
  }

  try {
    let res = await fetch(`${API_BASE}${path}`, {
      ...options,
      headers,
      credentials: 'include',
    });

    if (res.status === 401 && state.accessToken) {
      const refreshRes = await fetch(`${API_BASE}/auth/refresh`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ portal: 'ADMIN' }),
        credentials: 'include',
      });
      if (refreshRes.ok) {
        const refreshJson = (await refreshRes.json()) as ApiEnvelope<{ accessToken: string }>;
        if (refreshJson.success && refreshJson.data?.accessToken) {
          state.setAccessToken(refreshJson.data.accessToken);
          headers.set('Authorization', `Bearer ${refreshJson.data.accessToken}`);
          res = await fetch(`${API_BASE}${path}`, {
            ...options,
            headers,
            credentials: 'include',
          });
        }
      } else {
        state.clearSession();
      }
    }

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
  const state = useAdminAuthStore.getState();
  const headers = new Headers(options.headers);
  if (!headers.has('Content-Type') && options.body) {
    headers.set('Content-Type', 'application/json');
  }
  if (state.accessToken) {
    headers.set('Authorization', `Bearer ${state.accessToken}`);
  }
  if (state.activeBranchId && state.activeBranchId !== 'ALL') {
    headers.set('X-Branch-Id', state.activeBranchId);
  }

  let res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
    credentials: 'include',
  });

  if (res.status === 401 && state.accessToken) {
    const refreshRes = await fetch(`${API_BASE}/auth/refresh`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ portal: 'ADMIN' }),
      credentials: 'include',
    });
    if (refreshRes.ok) {
      const refreshJson = (await refreshRes.json()) as ApiEnvelope<{ accessToken: string }>;
      if (refreshJson.success && refreshJson.data?.accessToken) {
        state.setAccessToken(refreshJson.data.accessToken);
        headers.set('Authorization', `Bearer ${refreshJson.data.accessToken}`);
        res = await fetch(`${API_BASE}${path}`, {
          ...options,
          headers,
          credentials: 'include',
        });
      }
    } else {
      state.clearSession();
    }
  }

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
