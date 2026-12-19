'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { ORDER_STATUS_TRANSITIONS, type OrderStatus } from '@gso/shared';
import { BrandLogo, StatusBadge } from '@gso/ui';
import { PaginationBar } from '../../components/PaginationBar';
import { apiFetch, apiFetchBlob } from '../../lib/api';
import { useAdminAuthStore } from '../../stores/auth-store';

interface AdminOrderRow {
  id: string;
  orderNumber: string;
  channel: 'ONLINE' | 'POS';
  status: OrderStatus;
  paymentStatus: string;
  grandTotal: string;
  hasStockConflict: boolean;
  createdAt: string;
  branch: { code: string };
  customer: { fullName: string; phone: string } | null;
}

export default function AdminOrdersPage() {
  const user = useAdminAuthStore((s) => s.user);
  const pdfIframeRef = useRef<HTMLIFrameElement>(null);
  const [orders, setOrders] = useState<AdminOrderRow[]>([]);
  const [channel, setChannel] = useState<'ALL' | 'ONLINE' | 'POS'>('ALL');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [error, setError] = useState<string | null>(null);
  const [pdfPreview, setPdfPreview] = useState<{ url: string; title: string; filename: string } | null>(null);

  async function loadOrders() {
    setError(null);
    const params = new URLSearchParams({
      page: String(page),
      limit: String(pageSize),
    });
    if (channel !== 'ALL') params.set('channel', channel);
    const res = await apiFetch<AdminOrderRow[]>(`/orders?${params.toString()}`);
    if (!res.success) {
      setError(res.error?.message ?? 'Unable to load orders');
      return;
    }
    setOrders(res.data ?? []);
    setTotal(res.meta?.total ?? (res.data?.length ?? 0));
    setTotalPages(Math.max(1, res.meta?.totalPages ?? 1));
  }

  useEffect(() => {
    if (user) void loadOrders();
  }, [user, channel, page, pageSize]);

  async function handleTransition(orderId: string, toStatus: OrderStatus) {
    setError(null);
    const res = await apiFetch(`/orders/${orderId}/status`, {
      method: 'POST',
      body: JSON.stringify({ toStatus }),
    });
    if (!res.success) {
      setError(res.error?.message ?? 'Status update failed');
      return;
    }
    await loadOrders();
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
    <main className="mx-auto max-w-6xl px-4 py-8">
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-5">
        <BrandLogo subtitle="Orders, Packing & Dispatch" />
        <div className="flex items-center gap-4">
          <Link href="/quotes" className="text-sm font-semibold text-gold-700 hover:underline">
            Custom Quotes
          </Link>
          <Link href="/" className="text-sm font-medium text-navy-900 hover:text-gold-600 hover:underline">
            ← Dashboard
          </Link>
        </div>
      </header>

      {!user ? (
        <div className="mt-8 rounded-xl bg-white p-6 text-sm text-slate-600 ring-1 ring-slate-200">
          Please <Link href="/login" className="font-semibold text-gold-600 hover:underline">sign in</Link> to process orders.
        </div>
      ) : (
        <>
          <div className="mt-6 flex gap-2">
            {(['ALL', 'ONLINE', 'POS'] as const).map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => {
                  setChannel(c);
                  setPage(1);
                }}
                className={`rounded-lg px-4 py-2 text-xs font-semibold ${
                  channel === c ? 'bg-navy-900 text-gold-400' : 'border border-slate-300 bg-white text-slate-700'
                }`}
              >
                {c} Orders
              </button>
            ))}
          </div>

          {error ? <div className="mt-4 rounded-lg bg-rose-50 p-3 text-sm text-rose-700">{error}</div> : null}

          <div className="mt-4 overflow-x-auto rounded-xl bg-white p-6 shadow-sm ring-1 ring-slate-200">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 text-xs uppercase text-slate-500">
                <tr>
                  <th className="py-2">Order #</th>
                  <th className="py-2">Channel / Branch</th>
                  <th className="py-2">Status</th>
                  <th className="py-2 text-right">Total</th>
                  <th className="py-2 text-right">Fulfillment Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {orders.map((o) => {
                  const nextStatuses = ORDER_STATUS_TRANSITIONS[o.status] ?? [];
                  return (
                    <tr key={o.id}>
                      <td className="py-3">
                        <div className="font-mono font-semibold">{o.orderNumber}</div>
                        <div className="text-xs text-slate-500">{o.customer?.fullName ?? 'Guest / Walk-in'}</div>
                      </td>
                      <td className="py-3 text-xs">
                        {o.channel} · {o.branch.code}
                        {o.hasStockConflict ? (
                          <div className="mt-1">
                            <StatusBadge label="Stock Conflict" tone="danger" />
                          </div>
                        ) : null}
                      </td>
                      <td className="py-3">
                        <StatusBadge label={o.status} tone="brand" />
                      </td>
                      <td className="py-3 text-right font-semibold">₹{o.grandTotal}</td>
                      <td className="py-3 text-right space-x-2">
                        {nextStatuses.slice(0, 2).map((ns) => (
                          <button
                            key={ns}
                            type="button"
                            onClick={() => void handleTransition(o.id, ns)}
                            className="rounded border border-slate-300 px-2 py-1 text-xs hover:bg-slate-50"
                          >
                            → {ns}
                          </button>
                        ))}
                        <button
                          type="button"
                          onClick={() => void openPdf(o.id, 'invoice.pdf')}
                          className="rounded border border-gold-500/60 bg-gold-50 px-2 py-1 text-xs font-medium text-navy-900 hover:bg-gold-100"
                        >
                          Invoice PDF
                        </button>
                        {o.channel === 'ONLINE' ? (
                          <button
                            type="button"
                            onClick={() => void openPdf(o.id, 'shipping-label.pdf')}
                            className="rounded border border-slate-300 px-2 py-1 text-xs"
                          >
                            Label
                          </button>
                        ) : null}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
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
