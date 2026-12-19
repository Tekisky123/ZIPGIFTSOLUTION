import { PORTALS } from '@gso/shared';
import { usePosAuthStore } from '../stores/pos-auth-store';

export const POS_API_BASE = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000/api/v1';

let inflightRefresh: Promise<string | null> | null = null;

async function refreshPosAccessToken(): Promise<string | null> {
  if (inflightRefresh) return inflightRefresh;

  inflightRefresh = (async () => {
    try {
      const res = await fetch(`${POS_API_BASE}/auth/refresh`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ portal: PORTALS.POS }),
        credentials: 'include',
      });
      if (!res.ok) return null;
      const json = (await res.json()) as {
        success: boolean;
        data?: { accessToken: string };
      };
      if (json.success && json.data?.accessToken) {
        usePosAuthStore.getState().setAccessToken(json.data.accessToken);
        return json.data.accessToken;
      }
      return null;
    } catch {
      return null;
    } finally {
      inflightRefresh = null;
    }
  })();

  return inflightRefresh;
}

/**
 * Executes a POS API request with automatic single-flight access-token refresh (`portal: 'POS'`)
 * upon 401/expired token. Network errors propagate so offline billing fallback remains intact.
 */
export async function posAuthorizedFetch(
  path: string,
  options: RequestInit = {},
  explicitToken?: string | null,
): Promise<Response> {
  const store = usePosAuthStore.getState();
  const token = explicitToken ?? store.accessToken;

  const headers = new Headers(options.headers);
  if (!headers.has('Content-Type') && options.body) {
    headers.set('Content-Type', 'application/json');
  }
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  let res = await fetch(`${POS_API_BASE}${path}`, {
    ...options,
    headers,
    credentials: 'include',
  });

  if (res.status === 401) {
    const freshToken = await refreshPosAccessToken();
    if (freshToken) {
      headers.set('Authorization', `Bearer ${freshToken}`);
      res = await fetch(`${POS_API_BASE}${path}`, {
        ...options,
        headers,
        credentials: 'include',
      });
    } else {
      usePosAuthStore.getState().clearSession();
    }
  }

  return res;
}
