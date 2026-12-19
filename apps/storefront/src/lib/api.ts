import { useCustomerAuthStore } from '../stores/customer-auth-store';

export const STOREFRONT_API_BASE =
  process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000/api/v1';

export interface CustomerApiEnvelope<T> {
  success: boolean;
  data?: T;
  sessionExpired?: boolean;
  error?: {
    code: string;
    message: string;
    details?: {
      fieldErrors?: Record<string, string[]>;
      formErrors?: string[];
    };
  };
}

/**
 * Customer Storefront API client that transparently refreshes ONLY the STOREFRONT portal session
 * via its portal-scoped cookie, and resets stale cross-portal/expired tokens cleanly.
 */
export async function customerApiFetch<T>(
  path: string,
  options: RequestInit = {},
): Promise<CustomerApiEnvelope<T>> {
  const state = useCustomerAuthStore.getState();
  const headers = new Headers(options.headers);
  if (!headers.has('Content-Type') && options.body) {
    headers.set('Content-Type', 'application/json');
  }
  if (state.accessToken) {
    headers.set('Authorization', `Bearer ${state.accessToken}`);
  }

  let res = await fetch(`${STOREFRONT_API_BASE}${path}`, {
    ...options,
    headers,
    credentials: 'include',
  });

  if (res.status === 401 || res.status === 403) {
    const firstJson = (await res.clone().json().catch(() => null)) as CustomerApiEnvelope<T> | null;
    const isPortalMismatch =
      res.status === 403 && Boolean(firstJson?.error?.message?.includes('portal'));

    if (res.status === 401 || isPortalMismatch) {
      const refreshRes = await fetch(`${STOREFRONT_API_BASE}/auth/refresh`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ portal: 'STOREFRONT' }),
        credentials: 'include',
      });
      if (refreshRes.ok) {
        const refreshJson = (await refreshRes.json()) as CustomerApiEnvelope<{
          accessToken: string;
        }>;
        if (refreshJson.success && refreshJson.data?.accessToken) {
          state.setAccessToken(refreshJson.data.accessToken);
          headers.set('Authorization', `Bearer ${refreshJson.data.accessToken}`);
          res = await fetch(`${STOREFRONT_API_BASE}${path}`, {
            ...options,
            headers,
            credentials: 'include',
          });
        }
      }

      if (res.status === 401 || res.status === 403) {
        state.clearSession();
        return {
          success: false,
          sessionExpired: true,
          error: {
            code: 'UNAUTHORIZED',
            message: 'Your customer session expired. Please sign in again.',
          },
        };
      }
    }
  }

  return (await res.json()) as CustomerApiEnvelope<T>;
}
