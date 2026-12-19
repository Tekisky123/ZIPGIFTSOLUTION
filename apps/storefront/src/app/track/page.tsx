'use client';

import { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { BrandLogo, StatusBadge } from '@gso/ui';
import { useCustomerAuthStore } from '../../stores/customer-auth-store';

const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000/api/v1';

const LIFECYCLE_STAGES = [
  { key: 'ORDER_PLACED', label: 'Order Placed' },
  { key: 'PAYMENT_VERIFICATION', label: 'Payment Check' },
  { key: 'ORDER_CONFIRMED', label: 'Confirmed' },
  { key: 'PROCESSING', label: 'Preparing Gift' },
  { key: 'PACKING', label: 'Packing' },
  { key: 'DISPATCHED', label: 'Dispatched' },
  { key: 'OUT_FOR_DELIVERY', label: 'Out for Delivery' },
  { key: 'DELIVERED', label: 'Delivered' },
] as const;

interface TrackedOrder {
  orderNumber: string;
  status: string;
  paymentMode: string;
  paymentStatus: string;
  grandTotal: string;
  scheduledDeliveryDate: string | null;
  statusHistory: Array<{ toStatus: string; note: string | null; createdAt: string }>;
  items?: Array<{
    productNameSnapshot: string;
    quantity: string | number;
    lineTotal: string;
  }>;
  shipments?: Array<{
    courierName: string;
    awbCode: string;
    trackingUrl: string | null;
    status: string;
  }>;
  notifications?: Array<{
    id: string;
    channel: 'WHATSAPP' | 'SMS' | 'EMAIL' | 'INTERNAL';
    templateName: string;
    messageText: string | null;
    status: string;
    createdAt: string;
  }>;
}

function TrackOrderContent() {
  const searchParams = useSearchParams();
  const initialOrder = searchParams.get('order') ?? '';
  const { accessToken, user } = useCustomerAuthStore();

  const [orderNumber, setOrderNumber] = useState(initialOrder);
  const [phone, setPhone] = useState(user?.phone ?? '');
  const [order, setOrder] = useState<TrackedOrder | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function fetchTracking(targetOrderNo: string, targetPhone: string) {
    const cleanOrder = targetOrderNo.trim();
    if (!cleanOrder) return;
    setError(null);
    setLoading(true);
    try {
      const qs = targetPhone.trim() ? `?phone=${encodeURIComponent(targetPhone.trim())}` : '';
      const res = await fetch(`${API_BASE}/storefront/track/${encodeURIComponent(cleanOrder)}${qs}`, {
        headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : undefined,
      });
      const json = (await res.json()) as {
        success: boolean;
        data?: TrackedOrder;
        error?: { message: string };
      };
      if (!json.success || !json.data) {
        setOrder(null);
        setError(json.error?.message ?? 'Order not found');
        return;
      }
      setOrder(json.data);
    } catch {
      setError('Unable to reach order tracking service');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (initialOrder) {
      setOrderNumber(initialOrder);
      if (accessToken || phone.trim().length >= 10) {
        void fetchTracking(initialOrder, phone);
      }
    }
  }, [initialOrder, accessToken]);

  async function handleTrack(e: React.FormEvent) {
    e.preventDefault();
    await fetchTracking(orderNumber, phone);
  }

  const currentStageIndex = order
    ? LIFECYCLE_STAGES.findIndex((s) => s.key === order.status)
    : -1;
  const activeShipment = order?.shipments?.[0];

  return (
    <main className="mx-auto max-w-4xl px-4 py-10">
      <header className="flex items-center justify-between border-b border-slate-200 pb-5">
        <BrandLogo subtitle="Track Your Gift" />
        <Link href="/" className="text-sm font-medium text-navy-900 hover:text-gold-600 hover:underline">
          ← Home
        </Link>
      </header>

      <form
        onSubmit={handleTrack}
        className="mt-8 flex flex-wrap gap-3 rounded-2xl bg-white p-6 shadow-sm ring-1 ring-slate-200"
      >
        <input
          type="text"
          required
          placeholder="Order Number (e.g. GSO-...)"
          value={orderNumber}
          onChange={(e) => setOrderNumber(e.target.value)}
          className="min-w-[200px] flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm"
        />
        <input
          type="tel"
          placeholder={user ? 'Registered Phone (Auto-verified)' : '10-digit Registered Phone *'}
          required={!user}
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
          className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
        />
        <button
          type="submit"
          disabled={loading}
          className="rounded-lg bg-navy-900 px-5 py-2 text-sm font-semibold text-gold-400 ring-1 ring-gold-500/50 hover:bg-navy-800 disabled:opacity-60"
        >
          {loading ? 'Checking...' : 'Track Order'}
        </button>
      </form>

      {error ? (
        <div className="mt-4 rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">
          {error}
        </div>
      ) : null}

      {order ? (
        <div className="mt-6 space-y-6">
          <div className="rounded-2xl bg-white p-6 shadow-sm ring-1 ring-slate-200">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Order Number
                </div>
                <div className="font-mono text-xl font-bold text-navy-900">{order.orderNumber}</div>
                <div className="mt-1 text-xs text-slate-600">
                  Total: <strong>₹{order.grandTotal}</strong> · Payment: {order.paymentMode} ({order.paymentStatus})
                  {order.scheduledDeliveryDate
                    ? ` · Scheduled: ${new Date(order.scheduledDeliveryDate).toLocaleDateString()}`
                    : ''}
                </div>
              </div>
              <StatusBadge label={order.status} tone="brand" />
            </div>

            {order.status === 'CANCELLED' ? (
              <div className="mt-4 rounded-lg bg-rose-50 p-3 text-xs font-semibold text-rose-700">
                This order was cancelled. Any captured payment is refunded automatically.
              </div>
            ) : (
              <div className="mt-6 grid grid-cols-2 gap-2 sm:grid-cols-4 md:grid-cols-8">
                {LIFECYCLE_STAGES.map((stage, idx) => {
                  const completed = currentStageIndex >= idx;
                  return (
                    <div
                      key={stage.key}
                      className={`rounded-lg border p-2 text-center text-[11px] font-semibold ${
                        completed
                          ? 'border-gold-400 bg-navy-900 text-gold-400'
                          : 'border-slate-200 bg-slate-50 text-slate-400'
                      }`}
                    >
                      {stage.label}
                    </div>
                  );
                })}
              </div>
            )}

            {activeShipment ? (
              <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-slate-50 p-4 text-xs ring-1 ring-slate-200">
                <div>
                  <span className="font-bold text-navy-900">Courier:</span>{' '}
                  {activeShipment.courierName} ·{' '}
                  <span className="font-bold text-navy-900">AWB:</span>{' '}
                  <span className="font-mono">{activeShipment.awbCode}</span>
                </div>
                {activeShipment.trackingUrl ? (
                  <a
                    href={activeShipment.trackingUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="font-semibold text-gold-700 hover:underline"
                  >
                    Courier Live Link →
                  </a>
                ) : null}
              </div>
            ) : null}
          </div>

          <div className="grid gap-6 md:grid-cols-2">
            <section className="rounded-2xl bg-white p-6 shadow-sm ring-1 ring-slate-200">
              <h2 className="text-sm font-bold uppercase tracking-wide text-navy-900">
                Status Timeline
              </h2>
              <ul className="mt-4 space-y-2.5 text-sm">
                {order.statusHistory.map((h, i) => (
                  <li key={i} className="flex justify-between gap-2 border-b border-slate-100 pb-2 text-slate-700">
                    <span>
                      <strong>{h.toStatus}</strong> {h.note ? `— ${h.note}` : ''}
                    </span>
                    <span className="shrink-0 text-xs text-slate-400">
                      {new Date(h.createdAt).toLocaleString()}
                    </span>
                  </li>
                ))}
              </ul>
            </section>

            <section className="rounded-2xl bg-white p-6 shadow-sm ring-1 ring-slate-200">
              <h2 className="text-sm font-bold uppercase tracking-wide text-navy-900">
                WhatsApp &amp; SMS Updates Sent
              </h2>
              {order.notifications && order.notifications.length > 0 ? (
                <ul className="mt-4 space-y-2.5 text-xs">
                  {order.notifications.map((n) => (
                    <li key={n.id} className="rounded-xl bg-slate-50 p-3 ring-1 ring-slate-200">
                      <div className="flex items-center justify-between font-semibold">
                        <span className="text-navy-900">
                          {n.channel} · {n.templateName}
                        </span>
                        <span className="rounded bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
                          {n.status}
                        </span>
                      </div>
                      {n.messageText ? (
                        <p className="mt-1.5 text-slate-600">{n.messageText}</p>
                      ) : null}
                      <div className="mt-1 text-[10px] text-slate-400">
                        {new Date(n.createdAt).toLocaleString()}
                      </div>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-4 text-xs text-slate-500">
                  Order status notifications will appear here as messages are dispatched.
                </p>
              )}
            </section>
          </div>
        </div>
      ) : null}
    </main>
  );
}

export default function TrackOrderPage() {
  return (
    <Suspense fallback={<main className="mx-auto max-w-4xl px-4 py-10 text-sm text-slate-500">Loading order tracker...</main>}>
      <TrackOrderContent />
    </Suspense>
  );
}
