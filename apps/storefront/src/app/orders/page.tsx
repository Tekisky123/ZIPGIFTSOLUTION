'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { StorefrontNavbar } from '../../components/StorefrontNavbar';
import {
  WebOrderBillCard,
  type WebBillOrderSummary,
} from '../../components/WebOrderBillCard';
import { customerApiFetch, STOREFRONT_API_BASE } from '../../lib/api';
import { useCustomerAuthStore } from '../../stores/customer-auth-store';

interface CustomerOrderRow extends WebBillOrderSummary {
  id: string;
  orderNumber: string;
  status: string;
  paymentMode?: string | null;
  paymentStatus?: string | null;
  grandTotal: string | number;
  createdAt: string;
  items?: Array<{
    id?: string;
    productNameSnapshot: string;
    quantity: string | number;
    unitMrp?: string | number | null;
    unitSellingPrice?: string | number | null;
    lineTotal: string | number;
    variant?: {
      product?: {
        slug?: string;
        images?: Array<{ url: string }>;
      } | null;
    } | null;
  }>;
}

const ORDER_STATUS_LABELS: Record<string, string> = {
  ORDER_PLACED: 'Order Placed',
  PAYMENT_VERIFICATION: 'Payment Check',
  ORDER_CONFIRMED: 'Confirmed',
  PROCESSING: 'Preparing Gift',
  PACKING: 'Packing',
  DISPATCHED: 'Dispatched',
  OUT_FOR_DELIVERY: 'Out for Delivery',
  DELIVERED: 'Delivered',
  CANCELLED: 'Cancelled',
  RETURNED: 'Returned',
};

function resolveOrderMediaUrl(raw?: string | null): string | null {
  const trimmed = raw?.trim();
  if (!trimmed) return null;
  const apiOrigin = STOREFRONT_API_BASE.replace(/\/api\/v1$/, '');
  if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) {
    if (
      trimmed.startsWith('http://localhost:4000') ||
      trimmed.startsWith('http://127.0.0.1:4000')
    ) {
      return trimmed.replace(/^http:\/\/(?:localhost|127\.0\.0\.1):4000/, apiOrigin);
    }
    return trimmed;
  }
  return `${apiOrigin}${trimmed.startsWith('/') ? '' : '/'}${trimmed}`;
}

function OrderThumb({ url, alt }: { url: string | null; alt: string }) {
  const [failed, setFailed] = useState(false);

  return (
    <div className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-gold-400/40 bg-navy-900">
      {url && !failed ? (
        <img
          src={url}
          alt={alt}
          onError={() => setFailed(true)}
          className="h-full w-full object-cover"
        />
      ) : (
        <span className="text-xl">🎁</span>
      )}
    </div>
  );
}

export default function MyOrdersPage() {
  const { user, accessToken, hasHydrated } = useCustomerAuthStore();
  const [orders, setOrders] = useState<CustomerOrderRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [expandedBillId, setExpandedBillId] = useState<string | null>(null);

  const loadOrders = useCallback(async () => {
    if (!hasHydrated) return;
    if (!user || !accessToken) {
      setLoading(false);
      return;
    }

    const cacheKey = `gso-orders-cache-${user.id}`;
    let hasCached = false;
    try {
      const cachedRaw = window.sessionStorage.getItem(cacheKey);
      if (cachedRaw) {
        const parsed = JSON.parse(cachedRaw) as CustomerOrderRow[];
        if (Array.isArray(parsed)) {
          setOrders(parsed);
          hasCached = true;
          setLoading(false);
        }
      }
    } catch {
      // Ignore cache read error
    }

    if (!hasCached) setLoading(true);
    setError(null);
    try {
      const res = await customerApiFetch<CustomerOrderRow[]>('/storefront/orders');
      if (!res.success) {
        setError(res.error?.message ?? 'Could not load your orders.');
        return;
      }
      const rows = res.data ?? [];
      setOrders(rows);
      try {
        window.sessionStorage.setItem(cacheKey, JSON.stringify(rows));
      } catch {
        // Ignore storage quota errors
      }
    } catch {
      setError('Unable to reach orders service.');
    } finally {
      setLoading(false);
    }
  }, [hasHydrated, user, accessToken]);

  useEffect(() => {
    void loadOrders();
  }, [loadOrders]);

  return (
    <>
      <StorefrontNavbar subtitle="My Orders" />
      <main className="mx-auto min-h-[68vh] max-w-5xl px-4 py-6 pb-24 sm:py-8 sm:pb-24">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-gold-500/30 pb-4">
          <div>
            <h1 className="text-xl font-extrabold text-navy-900 sm:text-2xl">My Orders</h1>
            <p className="text-xs text-slate-500">
              View order status, live dispatch updates, and GST invoices
            </p>
          </div>
          <Link
            href="/track"
            className="text-xs font-semibold text-navy-900 hover:text-gold-600 hover:underline"
          >
            Track another Order ID →
          </Link>
        </div>

        {!hasHydrated || (Boolean(user && accessToken) && loading && orders.length === 0) ? (
          <div className="mt-5 space-y-4">
            {[0, 1, 2].map((idx) => (
              <div
                key={idx}
                className="h-32 animate-pulse rounded-2xl border border-navy-100 bg-white p-4 shadow-sm"
              >
                <div className="flex items-center gap-3.5">
                  <div className="h-16 w-16 rounded-xl bg-slate-100" />
                  <div className="flex-1 space-y-2">
                    <div className="h-4 w-40 rounded bg-slate-100" />
                    <div className="h-3 w-56 rounded bg-slate-100" />
                    <div className="h-3 w-32 rounded bg-slate-100" />
                  </div>
                </div>
              </div>
            ))}
          </div>
        ) : !user || !accessToken ? (
          <div className="mt-8 rounded-2xl bg-white p-8 text-center shadow-sm ring-1 ring-slate-200">
            <h2 className="text-lg font-bold text-navy-900">Sign In to View Your Orders</h2>
            <p className="mt-2 text-sm text-slate-600">
              Access your past gift orders, live courier tracking, and downloadable GST bills in one place.
            </p>
            <div className="mt-5 flex flex-wrap justify-center gap-3">
              <Link
                href="/login?next=%2Forders"
                className="rounded-xl bg-navy-900 px-5 py-2.5 text-sm font-bold text-gold-400 hover:bg-navy-800"
              >
                Sign In →
              </Link>
              <Link
                href="/track"
                className="rounded-xl border border-slate-300 bg-white px-5 py-2.5 text-sm font-bold text-navy-900 hover:bg-slate-50"
              >
                Track Guest Order by ID
              </Link>
            </div>
          </div>
        ) : (
          <div className="mt-5 space-y-4">
            {error ? (
              <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs font-semibold text-rose-700">
                {error}
              </div>
            ) : null}

            {orders.length === 0 ? (
              <div className="rounded-2xl bg-white p-8 text-center shadow-sm ring-1 ring-slate-200">
                <h2 className="text-base font-bold text-navy-900">No Orders Placed Yet</h2>
                <p className="mt-1 text-xs text-slate-500">
                  Explore trending gifts or build a custom hamper for 1-day Nanded delivery.
                </p>
                <div className="mt-4 flex justify-center gap-3">
                  <Link
                    href="/shop"
                    className="rounded-xl bg-navy-900 px-5 py-2 text-xs font-bold text-gold-400 hover:bg-navy-800"
                  >
                    Shop Gifts →
                  </Link>
                  <Link
                    href="/custom-hamper"
                    className="rounded-xl border border-gold-500 bg-gold-50 px-5 py-2 text-xs font-bold text-navy-900"
                  >
                    Build Hamper
                  </Link>
                </div>
              </div>
            ) : (
              orders.map((order) => {
                const items = order.items ?? [];
                const rawThumb = items
                  .map((it) => it.variant?.product?.images?.[0]?.url)
                  .find((u): u is string => Boolean(u));
                const thumbUrl = resolveOrderMediaUrl(rawThumb);
                const firstName = items[0]?.productNameSnapshot ?? 'Gift Order';
                const extraCount = Math.max(0, items.length - 1);
                const billOpen = expandedBillId === order.id;
                const statusLabel =
                  ORDER_STATUS_LABELS[order.status] ?? order.status.replace(/_/g, ' ');

                return (
                  <article
                    key={order.id}
                    className="rounded-2xl border border-navy-100 bg-white p-4 shadow-sm sm:p-5"
                  >
                    <div className="flex flex-col gap-3.5 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
                      <div className="flex min-w-0 items-start gap-3 sm:flex-1 sm:items-center sm:gap-3.5">
                        <OrderThumb url={thumbUrl} alt={firstName} />
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="whitespace-nowrap font-mono text-sm font-extrabold text-navy-900">
                              {order.orderNumber}
                            </span>
                            <span
                              className={`whitespace-nowrap rounded-full px-2.5 py-0.5 text-[10px] font-extrabold ${
                                order.status === 'CANCELLED'
                                  ? 'bg-rose-100 text-rose-700'
                                  : order.status === 'DELIVERED'
                                    ? 'bg-emerald-100 text-emerald-800'
                                    : 'bg-gold-100 text-navy-900 ring-1 ring-gold-400/50'
                              }`}
                            >
                              {statusLabel}
                            </span>
                          </div>
                          <div className="mt-1 truncate text-xs font-semibold text-navy-900">
                            {firstName}
                            {extraCount > 0 ? ` + ${extraCount} more` : ''}
                          </div>
                          <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-500">
                            <span>{new Date(order.createdAt).toLocaleDateString()}</span>
                            <span>·</span>
                            <strong className="text-navy-900">₹{order.grandTotal}</strong>
                            <span>·</span>
                            <span>{order.paymentMode ?? 'ONLINE'}</span>
                          </div>
                        </div>
                      </div>

                      <div className="grid grid-cols-3 gap-2 border-t border-slate-100 pt-3 sm:flex sm:shrink-0 sm:items-center sm:border-t-0 sm:pt-0">
                        <Link
                          href={`/track?order=${encodeURIComponent(order.orderNumber)}`}
                          className="rounded-xl bg-navy-900 px-2.5 py-2 text-center text-[11px] font-bold text-gold-400 hover:bg-navy-800 sm:px-3.5 sm:text-xs"
                        >
                          Track →
                        </Link>
                        <button
                          type="button"
                          onClick={() => setExpandedBillId(billOpen ? null : order.id)}
                          className="rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-2 text-center text-[11px] font-semibold text-navy-900 hover:bg-gold-50 sm:px-3 sm:text-xs"
                        >
                          {billOpen ? 'Hide Bill ▴' : 'View Bill ▾'}
                        </button>
                        <a
                          href={`${STOREFRONT_API_BASE}/storefront/track/${encodeURIComponent(order.orderNumber)}/invoice.pdf${user.phone ? `?phone=${encodeURIComponent(user.phone.replace(/\D/g, '').slice(-10))}` : ''}`}
                          target="_blank"
                          rel="noreferrer"
                          className="rounded-xl border border-gold-400 bg-gold-50 px-2.5 py-2 text-center text-[11px] font-bold text-navy-900 hover:bg-gold-100 sm:px-3 sm:text-xs"
                        >
                          Bill PDF ↓
                        </a>
                      </div>
                    </div>

                    {billOpen ? (
                      <div className="mt-4 border-t border-slate-100 pt-4">
                        <WebOrderBillCard
                          order={order}
                          lookupPhone={user.phone ?? undefined}
                        />
                      </div>
                    ) : null}
                  </article>
                );
              })
            )}
          </div>
        )}
      </main>
    </>
  );
}
