'use client';

import { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { StorefrontNavbar } from '../../components/StorefrontNavbar';
import {
  WebOrderBillCard,
  type WebBillOrderSummary,
} from '../../components/WebOrderBillCard';
import { useCustomerAuthStore } from '../../stores/customer-auth-store';

const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000/api/v1';

const ALL_STAGES = [
  { key: 'ORDER_PLACED', label: 'Order Placed', hint: 'Received by studio' },
  { key: 'PAYMENT_VERIFICATION', label: 'Payment Check', hint: 'Verifying UPI/online pay' },
  { key: 'ORDER_CONFIRMED', label: 'Confirmed', hint: 'Locked for preparation' },
  { key: 'PROCESSING', label: 'Preparing Gift', hint: 'Crafting & quality check' },
  { key: 'PACKING', label: 'Packing', hint: 'Luxury box & ribbon wrap' },
  { key: 'DISPATCHED', label: 'Dispatched', hint: 'Handed to delivery partner' },
  { key: 'OUT_FOR_DELIVERY', label: 'Out for Delivery', hint: 'Rider on the way' },
  { key: 'DELIVERED', label: 'Delivered', hint: 'Delivered safely' },
] as const;

const STATUS_LABELS: Record<string, string> = {
  ORDER_PLACED: 'Order Placed',
  PAYMENT_VERIFICATION: 'Payment Verification',
  ORDER_CONFIRMED: 'Order Confirmed',
  PROCESSING: 'Preparing Your Gift',
  PACKING: 'Packing & Gift Wrapping',
  DISPATCHED: 'Dispatched',
  OUT_FOR_DELIVERY: 'Out for Delivery',
  DELIVERED: 'Delivered',
  CANCELLED: 'Cancelled',
  RETURNED: 'Returned',
};

function formatTemplateTitle(raw: string): string {
  return raw
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

interface TrackedOrder extends WebBillOrderSummary {
  orderNumber: string;
  status: string;
  paymentMode: string;
  paymentStatus: string;
  grandTotal: string;
  scheduledDeliveryDate: string | null;
  statusHistory: Array<{ toStatus: string; note: string | null; createdAt: string }>;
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
  const [myOrders, setMyOrders] = useState<
    Array<{ id: string; orderNumber: string; status: string; grandTotal: string; createdAt: string }>
  >([]);
  const [showManualLookup, setShowManualLookup] = useState(false);
  const [copiedId, setCopiedId] = useState(false);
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
      return;
    }
    if (user && accessToken) {
      fetch(`${API_BASE}/storefront/orders`, {
        headers: { Authorization: `Bearer ${accessToken}` },
      })
        .then((r) => r.json())
        .then(
          (j: {
            success: boolean;
            data?: Array<{
              id: string;
              orderNumber: string;
              status: string;
              grandTotal: string;
              createdAt: string;
            }>;
          }) => {
            if (j.success && j.data) setMyOrders(j.data);
          },
        )
        .catch(() => undefined);
    }
  }, [initialOrder, accessToken, user]);

  async function handleTrack(e: React.FormEvent) {
    e.preventDefault();
    await fetchTracking(orderNumber, phone);
  }

  async function copyOrderCode(code: string) {
    try {
      await navigator.clipboard?.writeText(code);
      setCopiedId(true);
      setTimeout(() => setCopiedId(false), 2000);
    } catch {
      // Ignore clipboard failure
    }
  }

  const stages =
    order?.paymentMode === 'COD'
      ? ALL_STAGES.filter((s) => s.key !== 'PAYMENT_VERIFICATION')
      : ALL_STAGES;

  const currentStageIndex = order ? stages.findIndex((s) => s.key === order.status) : -1;
  const progressPct =
    currentStageIndex >= 0
      ? Math.round((currentStageIndex / Math.max(1, stages.length - 1)) * 100)
      : 0;
  const nextStage =
    currentStageIndex >= 0 && currentStageIndex < stages.length - 1
      ? stages[currentStageIndex + 1]
      : null;
  const activeShipment = order?.shipments?.[0];

  return (
    <>
      <StorefrontNavbar subtitle="Live Order Tracking" />
      <main className="mx-auto max-w-5xl px-4 py-8">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-4">
          <div className="flex items-center gap-3 text-xs font-semibold">
            {user ? (
              <Link href="/orders" className="text-navy-900 hover:text-gold-600 hover:underline">
                ← Back to My Orders
              </Link>
            ) : (
              <Link href="/" className="text-navy-900 hover:text-gold-600 hover:underline">
                ← Home
              </Link>
            )}
          </div>
          {user && order && !showManualLookup ? (
            <button
              type="button"
              onClick={() => setShowManualLookup(true)}
              className="text-xs font-semibold text-slate-600 hover:text-navy-900 hover:underline"
            >
              Track another Order ID →
            </button>
          ) : null}
        </div>

        {user && !order && !showManualLookup ? (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h1 className="text-xl font-extrabold text-navy-900">Select an Order to Track</h1>
              <button
                type="button"
                onClick={() => setShowManualLookup(true)}
                className="text-xs font-semibold text-navy-900 hover:text-gold-600 hover:underline"
              >
                Track a different Order ID?
              </button>
            </div>
            {myOrders.length === 0 ? (
              <div className="rounded-2xl bg-white p-8 text-center text-sm text-slate-600 ring-1 ring-slate-200">
                No orders found on your account yet.{' '}
                <Link href="/shop" className="font-bold text-navy-900 underline">
                  Browse Gifts →
                </Link>
              </div>
            ) : (
              <div className="divide-y divide-slate-100 rounded-2xl bg-white px-5 shadow-sm ring-1 ring-slate-200">
                {myOrders.map((o) => (
                  <button
                    key={o.id}
                    type="button"
                    onClick={() => void fetchTracking(o.orderNumber, user.phone ?? '')}
                    className="flex w-full items-center justify-between gap-3 py-4 text-left transition hover:bg-slate-50"
                  >
                    <div>
                      <div className="font-mono text-sm font-extrabold text-navy-900">
                        {o.orderNumber}
                      </div>
                      <div className="text-xs text-slate-500">
                        {new Date(o.createdAt).toLocaleDateString()} · ₹{o.grandTotal}
                      </div>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="rounded-full bg-gold-100 px-3 py-1 text-[11px] font-bold text-navy-900">
                        {STATUS_LABELS[o.status] ?? o.status}
                      </span>
                      <span className="text-xs font-extrabold text-gold-700">Track Live →</span>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
        ) : null}

        {!user || showManualLookup ? (
          <form
            onSubmit={handleTrack}
            className="flex flex-wrap gap-3 rounded-2xl border border-gold-400/50 bg-white p-5 shadow-sm"
          >
            <input
              type="text"
              required
              placeholder="Order Number (e.g. GSO-...)"
              value={orderNumber}
              onChange={(e) => setOrderNumber(e.target.value)}
              className="min-w-[200px] flex-1 rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
            />
            <input
              type="tel"
              placeholder={user ? 'Registered Phone (Auto-verified)' : '10-digit Registered Phone *'}
              required={!user}
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className="rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
            />
            <button
              type="submit"
              disabled={loading}
              className="rounded-xl bg-navy-900 px-5 py-2.5 text-sm font-bold text-gold-400 ring-1 ring-gold-500/50 hover:bg-navy-800 disabled:opacity-60"
            >
              {loading ? 'Checking...' : 'Track Order →'}
            </button>
          </form>
        ) : null}

        {error ? (
          <div className="mt-4 rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-sm font-medium text-rose-700">
            {error}
          </div>
        ) : null}

        {order ? (
          <div className="mt-4 space-y-6">
            {/* Hero Tracking Header + Connected Progress Stepper */}
            <section className="overflow-hidden rounded-3xl border border-gold-500/40 bg-white shadow-sm">
              <div className="bg-gradient-to-br from-navy-950 via-navy-900 to-[#142e57] p-6 text-white">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div>
                    <div className="text-[11px] font-bold uppercase tracking-widest text-gold-400">
                      Live Order Tracker
                    </div>
                    <div className="mt-1 flex flex-wrap items-center gap-2.5">
                      <h1 className="font-mono text-2xl font-black tracking-tight text-white sm:text-3xl">
                        {order.orderNumber}
                      </h1>
                      <button
                        type="button"
                        onClick={() => void copyOrderCode(order.orderNumber)}
                        className="rounded-lg border border-white/20 bg-white/10 px-2.5 py-1 text-[11px] font-bold text-gold-300 transition hover:bg-white/20"
                      >
                        {copiedId ? '✓ Copied' : 'Copy ID'}
                      </button>
                    </div>
                    <div className="mt-3 flex flex-wrap gap-2 text-xs">
                      <span className="rounded-full bg-white/10 px-3 py-1 font-semibold text-slate-100">
                        Total: <strong className="text-gold-400">₹{order.grandTotal}</strong>
                      </span>
                      <span className="rounded-full bg-white/10 px-3 py-1 font-semibold text-slate-100">
                        {order.paymentMode === 'COD' ? 'Cash on Delivery' : 'Online Payment'} ·{' '}
                        {order.paymentStatus}
                      </span>
                      {order.scheduledDeliveryDate ? (
                        <span className="rounded-full bg-gold-500/20 px-3 py-1 font-semibold text-gold-300">
                          Scheduled: {new Date(order.scheduledDeliveryDate).toLocaleDateString()}
                        </span>
                      ) : null}
                    </div>
                  </div>

                  <div className="flex flex-col items-start gap-2 sm:items-end">
                    <span
                      className={`inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-extrabold shadow ${
                        order.status === 'CANCELLED'
                          ? 'bg-rose-500 text-white'
                          : order.status === 'DELIVERED'
                            ? 'bg-emerald-500 text-white'
                            : 'bg-gold-500 text-navy-950'
                      }`}
                    >
                      <span>●</span>
                      <span>{STATUS_LABELS[order.status] ?? order.status}</span>
                    </span>
                    {nextStage && order.status !== 'CANCELLED' ? (
                      <span className="text-[11px] text-slate-300">
                        Next step: <strong className="text-gold-300">{nextStage.label}</strong>
                      </span>
                    ) : null}
                  </div>
                </div>
              </div>

              <div className="p-6">
                {order.status === 'CANCELLED' ? (
                  <div className="rounded-2xl border border-rose-200 bg-rose-50 p-4 text-xs font-semibold text-rose-700">
                    This order was cancelled. Any captured payment is refunded automatically to your original payment method.
                  </div>
                ) : (
                  <>
                    {/* Desktop / Tablet Connected Horizontal Stepper */}
                    <div className="hidden md:block">
                      <div className="relative flex items-start justify-between">
                        <div className="absolute left-6 right-6 top-4 h-1 rounded-full bg-slate-200">
                          <div
                            className="h-full rounded-full bg-gradient-to-r from-navy-900 to-gold-500 transition-all duration-500"
                            style={{ width: `${progressPct}%` }}
                          />
                        </div>
                        {stages.map((stage, idx) => {
                          const completed = currentStageIndex > idx || order.status === 'DELIVERED';
                          const current = currentStageIndex === idx && order.status !== 'DELIVERED';
                          return (
                            <div
                              key={stage.key}
                              className="relative z-10 flex flex-1 flex-col items-center text-center"
                            >
                              <div
                                className={`flex h-8 w-8 items-center justify-center rounded-full border-2 text-xs font-black transition ${
                                  completed
                                    ? 'border-gold-500 bg-gold-500 text-navy-950 shadow'
                                    : current
                                      ? 'border-gold-500 bg-navy-900 text-gold-400 ring-4 ring-gold-400/25'
                                      : 'border-slate-300 bg-white text-slate-400'
                                }`}
                              >
                                {completed ? '✓' : idx + 1}
                              </div>
                              <div
                                className={`mt-2 px-1 text-xs font-bold leading-tight ${
                                  completed || current ? 'text-navy-900' : 'text-slate-400'
                                }`}
                              >
                                {stage.label}
                              </div>
                              <div className="mt-0.5 px-1 text-[10px] leading-tight text-slate-500">
                                {stage.hint}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>

                    {/* Mobile Vertical Connected Stepper */}
                    <div className="space-y-3 md:hidden">
                      {stages.map((stage, idx) => {
                        const completed = currentStageIndex > idx || order.status === 'DELIVERED';
                        const current = currentStageIndex === idx && order.status !== 'DELIVERED';
                        const isLast = idx === stages.length - 1;
                        return (
                          <div key={stage.key} className="relative flex items-start gap-3">
                            {!isLast ? (
                              <div
                                className={`absolute left-3.5 top-7 h-6 w-0.5 ${
                                  completed ? 'bg-gold-500' : 'bg-slate-200'
                                }`}
                              />
                            ) : null}
                            <div
                              className={`relative z-10 flex h-7 w-7 shrink-0 items-center justify-center rounded-full border-2 text-[11px] font-black ${
                                completed
                                  ? 'border-gold-500 bg-gold-500 text-navy-950'
                                  : current
                                    ? 'border-gold-500 bg-navy-900 text-gold-400 ring-4 ring-gold-400/25'
                                    : 'border-slate-300 bg-white text-slate-400'
                              }`}
                            >
                              {completed ? '✓' : idx + 1}
                            </div>
                            <div className="flex-1 pt-0.5">
                              <div
                                className={`text-xs font-bold ${
                                  completed || current ? 'text-navy-900' : 'text-slate-400'
                                }`}
                              >
                                {stage.label}
                              </div>
                              <div className="text-[11px] text-slate-500">{stage.hint}</div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </>
                )}

                {activeShipment ? (
                  <div className="mt-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-gold-400/50 bg-gold-50/70 p-4 text-xs">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-lg bg-navy-900 px-2.5 py-1 text-[11px] font-bold text-gold-400">
                        COURIER
                      </span>
                      <span className="font-bold text-navy-900">{activeShipment.courierName}</span>
                      <span className="text-slate-400">·</span>
                      <span className="font-mono font-semibold text-navy-900">
                        AWB: {activeShipment.awbCode}
                      </span>
                    </div>
                    {activeShipment.trackingUrl ? (
                      <a
                        href={activeShipment.trackingUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="rounded-lg bg-navy-900 px-3.5 py-1.5 font-bold text-gold-400 hover:bg-navy-800"
                      >
                        Track on Courier ↗
                      </a>
                    ) : null}
                  </div>
                ) : null}
              </div>
            </section>

            {/* Activity Timeline + WhatsApp/SMS Alerts */}
            <div className="grid gap-6 lg:grid-cols-2">
              <section className="rounded-2xl border border-navy-100 bg-white p-6 shadow-sm">
                <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                  <h2 className="text-sm font-extrabold uppercase tracking-wide text-navy-900">
                    Order Activity Timeline
                  </h2>
                  <span className="rounded-full bg-navy-50 px-2.5 py-0.5 text-[11px] font-bold text-navy-900">
                    {order.statusHistory.length} updates
                  </span>
                </div>
                <div className="mt-4 space-y-4">
                  {order.statusHistory.map((h, i) => (
                    <div key={i} className="relative flex gap-3 pl-1">
                      <div className="mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full bg-gold-500 ring-4 ring-gold-100" />
                      <div className="min-w-0 flex-1 border-b border-slate-100 pb-3 last:border-b-0">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-xs font-extrabold text-navy-900">
                            {STATUS_LABELS[h.toStatus] ?? formatTemplateTitle(h.toStatus)}
                          </span>
                          <span className="text-[11px] font-medium text-slate-400">
                            {new Date(h.createdAt).toLocaleString()}
                          </span>
                        </div>
                        {h.note ? (
                          <p className="mt-1 text-xs text-slate-600">{h.note}</p>
                        ) : null}
                      </div>
                    </div>
                  ))}
                  {nextStage && order.status !== 'CANCELLED' ? (
                    <div className="flex items-center gap-3 rounded-xl border border-dashed border-gold-400 bg-gold-50/50 p-3 text-xs">
                      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-navy-900 text-[11px] font-bold text-gold-400">
                        →
                      </span>
                      <div>
                        <div className="font-bold text-navy-900">Up Next: {nextStage.label}</div>
                        <div className="text-[11px] text-slate-600">{nextStage.hint}</div>
                      </div>
                    </div>
                  ) : null}
                </div>
              </section>

              <section className="rounded-2xl border border-navy-100 bg-white p-6 shadow-sm">
                <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                  <h2 className="text-sm font-extrabold uppercase tracking-wide text-navy-900">
                    WhatsApp &amp; SMS Notifications
                  </h2>
                  <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-bold text-emerald-700">
                    Auto-Alerts On
                  </span>
                </div>
                {order.notifications && order.notifications.length > 0 ? (
                  <div className="mt-4 space-y-3">
                    {order.notifications.map((n) => {
                      const isWa = n.channel === 'WHATSAPP';
                      const cleanMsg = n.messageText
                        ? n.messageText
                            .replace(/Track live:\s*https?:\/\/\S+/gi, '')
                            .replace(/https?:\/\/\S+/g, '')
                            .trim()
                        : null;
                      return (
                        <div
                          key={n.id}
                          className={`rounded-2xl border p-3.5 text-xs ${
                            isWa
                              ? 'border-emerald-200 bg-emerald-50/60'
                              : 'border-slate-200 bg-slate-50/80'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-extrabold text-navy-900">
                              {isWa ? 'WhatsApp' : n.channel} · {formatTemplateTitle(n.templateName)}
                            </span>
                            <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-[10px] font-extrabold text-emerald-800">
                              {n.status}
                            </span>
                          </div>
                          {cleanMsg ? (
                            <p className="mt-1.5 leading-relaxed text-slate-700">{cleanMsg}</p>
                          ) : null}
                          <div className="mt-1.5 text-[10px] text-slate-400">
                            {new Date(n.createdAt).toLocaleString()}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <p className="mt-4 text-xs text-slate-500">
                    Order status notifications will appear here as messages are dispatched.
                  </p>
                )}
              </section>
            </div>

            <WebOrderBillCard order={order} lookupPhone={phone} />
          </div>
        ) : null}
      </main>
    </>
  );
}

export default function TrackOrderPage() {
  return (
    <Suspense fallback={<main className="mx-auto max-w-4xl px-4 py-10 text-sm text-slate-500">Loading order tracker...</main>}>
      <TrackOrderContent />
    </Suspense>
  );
}
