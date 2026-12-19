'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { BrandLogo, StatusBadge } from '@gso/ui';
import { PaginationBar } from '../../components/PaginationBar';
import { StudioSampleManager } from '../../components/StudioSampleManager';
import { apiFetch } from '../../lib/api';
import { useAdminAuthStore } from '../../stores/auth-store';

interface QuoteItemSnapshot {
  variantId: string;
  productName: string;
  quantity: number;
  unitPrice: number;
}

interface AdminQuoteRow {
  id: string;
  quoteNumber: string;
  recipientType: string;
  contactPhone: string;
  deliveryAddress: string;
  targetDeliveryDate: string | null;
  referenceImageUrls: string[];
  instagramUrl: string | null;
  selectedItems: QuoteItemSnapshot[] | null;
  customerNotes: string | null;
  status: 'PENDING_QUOTE' | 'QUOTED_APPROVED' | 'CONVERTED_TO_ORDER' | 'REJECTED';
  approvedAmount: string | null;
  adminEstimateNote: string | null;
  createdAt: string;
  customer: {
    id: string;
    fullName: string;
    phone: string;
    email: string | null;
  };
  order: {
    id: string;
    orderNumber: string;
    status: string;
  } | null;
}

export default function AdminCustomQuotesPage() {
  const user = useAdminAuthStore((s) => s.user);
  const [activeTab, setActiveTab] = useState<'QUOTES' | 'SAMPLES'>('QUOTES');
  const [quotes, setQuotes] = useState<AdminQuoteRow[]>([]);
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [amountDrafts, setAmountDrafts] = useState<Record<string, string>>({});
  const [noteDrafts, setNoteDrafts] = useState<Record<string, string>>({});
  const [savingId, setSavingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [quotePage, setQuotePage] = useState(1);
  const [quotePageSize, setQuotePageSize] = useState(10);

  const quoteTotalPages = Math.max(1, Math.ceil(quotes.length / quotePageSize));
  const safeQuotePage = Math.min(quotePage, quoteTotalPages);
  const pagedQuotes = useMemo(
    () =>
      quotes.slice(
        (safeQuotePage - 1) * quotePageSize,
        safeQuotePage * quotePageSize
      ),
    [quotes, safeQuotePage, quotePageSize]
  );

  async function loadQuotes() {
    setError(null);
    const qs = statusFilter !== 'ALL' ? `?status=${statusFilter}` : '';
    const res = await apiFetch<AdminQuoteRow[]>(`/orders/custom-quotes${qs}`);
    if (!res.success) {
      setError(res.error?.message ?? 'Unable to load custom hamper quotes');
      return;
    }
    const list = res.data ?? [];
    setQuotes(list);
    setAmountDrafts((prev) => {
      const next = { ...prev };
      for (const q of list) {
        if (next[q.id] === undefined && q.approvedAmount) {
          next[q.id] = q.approvedAmount;
        }
      }
      return next;
    });
    setNoteDrafts((prev) => {
      const next = { ...prev };
      for (const q of list) {
        if (next[q.id] === undefined && q.adminEstimateNote) {
          next[q.id] = q.adminEstimateNote;
        }
      }
      return next;
    });
  }

  useEffect(() => {
    if (user) void loadQuotes();
  }, [user, statusFilter]);

  async function handleApproveQuote(quoteId: string) {
    setError(null);
    setMessage(null);
    const amountNum = Number(amountDrafts[quoteId]);
    if (!amountNum || amountNum <= 0) {
      setError('Please enter a valid positive estimate amount (₹) before approving.');
      return;
    }

    setSavingId(quoteId);
    try {
      const res = await apiFetch(`/orders/custom-quotes/${quoteId}/approve`, {
        method: 'POST',
        body: JSON.stringify({
          approvedAmount: amountNum,
          adminEstimateNote: noteDrafts[quoteId]?.trim() || undefined,
        }),
      });
      if (!res.success) {
        setError(res.error?.message ?? 'Approval failed');
        return;
      }
      setMessage(
        `Estimate approved at ₹${amountNum.toFixed(2)}. Customer notified via WhatsApp & SMS.`,
      );
      await loadQuotes();
    } finally {
      setSavingId(null);
    }
  }

  async function handleRejectQuote(quoteId: string) {
    setError(null);
    setMessage(null);
    const reason = noteDrafts[quoteId]?.trim() || 'Item customization unavailable';
    setSavingId(quoteId);
    try {
      const res = await apiFetch(`/orders/custom-quotes/${quoteId}/reject`, {
        method: 'POST',
        body: JSON.stringify({ reason }),
      });
      if (!res.success) {
        setError(res.error?.message ?? 'Rejection failed');
        return;
      }
      setMessage('Quote request marked as rejected.');
      await loadQuotes();
    } finally {
      setSavingId(null);
    }
  }

  return (
    <main className="mx-auto max-w-6xl px-4 py-8">
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-5">
        <BrandLogo subtitle="Custom Hamper Quotes & Reference Approvals" />
        <div className="flex items-center gap-4 text-sm font-medium">
          <Link href="/orders" className="text-navy-900 hover:text-gold-600 hover:underline">
            Orders
          </Link>
          <Link href="/" className="text-navy-900 hover:text-gold-600 hover:underline">
            ← Dashboard
          </Link>
        </div>
      </header>

      {!user ? (
        <div className="mt-8 rounded-xl bg-white p-6 text-sm text-slate-600 shadow-sm ring-1 ring-slate-200">
          Please{' '}
          <Link href="/login" className="font-semibold text-gold-600 hover:underline">
            sign in
          </Link>{' '}
          to review customer reference photos, call/WhatsApp estimates, and approve custom hamper prices.
        </div>
      ) : (
        <div className="mt-6 space-y-5">
          <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-4">
            <button
              type="button"
              onClick={() => setActiveTab('QUOTES')}
              className={`rounded-xl px-4 py-2 text-xs font-bold transition ${
                activeTab === 'QUOTES'
                  ? 'bg-navy-900 text-gold-400'
                  : 'border border-slate-300 bg-white text-navy-900 hover:bg-gold-50'
              }`}
            >
              Customer Quote Requests ({quotes.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('SAMPLES')}
              className={`rounded-xl px-4 py-2 text-xs font-bold transition ${
                activeTab === 'SAMPLES'
                  ? 'bg-navy-900 text-gold-400'
                  : 'border border-slate-300 bg-white text-navy-900 hover:bg-gold-50'
              }`}
            >
              Upload Sample Photos &amp; Videos
            </button>
          </div>

          {activeTab === 'SAMPLES' ? (
            <StudioSampleManager />
          ) : (
            <>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap gap-2">
              {['ALL', 'PENDING_QUOTE', 'QUOTED_APPROVED', 'CONVERTED_TO_ORDER', 'REJECTED'].map(
                (st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => {
                      setStatusFilter(st);
                      setQuotePage(1);
                    }}
                    className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold ${
                      statusFilter === st
                        ? 'bg-navy-900 text-gold-400'
                        : 'border border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    {st.replace(/_/g, ' ')}
                  </button>
                ),
              )}
            </div>
            <button
              type="button"
              onClick={() => void loadQuotes()}
              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-navy-900 hover:bg-slate-50"
            >
              Refresh
            </button>
          </div>

          {error ? (
            <div className="rounded-lg bg-rose-50 p-3 text-sm text-rose-700">{error}</div>
          ) : null}
          {message ? (
            <div className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-700">{message}</div>
          ) : null}

          {quotes.length === 0 ? (
            <div className="rounded-2xl bg-white p-10 text-center text-sm text-slate-500 ring-1 ring-slate-200">
              No custom hamper quote requests match this filter yet.
            </div>
          ) : (
            <>
              <div className="space-y-4">
              {pagedQuotes.map((q) => {
                const cleanDigits = (q.contactPhone || q.customer.phone).replace(/[^\d]/g, '');
                const waDigits = cleanDigits.startsWith('91')
                  ? cleanDigits
                  : `91${cleanDigits.slice(-10)}`;
                const draftPrice = amountDrafts[q.id] ?? '';

                return (
                  <article
                    key={q.id}
                    className="rounded-2xl bg-white p-6 shadow-sm ring-1 ring-slate-200"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-100 pb-4">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-base font-bold text-navy-900">
                            {q.quoteNumber}
                          </span>
                          <StatusBadge
                            label={q.status}
                            tone={
                              q.status === 'CONVERTED_TO_ORDER' || q.status === 'QUOTED_APPROVED'
                                ? 'success'
                                : q.status === 'REJECTED'
                                  ? 'danger'
                                  : 'brand'
                            }
                          />
                        </div>
                        <div className="mt-1 text-sm font-semibold text-slate-900">
                          {q.customer.fullName} · {q.contactPhone || q.customer.phone}
                          {q.customer.email ? ` · ${q.customer.email}` : ''}
                        </div>
                        <div className="mt-0.5 text-xs text-slate-600">
                          <strong>Occasion:</strong> {q.recipientType} ·{' '}
                          <strong>Address:</strong> {q.deliveryAddress}
                          {q.targetDeliveryDate
                            ? ` · Target Date: ${new Date(q.targetDeliveryDate).toLocaleDateString()}`
                            : ''}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <a
                          href={`tel:${q.contactPhone || q.customer.phone}`}
                          className="rounded-lg border border-navy-900 px-3 py-1.5 text-xs font-bold text-navy-900 hover:bg-slate-50"
                        >
                          Call Customer
                        </a>
                        <a
                          href={`https://wa.me/${waDigits}?text=${encodeURIComponent(
                            `Hi ${q.customer.fullName}, regarding your GiftSolutionOnline custom hamper request ${q.quoteNumber} (${q.recipientType}), here is our price estimate${draftPrice ? `: Rs. ${draftPrice}` : ''}. Please check your account to approve & place order!`,
                          )}`}
                          target="_blank"
                          rel="noreferrer"
                          className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-emerald-700"
                        >
                          WhatsApp Estimate
                        </a>
                      </div>
                    </div>

                    <div className="mt-4 grid gap-4 md:grid-cols-2">
                      <div className="space-y-3 text-xs">
                        {q.customerNotes ? (
                          <div className="rounded-lg bg-slate-50 p-3 text-slate-700">
                            <strong className="block text-navy-900">Customer Instructions:</strong>
                            {q.customerNotes}
                          </div>
                        ) : null}

                        {q.instagramUrl ? (
                          <div className="rounded-lg border border-gold-400/50 bg-gold-50 p-3">
                            <strong className="block text-navy-900">Instagram / Video Reference:</strong>
                            <a
                              href={q.instagramUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="mt-1 inline-block break-all font-semibold text-navy-900 underline hover:text-gold-600"
                            >
                              {q.instagramUrl} →
                            </a>
                          </div>
                        ) : null}

                        {q.referenceImageUrls.length > 0 ? (
                          <div>
                            <strong className="mb-1.5 block text-navy-900">
                              Uploaded Reference Photos ({q.referenceImageUrls.length}):
                            </strong>
                            <div className="flex flex-wrap gap-2">
                              {q.referenceImageUrls.map((url, idx) => (
                                <a
                                  key={idx}
                                  href={url}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="overflow-hidden rounded-lg border border-slate-200 hover:ring-2 hover:ring-gold-500"
                                >
                                  <img
                                    src={url}
                                    alt={`Ref ${idx + 1}`}
                                    className="h-24 w-24 object-cover"
                                  />
                                </a>
                              ))}
                            </div>
                          </div>
                        ) : null}

                        {Array.isArray(q.selectedItems) && q.selectedItems.length > 0 ? (
                          <div>
                            <strong className="block text-navy-900">Base Products Picked:</strong>
                            <ul className="mt-1 list-disc pl-4 text-slate-600">
                              {q.selectedItems.map((it, i) => (
                                <li key={i}>
                                  {it.productName} × {it.quantity} (₹{it.unitPrice})
                                </li>
                              ))}
                            </ul>
                          </div>
                        ) : null}
                      </div>

                      <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                        {q.status === 'CONVERTED_TO_ORDER' && q.order ? (
                          <div className="space-y-2 text-xs">
                            <div className="font-bold text-emerald-700">
                              Customer Confirmed &amp; Placed Order!
                            </div>
                            <div>
                              Approved Price: <strong>₹{q.approvedAmount}</strong>
                            </div>
                            <div>
                              Order Number:{' '}
                              <span className="font-mono font-bold text-navy-900">
                                {q.order.orderNumber}
                              </span>{' '}
                              ({q.order.status})
                            </div>
                            <Link
                              href="/orders"
                              className="inline-block font-semibold text-navy-900 underline"
                            >
                              Manage in Orders →
                            </Link>
                          </div>
                        ) : (
                          <div className="space-y-3 text-xs">
                            <div className="font-bold text-navy-900">
                              Confirm Final Price Estimate for Customer
                            </div>
                            <div>
                              <label className="mb-1 block font-semibold text-slate-700">
                                Confirmed Amount (₹) *
                              </label>
                              <input
                                type="number"
                                min={1}
                                step="0.01"
                                placeholder="e.g. 1850"
                                value={amountDrafts[q.id] ?? ''}
                                onChange={(e) =>
                                  setAmountDrafts((prev) => ({ ...prev, [q.id]: e.target.value }))
                                }
                                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-bold text-navy-900"
                              />
                            </div>
                            <div>
                              <label className="mb-1 block font-semibold text-slate-700">
                                Estimate / Approval Note to Customer
                              </label>
                              <textarea
                                rows={2}
                                placeholder="e.g. Custom pink resin frame + chocolate hamper confirmed for 1-day delivery."
                                value={noteDrafts[q.id] ?? ''}
                                onChange={(e) =>
                                  setNoteDrafts((prev) => ({ ...prev, [q.id]: e.target.value }))
                                }
                                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
                              />
                            </div>
                            <div className="flex flex-wrap gap-2">
                              <button
                                type="button"
                                disabled={savingId === q.id}
                                onClick={() => void handleApproveQuote(q.id)}
                                className="flex-1 rounded-lg bg-navy-900 px-4 py-2 text-xs font-bold text-gold-400 hover:bg-navy-800 disabled:opacity-50"
                              >
                                {savingId === q.id
                                  ? 'Saving...'
                                  : q.status === 'QUOTED_APPROVED'
                                    ? 'Update Amount & Re-Notify'
                                    : 'Approve Amount & Notify Customer'}
                              </button>
                              {q.status === 'PENDING_QUOTE' ? (
                                <button
                                  type="button"
                                  disabled={savingId === q.id}
                                  onClick={() => void handleRejectQuote(q.id)}
                                  className="rounded-lg border border-rose-300 bg-white px-3 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-50"
                                >
                                  Reject
                                </button>
                              ) : null}
                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
            <PaginationBar
              page={safeQuotePage}
              pageSize={quotePageSize}
              total={quotes.length}
              totalPages={quoteTotalPages}
              itemLabel="quotes"
              pageSizeOptions={[10, 20, 50]}
              onPageChange={setQuotePage}
              onPageSizeChange={(next) => {
                setQuotePageSize(next);
                setQuotePage(1);
              }}
            />
          </>
          )}
            </>
          )}
        </div>
      )}
    </main>
  );
}
