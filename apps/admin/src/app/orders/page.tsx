'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { ORDER_STATUS_TRANSITIONS, type OrderStatus } from '@gso/shared';
import { BrandLogo, StatusBadge } from '@gso/ui';
import { PaginationBar } from '../../components/PaginationBar';
import { apiFetch, apiFetchBlob } from '../../lib/api';
import { useAdminAuthStore } from '../../stores/auth-store';

interface AdminOrderItem {
  id: string;
  skuSnapshot: string;
  productNameSnapshot: string;
  quantity: string;
  unitSellingPrice: string;
  lineTotal: string;
  giftWrapRequired?: boolean;
  giftMessage?: string | null;
  customText?: string | null;
}

interface AdminOrderShipment {
  id: string;
  provider: string;
  courierName: string | null;
  awbCode: string | null;
  trackingUrl: string | null;
  status: string;
}

interface AdminOrderRow {
  id: string;
  orderNumber: string;
  channel: 'ONLINE' | 'POS';
  status: OrderStatus;
  paymentStatus: string;
  paymentMode: string;
  grandTotal: string;
  hasStockConflict: boolean;
  notes?: string | null;
  shippingAddress?: {
    recipientName?: string;
    phone?: string;
    line1?: string;
    line2?: string;
    city?: string;
    state?: string;
    pincode?: string;
  } | null;
  createdAt: string;
  branch: { code: string; name?: string };
  customer: { fullName: string; phone: string } | null;
  items?: AdminOrderItem[];
  shipments?: AdminOrderShipment[];
  invoice?: { invoiceNumber: string } | null;
}

const STATUS_META: Record<
  OrderStatus,
  { label: string; tone: 'neutral' | 'success' | 'warning' | 'danger' | 'brand'; step: number }
> = {
  ORDER_PLACED: { label: 'Order Placed', tone: 'warning', step: 1 },
  PAYMENT_VERIFICATION: { label: 'Verify Payment', tone: 'warning', step: 1 },
  ORDER_CONFIRMED: { label: 'Confirmed', tone: 'brand', step: 2 },
  PROCESSING: { label: 'Preparing', tone: 'brand', step: 3 },
  PACKING: { label: 'Packing', tone: 'brand', step: 4 },
  DISPATCHED: { label: 'Dispatched', tone: 'brand', step: 5 },
  OUT_FOR_DELIVERY: { label: 'Out for Delivery', tone: 'brand', step: 6 },
  DELIVERED: { label: 'Delivered', tone: 'success', step: 7 },
  CANCELLED: { label: 'Cancelled', tone: 'danger', step: 0 },
  RETURNED: { label: 'Returned', tone: 'danger', step: 0 },
};

const PRIMARY_NEXT_STEP: Partial<
  Record<
    OrderStatus,
    {
      toStatus: OrderStatus;
      buttonLabel: string;
      style: 'primary' | 'gold' | 'success' | 'dispatch';
    }
  >
> = {
  ORDER_PLACED: { toStatus: 'ORDER_CONFIRMED', buttonLabel: 'Confirm Order →', style: 'gold' },
  PAYMENT_VERIFICATION: {
    toStatus: 'ORDER_CONFIRMED',
    buttonLabel: 'Approve Payment →',
    style: 'gold',
  },
  ORDER_CONFIRMED: { toStatus: 'PROCESSING', buttonLabel: 'Start Preparing →', style: 'primary' },
  PROCESSING: { toStatus: 'PACKING', buttonLabel: 'Move to Packing →', style: 'primary' },
  PACKING: { toStatus: 'DISPATCHED', buttonLabel: 'Dispatch Order →', style: 'dispatch' },
  DISPATCHED: {
    toStatus: 'OUT_FOR_DELIVERY',
    buttonLabel: 'Out for Delivery →',
    style: 'primary',
  },
  OUT_FOR_DELIVERY: { toStatus: 'DELIVERED', buttonLabel: 'Mark Delivered ✓', style: 'success' },
};

const STAGE_FILTERS: Array<{ id: 'ALL' | OrderStatus; label: string }> = [
  { id: 'ALL', label: 'All Stages' },
  { id: 'ORDER_CONFIRMED', label: 'Confirmed' },
  { id: 'PROCESSING', label: 'Preparing' },
  { id: 'PACKING', label: 'Packing' },
  { id: 'DISPATCHED', label: 'Dispatched' },
  { id: 'OUT_FOR_DELIVERY', label: 'Out for Delivery' },
  { id: 'DELIVERED', label: 'Delivered' },
  { id: 'PAYMENT_VERIFICATION', label: 'Payment Check' },
  { id: 'CANCELLED', label: 'Cancelled' },
  { id: 'RETURNED', label: 'Returned' },
];

const PIPELINE_STEPS: Array<{ status: OrderStatus; label: string }> = [
  { status: 'ORDER_CONFIRMED', label: 'Confirmed' },
  { status: 'PROCESSING', label: 'Preparing' },
  { status: 'PACKING', label: 'Packing' },
  { status: 'DISPATCHED', label: 'Dispatched' },
  { status: 'OUT_FOR_DELIVERY', label: 'Out for Delivery' },
  { status: 'DELIVERED', label: 'Delivered' },
];

function getButtonStyle(variant: 'primary' | 'gold' | 'success' | 'dispatch') {
  switch (variant) {
    case 'gold':
      return 'bg-gold-500 text-navy-950 hover:bg-gold-400';
    case 'dispatch':
      return 'bg-navy-900 text-gold-400 ring-1 ring-gold-500/50 hover:bg-navy-800';
    case 'success':
      return 'bg-emerald-700 text-white hover:bg-emerald-800';
    default:
      return 'bg-navy-900 text-white hover:bg-navy-800';
  }
}

export default function AdminOrdersPage() {
  const user = useAdminAuthStore((s) => s.user);
  const pdfIframeRef = useRef<HTMLIFrameElement>(null);

  const [orders, setOrders] = useState<AdminOrderRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [channel, setChannel] = useState<'ALL' | 'ONLINE' | 'POS'>('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | OrderStatus>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busyOrderId, setBusyOrderId] = useState<string | null>(null);

  const [inspectOrder, setInspectOrder] = useState<AdminOrderRow | null>(null);
  const [actionNote, setActionNote] = useState('');
  const [dispatchOrder, setDispatchOrder] = useState<AdminOrderRow | null>(null);
  const [dispatchProvider, setDispatchProvider] = useState<
    'LOCAL_DELIVERY' | 'SHIPROCKET' | 'SELF_PICKUP'
  >('LOCAL_DELIVERY');
  const [dispatchCourier, setDispatchCourier] = useState('Nanded Local Delivery Team');
  const [dispatchAwb, setDispatchAwb] = useState('');
  const [pdfPreview, setPdfPreview] = useState<{
    url: string;
    title: string;
    filename: string;
  } | null>(null);

  const loadOrders = useCallback(async () => {
    setError(null);
    setLoading(true);
    try {
      const params = new URLSearchParams({
        page: String(page),
        limit: String(pageSize),
      });
      if (channel !== 'ALL') params.set('channel', channel);
      if (statusFilter !== 'ALL') params.set('status', statusFilter);

      const res = await apiFetch<AdminOrderRow[]>(`/orders?${params.toString()}`);
      if (!res.success) {
        setError(res.error?.message ?? 'Unable to load orders');
        return;
      }
      const list = res.data ?? [];
      setOrders(list);
      setTotal(res.meta?.total ?? list.length);
      setTotalPages(Math.max(1, res.meta?.totalPages ?? 1));
      setInspectOrder((prev) => (prev ? list.find((o) => o.id === prev.id) ?? null : null));
    } finally {
      setLoading(false);
    }
  }, [channel, statusFilter, page, pageSize]);

  useEffect(() => {
    if (user) void loadOrders();
  }, [user, loadOrders]);

  const filteredOrders = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return orders;
    return orders.filter((o) => {
      const haystack = [
        o.orderNumber,
        o.customer?.fullName ?? '',
        o.customer?.phone ?? '',
        o.shippingAddress?.recipientName ?? '',
        o.shippingAddress?.city ?? '',
        o.invoice?.invoiceNumber ?? '',
        o.shipments?.[0]?.awbCode ?? '',
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [orders, searchQuery]);

  async function handleTransition(order: AdminOrderRow, toStatus: OrderStatus, note?: string) {
    if (
      (toStatus === 'CANCELLED' || toStatus === 'RETURNED') &&
      typeof window !== 'undefined' &&
      !window.confirm(
        `Confirm marking ${order.orderNumber} as ${STATUS_META[toStatus].label}? This updates inventory and notifies the customer.`,
      )
    ) {
      return;
    }

    setError(null);
    setNotice(null);
    setBusyOrderId(order.id);
    try {
      const res = await apiFetch(`/orders/${order.id}/status`, {
        method: 'POST',
        body: JSON.stringify({ toStatus, ...(note?.trim() ? { note: note.trim() } : {}) }),
      });
      if (!res.success) {
        setError(res.error?.message ?? 'Status update failed');
        return;
      }
      setActionNote('');
      setNotice(`${order.orderNumber} updated to "${STATUS_META[toStatus].label}".`);
      await loadOrders();
    } finally {
      setBusyOrderId(null);
    }
  }

  async function handleConfirmDispatch(e: React.FormEvent) {
    e.preventDefault();
    if (!dispatchOrder) return;
    setError(null);
    setNotice(null);
    setBusyOrderId(dispatchOrder.id);

    try {
      const shipRes = await apiFetch('/orders/shipments', {
        method: 'POST',
        body: JSON.stringify({
          orderId: dispatchOrder.id,
          provider: dispatchProvider,
          courierName: dispatchCourier.trim() || undefined,
          awbCode: dispatchAwb.trim() || undefined,
        }),
      });
      if (!shipRes.success) {
        setError(shipRes.error?.message ?? 'Failed to book shipment');
        return;
      }

      const statusRes = await apiFetch(`/orders/${dispatchOrder.id}/status`, {
        method: 'POST',
        body: JSON.stringify({
          toStatus: 'DISPATCHED',
          note: dispatchAwb.trim()
            ? `Dispatched via ${dispatchCourier.trim() || dispatchProvider} (AWB: ${dispatchAwb.trim()})`
            : `Dispatched via ${dispatchCourier.trim() || dispatchProvider}`,
        }),
      });
      if (!statusRes.success) {
        setError(statusRes.error?.message ?? 'Shipment booked, but dispatch status update failed');
        return;
      }

      const dispatchedNum = dispatchOrder.orderNumber;
      setDispatchOrder(null);
      setDispatchAwb('');
      setNotice(`${dispatchedNum} dispatched and invoice/customer tracking updated.`);
      await loadOrders();
    } finally {
      setBusyOrderId(null);
    }
  }

  async function openPdf(orderId: string, type: 'invoice.pdf' | 'shipping-label.pdf') {
    setError(null);
    const result = await apiFetchBlob(`/orders/${orderId}/${type}`);
    if (!result.ok) {
      setError(result.message);
      return;
    }
    if (pdfPreview) {
      URL.revokeObjectURL(pdfPreview.url);
    }
    setPdfPreview({
      url: URL.createObjectURL(result.blob),
      title: type === 'invoice.pdf' ? 'Tax Invoice PDF' : '4x6 Shipping Label PDF',
      filename: `${orderId}-${type}`,
    });
  }

  function closePdfPreview() {
    if (pdfPreview) {
      URL.revokeObjectURL(pdfPreview.url);
    }
    setPdfPreview(null);
  }

  return (
    <main className="mx-auto max-w-7xl px-4 py-8">
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-5">
        <BrandLogo subtitle="Orders, Packing & Dispatch Workbench" />
        <div className="flex items-center gap-4">
          <Link href="/quotes" className="text-sm font-semibold text-gold-700 hover:underline">
            Custom Quotes
          </Link>
          <Link
            href="/"
            className="text-sm font-medium text-navy-900 hover:text-gold-600 hover:underline"
          >
            ← Dashboard
          </Link>
        </div>
      </header>

      {!user ? (
        <div className="mt-8 rounded-xl bg-white p-6 text-sm text-slate-600 ring-1 ring-slate-200">
          Please{' '}
          <Link href="/login" className="font-semibold text-gold-600 hover:underline">
            sign in
          </Link>{' '}
          to process orders.
        </div>
      ) : (
        <>
          {/* Controls Bar: Channels + Search + Refresh */}
          <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap gap-2">
              {(['ALL', 'ONLINE', 'POS'] as const).map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => {
                    setChannel(c);
                    setPage(1);
                  }}
                  className={`rounded-xl px-4 py-2 text-xs font-bold transition ${
                    channel === c
                      ? 'bg-navy-900 text-gold-400 shadow-sm'
                      : 'border border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  {c === 'ALL' ? 'All Orders' : `${c} Orders`}
                </button>
              ))}
            </div>

            <div className="flex flex-1 items-center justify-end gap-2 sm:max-w-sm">
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search order #, customer, phone, AWB..."
                className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs text-navy-900 placeholder:text-slate-400 focus:border-navy-900 focus:outline-none"
              />
              <button
                type="button"
                onClick={() => void loadOrders()}
                disabled={loading}
                className="shrink-0 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-bold text-navy-900 hover:bg-slate-50 disabled:opacity-50"
              >
                {loading ? 'Refreshing...' : 'Refresh'}
              </button>
            </div>
          </div>

          {/* Stage Filter Strip */}
          <div className="mt-3 flex flex-wrap gap-1.5">
            {STAGE_FILTERS.map((st) => {
              const active = statusFilter === st.id;
              return (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => {
                    setStatusFilter(st.id);
                    setPage(1);
                  }}
                  className={`rounded-full px-3 py-1 text-xs font-semibold transition ${
                    active
                      ? 'bg-gold-500 text-navy-950 shadow-sm'
                      : 'border border-slate-200 bg-white text-slate-600 hover:border-gold-400 hover:text-navy-900'
                  }`}
                >
                  {st.label}
                </button>
              );
            })}
          </div>

          {error ? (
            <div className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700">
              {error}
            </div>
          ) : null}
          {notice ? (
            <div className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800">
              {notice}
            </div>
          ) : null}

          <div className="mt-4 overflow-x-auto rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-200">
            {filteredOrders.length === 0 ? (
              <div className="py-12 text-center text-sm text-slate-500">
                {loading ? 'Loading orders...' : 'No orders found for the selected filter.'}
              </div>
            ) : (
              <table className="w-full min-w-[880px] text-left text-sm">
                <thead className="border-b border-slate-200 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  <tr>
                    <th className="py-3 pr-3">Order &amp; Items</th>
                    <th className="py-3 px-3">Customer</th>
                    <th className="py-3 px-3">Stage</th>
                    <th className="py-3 px-3 text-right">Total</th>
                    <th className="py-3 pl-3 text-right">Fulfillment Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredOrders.map((o) => {
                    const meta = STATUS_META[o.status] ?? {
                      label: o.status,
                      tone: 'neutral' as const,
                      step: 0,
                    };
                    const primary = PRIMARY_NEXT_STEP[o.status];
                    const items = o.items ?? [];
                    const firstItem = items[0];
                    const hasGiftWrap = items.some((i) => i.giftWrapRequired);
                    const hasGiftNote = items.some((i) => Boolean(i.giftMessage || i.customText));
                    const latestShipment = o.shipments?.[0];
                    const isBusy = busyOrderId === o.id;

                    return (
                      <tr key={o.id} className="align-top transition hover:bg-slate-50/70">
                        <td className="py-3.5 pr-3">
                          <div className="flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              onClick={() => setInspectOrder(o)}
                              className="font-mono text-sm font-bold text-navy-900 hover:text-gold-700 hover:underline"
                            >
                              {o.orderNumber}
                            </button>
                            <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold text-slate-600">
                              {o.channel} · {o.branch.code}
                            </span>
                            {o.hasStockConflict ? (
                              <StatusBadge label="Stock Conflict" tone="danger" />
                            ) : null}
                          </div>

                          <div className="mt-1 text-xs text-slate-600">
                            {firstItem
                              ? `${items.length} item${items.length > 1 ? 's' : ''} · ${firstItem.productNameSnapshot}${items.length > 1 ? ` +${items.length - 1} more` : ''}`
                              : 'Order items'}
                          </div>

                          <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                            <span className="text-[11px] text-slate-400">
                              {new Date(o.createdAt).toLocaleString()}
                            </span>
                            {hasGiftWrap ? (
                              <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-bold text-amber-800 ring-1 ring-amber-200">
                                Gift Wrap
                              </span>
                            ) : null}
                            {hasGiftNote ? (
                              <span className="rounded-full bg-gold-50 px-2 py-0.5 text-[10px] font-bold text-navy-900 ring-1 ring-gold-400/50">
                                Card / Custom Note
                              </span>
                            ) : null}
                            {latestShipment?.awbCode ? (
                              <span className="rounded-full bg-navy-50 px-2 py-0.5 font-mono text-[10px] font-semibold text-navy-800">
                                AWB: {latestShipment.awbCode}
                              </span>
                            ) : null}
                          </div>
                        </td>

                        <td className="py-3.5 px-3">
                          <div className="text-xs font-semibold text-navy-900">
                            {o.customer?.fullName ??
                              o.shippingAddress?.recipientName ??
                              'Guest / Walk-in'}
                          </div>
                          {o.customer?.phone || o.shippingAddress?.phone ? (
                            <div className="text-xs text-slate-500">
                              {o.customer?.phone ?? o.shippingAddress?.phone}
                            </div>
                          ) : null}
                          {o.shippingAddress?.city ? (
                            <div className="text-[11px] text-slate-400">
                              {o.shippingAddress.city}
                              {o.shippingAddress.pincode ? ` - ${o.shippingAddress.pincode}` : ''}
                            </div>
                          ) : null}
                        </td>

                        <td className="py-3.5 px-3">
                          <div className="flex flex-col items-start gap-1">
                            <StatusBadge label={meta.label} tone={meta.tone} />
                            {meta.step > 0 ? (
                              <span className="text-[10px] font-semibold text-slate-400">
                                Step {meta.step} of 7
                              </span>
                            ) : null}
                          </div>
                        </td>

                        <td className="py-3.5 px-3 text-right">
                          <div className="font-bold text-navy-900">₹{o.grandTotal}</div>
                          <div className="mt-0.5 text-[10px] font-semibold uppercase text-slate-500">
                            {o.paymentMode} · {o.paymentStatus}
                          </div>
                        </td>

                        <td className="py-3.5 pl-3">
                          <div className="flex flex-wrap items-center justify-end gap-2">
                            {primary ? (
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => {
                                  if (primary.toStatus === 'DISPATCHED' && o.channel === 'ONLINE') {
                                    setDispatchOrder(o);
                                    setDispatchProvider('LOCAL_DELIVERY');
                                    setDispatchCourier('Nanded Local Delivery Team');
                                    setDispatchAwb('');
                                    return;
                                  }
                                  void handleTransition(o, primary.toStatus);
                                }}
                                className={`rounded-lg px-3 py-1.5 text-xs font-bold shadow-sm transition disabled:opacity-50 ${getButtonStyle(primary.style)}`}
                              >
                                {isBusy ? 'Updating...' : primary.buttonLabel}
                              </button>
                            ) : null}

                            <div className="inline-flex overflow-hidden rounded-lg border border-slate-200 bg-white">
                              <button
                                type="button"
                                onClick={() => setInspectOrder(o)}
                                className="px-2.5 py-1.5 text-xs font-semibold text-navy-900 hover:bg-slate-50"
                              >
                                Items ({items.length})
                              </button>
                              <button
                                type="button"
                                onClick={() => void openPdf(o.id, 'invoice.pdf')}
                                className="border-l border-slate-200 bg-gold-50/70 px-2.5 py-1.5 text-xs font-semibold text-navy-900 hover:bg-gold-100"
                              >
                                Invoice
                              </button>
                              {o.channel === 'ONLINE' ? (
                                <button
                                  type="button"
                                  onClick={() => void openPdf(o.id, 'shipping-label.pdf')}
                                  className="border-l border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                                >
                                  Label
                                </button>
                              ) : null}
                            </div>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}

            <PaginationBar
              page={page}
              pageSize={pageSize}
              total={total}
              totalPages={totalPages}
              itemLabel="orders"
              pageSizeOptions={[10, 20, 50]}
              onPageChange={setPage}
              onPageSizeChange={(next) => {
                setPageSize(next);
                setPage(1);
              }}
            />
          </div>
        </>
      )}

      {/* Order Packing & Details Modal */}
      {inspectOrder ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-navy-950/65 p-4"
          onClick={() => setInspectOrder(null)}
        >
          <div
            className="flex max-h-[88vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl ring-1 ring-gold-500/40"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between bg-navy-900 px-5 py-4 text-white">
              <div>
                <div className="font-mono text-base font-bold text-gold-400">
                  {inspectOrder.orderNumber}
                </div>
                <div className="text-xs text-navy-100">
                  {inspectOrder.customer?.fullName ?? 'Guest'} ·{' '}
                  {inspectOrder.customer?.phone ?? inspectOrder.shippingAddress?.phone ?? ''}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setInspectOrder(null)}
                className="rounded-lg bg-white/10 px-3 py-1.5 text-xs font-bold text-white hover:bg-white/20"
              >
                Close ✕
              </button>
            </div>

            <div className="space-y-5 overflow-y-auto p-5">
              {/* Visual Fulfillment Pipeline */}
              <div>
                <div className="mb-2 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  Fulfillment Progress
                </div>
                <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-6">
                  {PIPELINE_STEPS.map((step) => {
                    const currentStep = STATUS_META[inspectOrder.status]?.step ?? 0;
                    const stepNum = STATUS_META[step.status].step;
                    const reached = currentStep >= stepNum;
                    const isCurrent = inspectOrder.status === step.status;
                    return (
                      <div
                        key={step.status}
                        className={`rounded-lg border px-2 py-1.5 text-center text-[11px] font-bold ${
                          isCurrent
                            ? 'border-gold-500 bg-navy-900 text-gold-400'
                            : reached
                              ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                              : 'border-slate-200 bg-slate-50 text-slate-400'
                        }`}
                      >
                        {step.label}
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Packing List */}
              <div>
                <div className="mb-2 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  Packing Checklist ({inspectOrder.items?.length ?? 0} Items)
                </div>
                <div className="divide-y divide-slate-100 rounded-xl border border-slate-200">
                  {(inspectOrder.items ?? []).map((item) => (
                    <div key={item.id} className="p-3 text-xs">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="font-bold text-navy-900">
                            {item.productNameSnapshot} × {item.quantity}
                          </div>
                          <div className="font-mono text-[11px] text-slate-500">
                            SKU: {item.skuSnapshot}
                          </div>
                        </div>
                        <div className="font-bold text-navy-900">₹{item.lineTotal}</div>
                      </div>
                      {item.giftWrapRequired ? (
                        <div className="mt-1.5 inline-block rounded bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-800 ring-1 ring-amber-200">
                          ✓ Luxury Gift Wrapping Required
                        </div>
                      ) : null}
                      {item.giftMessage ? (
                        <div className="mt-1.5 rounded-lg bg-gold-50 p-2 text-[11px] text-navy-900">
                          <strong>Card Message:</strong> {item.giftMessage}
                        </div>
                      ) : null}
                      {item.customText ? (
                        <div className="mt-1 rounded-lg bg-slate-50 p-2 text-[11px] text-slate-700">
                          <strong>Custom Engraving / Print:</strong> {item.customText}
                        </div>
                      ) : null}
                    </div>
                  ))}
                </div>
              </div>

              {/* Shipping & Notes */}
              {inspectOrder.shippingAddress ? (
                <div className="rounded-xl bg-slate-50 p-3 text-xs text-slate-700 ring-1 ring-slate-200">
                  <div className="font-bold text-navy-900">Delivery Address</div>
                  <div className="mt-1">
                    {inspectOrder.shippingAddress.recipientName} ·{' '}
                    {inspectOrder.shippingAddress.phone}
                  </div>
                  <div>
                    {inspectOrder.shippingAddress.line1}
                    {inspectOrder.shippingAddress.line2
                      ? `, ${inspectOrder.shippingAddress.line2}`
                      : ''}
                    , {inspectOrder.shippingAddress.city}, {inspectOrder.shippingAddress.state} -{' '}
                    {inspectOrder.shippingAddress.pincode}
                  </div>
                  {inspectOrder.notes ? (
                    <div className="mt-1.5 text-slate-600">
                      <strong>Instructions:</strong> {inspectOrder.notes}
                    </div>
                  ) : null}
                </div>
              ) : null}

              {/* Advanced Stage Transitions + Optional Note */}
              {(ORDER_STATUS_TRANSITIONS[inspectOrder.status] ?? []).length > 0 ? (
                <div className="space-y-2.5 rounded-xl border border-slate-200 p-3.5">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    Update Order Stage
                  </div>
                  <input
                    type="text"
                    value={actionNote}
                    onChange={(e) => setActionNote(e.target.value)}
                    placeholder="Optional internal note or reason (e.g. Packed with ribbon, customer request)..."
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                  />
                  <div className="flex flex-wrap gap-2">
                    {(ORDER_STATUS_TRANSITIONS[inspectOrder.status] ?? []).map((ns) => {
                      const isDestructive = ns === 'CANCELLED' || ns === 'RETURNED';
                      return (
                        <button
                          key={ns}
                          type="button"
                          disabled={busyOrderId === inspectOrder.id}
                          onClick={() => {
                            if (ns === 'DISPATCHED' && inspectOrder.channel === 'ONLINE') {
                              setInspectOrder(null);
                              setDispatchOrder(inspectOrder);
                              setDispatchProvider('LOCAL_DELIVERY');
                              setDispatchCourier('Nanded Local Delivery Team');
                              setDispatchAwb('');
                              return;
                            }
                            void handleTransition(inspectOrder, ns, actionNote);
                          }}
                          className={`rounded-lg px-3 py-1.5 text-xs font-bold transition disabled:opacity-50 ${
                            isDestructive
                              ? 'border border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100'
                              : 'bg-navy-900 text-gold-400 hover:bg-navy-800'
                          }`}
                        >
                          {ns === 'CANCELLED'
                            ? 'Cancel Order'
                            : ns === 'RETURNED'
                              ? 'Mark Returned'
                              : (PRIMARY_NEXT_STEP[inspectOrder.status]?.toStatus === ns
                                  ? PRIMARY_NEXT_STEP[inspectOrder.status]?.buttonLabel
                                  : `Move to ${STATUS_META[ns]?.label ?? ns}`)}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ) : null}
            </div>
          </div>
        </div>
      ) : null}

      {/* Dispatch / Shipment Modal */}
      {dispatchOrder ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-navy-950/65 p-4"
          onClick={() => setDispatchOrder(null)}
        >
          <form
            onSubmit={(e) => void handleConfirmDispatch(e)}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md space-y-4 rounded-2xl bg-white p-6 shadow-2xl ring-1 ring-gold-500/50"
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="text-base font-bold text-navy-900">
                  Dispatch {dispatchOrder.orderNumber}
                </h3>
                <p className="text-xs text-slate-500">
                  Books shipment, deducts reserved stock, generates GST invoice &amp; notifies
                  customer.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDispatchOrder(null)}
                className="rounded-lg px-2 py-1 text-xs font-bold text-slate-500 hover:bg-slate-100"
              >
                ✕
              </button>
            </div>

            <label className="block space-y-1 text-xs font-semibold text-navy-900">
              <span>Delivery Mode</span>
              <select
                value={dispatchProvider}
                onChange={(e) => {
                  const val = e.target.value as 'LOCAL_DELIVERY' | 'SHIPROCKET' | 'SELF_PICKUP';
                  setDispatchProvider(val);
                  if (val === 'LOCAL_DELIVERY') setDispatchCourier('Nanded Local Delivery Team');
                  else if (val === 'SELF_PICKUP') setDispatchCourier('Store Counter Pickup');
                  else setDispatchCourier('');
                }}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-normal"
              >
                <option value="LOCAL_DELIVERY">Local Nanded Delivery Rider</option>
                <option value="SHIPROCKET">Shiprocket / Outstation Courier</option>
                <option value="SELF_PICKUP">Customer Store Pickup</option>
              </select>
            </label>

            <label className="block space-y-1 text-xs font-semibold text-navy-900">
              <span>Courier / Rider Name</span>
              <input
                type="text"
                value={dispatchCourier}
                onChange={(e) => setDispatchCourier(e.target.value)}
                placeholder="e.g. Delhivery / Nanded Express Rider"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-normal"
              />
            </label>

            <label className="block space-y-1 text-xs font-semibold text-navy-900">
              <span>AWB / Tracking Code (Optional)</span>
              <input
                type="text"
                value={dispatchAwb}
                onChange={(e) => setDispatchAwb(e.target.value)}
                placeholder="Leave blank to auto-generate reference"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-normal"
              />
            </label>

            <div className="flex gap-2 pt-1">
              <button
                type="button"
                onClick={() => setDispatchOrder(null)}
                className="flex-1 rounded-xl border border-slate-300 py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busyOrderId === dispatchOrder.id}
                className="flex-1 rounded-xl bg-navy-900 py-2.5 text-xs font-bold text-gold-400 hover:bg-navy-800 disabled:opacity-50"
              >
                {busyOrderId === dispatchOrder.id
                  ? 'Dispatching...'
                  : 'Confirm Dispatch →'}
              </button>
            </div>
          </form>
        </div>
      ) : null}

      {/* PDF Preview Modal */}
      {pdfPreview ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4">
          <div className="flex h-[85vh] w-full max-w-4xl flex-col rounded-2xl bg-white p-4 shadow-xl">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3">
              <h3 className="text-base font-bold text-slate-900">{pdfPreview.title}</h3>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => pdfIframeRef.current?.contentWindow?.print()}
                  className="rounded-lg bg-navy-900 px-3.5 py-1.5 text-xs font-semibold text-gold-400 hover:bg-navy-800"
                >
                  Print Now
                </button>
                <a
                  href={pdfPreview.url}
                  download={pdfPreview.filename}
                  className="rounded-lg border border-slate-300 px-3.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Download PDF
                </a>
                <button
                  type="button"
                  onClick={closePdfPreview}
                  className="rounded-lg bg-slate-100 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-200"
                >
                  Close
                </button>
              </div>
            </div>
            <iframe
              ref={pdfIframeRef}
              src={pdfPreview.url}
              title={pdfPreview.title}
              className="h-full w-full rounded-lg border border-slate-200"
            />
          </div>
        </div>
      ) : null}
    </main>
  );
}
