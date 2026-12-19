'use client';

import { useMemo, useState } from 'react';
import { apiFetch } from '../../lib/api';
import { useAdminAuthStore } from '../../stores/auth-store';
import { PaginationBar } from '../PaginationBar';
import type { GrievanceAlertsDto, GrievanceTicketDto } from './types';

const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000/api/v1';

const GRIEVANCE_STATUS_OPTIONS = [
  'SUBMITTED',
  'ACKNOWLEDGED',
  'UNDER_REVIEW',
  'AWAITING_CUSTOMER_INFO',
  'RESOLVED',
  'CLOSED',
] as const;

const GRIEVANCE_CATEGORY_LABELS: Record<string, string> = {
  ORDER_NOT_DELIVERED: 'Order Not Delivered',
  DELAYED_DELIVERY: 'Delayed Delivery',
  DAMAGED_PRODUCT: 'Damaged Product',
  WRONG_PRODUCT_RECEIVED: 'Wrong Product Received',
  REFUND_PENDING: 'Refund Pending',
  PAYMENT_ISSUE: 'Payment Issue',
  CANCELLATION_REQUEST: 'Cancellation Request',
  PRODUCT_QUALITY: 'Product Quality',
  PRIVACY_CONCERN: 'Privacy Concern',
  OTHER: 'Other',
};

interface Props {
  tickets: GrievanceTicketDto[];
  alerts: GrievanceAlertsDto;
  assignableAdmins: Array<{ id: string; fullName: string; email: string }>;
  search: string;
  statusFilter: string;
  fromDate: string;
  toDate: string;
  overdueOnly: boolean;
  onSearchChange: (v: string) => void;
  onStatusFilterChange: (v: string) => void;
  onFromDateChange: (v: string) => void;
  onToDateChange: (v: string) => void;
  onOverdueOnlyChange: (v: boolean) => void;
  onApplyFilters: () => Promise<void>;
  onTicketUpdated: (ticket: GrievanceTicketDto) => void;
}

export function GrievanceQueueTab({
  tickets,
  alerts,
  assignableAdmins,
  search,
  statusFilter,
  fromDate,
  toDate,
  overdueOnly,
  onSearchChange,
  onStatusFilterChange,
  onFromDateChange,
  onToDateChange,
  onOverdueOnlyChange,
  onApplyFilters,
  onTicketUpdated,
}: Props) {
  const [selectedId, setSelectedId] = useState<string>(tickets[0]?.id ?? '');
  const selected = tickets.find((t) => t.id === selectedId) ?? tickets[0] ?? null;

  const [nextStatus, setNextStatus] = useState('');
  const [assignedTo, setAssignedTo] = useState('');
  const [replyMessage, setReplyMessage] = useState('');
  const [isInternalNote, setIsInternalNote] = useState(false);
  const [markAcknowledged, setMarkAcknowledged] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [ticketPage, setTicketPage] = useState(1);
  const [ticketPageSize, setTicketPageSize] = useState(10);

  const ticketTotalPages = Math.max(1, Math.ceil(tickets.length / ticketPageSize));
  const safeTicketPage = Math.min(ticketPage, ticketTotalPages);
  const pagedTickets = useMemo(
    () =>
      tickets.slice(
        (safeTicketPage - 1) * ticketPageSize,
        safeTicketPage * ticketPageSize
      ),
    [tickets, safeTicketPage, ticketPageSize]
  );

  function selectTicket(t: GrievanceTicketDto) {
    setSelectedId(t.id);
    setNextStatus(t.status);
    setAssignedTo(t.assignedToUserId ?? '');
    setReplyMessage('');
    setError(null);
    setFeedback(null);
  }

  async function handleUpdateTicketMeta(e: React.FormEvent) {
    e.preventDefault();
    if (!selected) return;
    setBusy(true);
    setError(null);
    setFeedback(null);

    const res = await apiFetch<GrievanceTicketDto>(`/compliance/admin/grievances/${selected.id}`, {
      method: 'PATCH',
      body: JSON.stringify({
        status: nextStatus || selected.status,
        assignedToUserId: assignedTo || null,
      }),
    });

    setBusy(false);
    if (!res.success || !res.data) {
      setError(res.error?.message ?? 'Failed to update complaint status');
      return;
    }

    onTicketUpdated(res.data);
    setFeedback(`Ticket ${res.data.ticketNumber} updated to ${res.data.status}.`);
  }

  async function handleSendNoteOrReply(e: React.FormEvent) {
    e.preventDefault();
    if (!selected || !replyMessage.trim()) return;
    setBusy(true);
    setError(null);
    setFeedback(null);

    const res = await apiFetch<{
      ticket: GrievanceTicketDto;
      emailResult: { sent: boolean; configured: boolean; error?: string } | null;
    }>(`/compliance/admin/grievances/${selected.id}/notes`, {
      method: 'POST',
      body: JSON.stringify({
        message: replyMessage.trim(),
        isInternal: isInternalNote,
        markAsAcknowledged: !isInternalNote && markAcknowledged && selected.status === 'SUBMITTED',
      }),
    });

    setBusy(false);
    if (!res.success || !res.data) {
      setError(res.error?.message ?? 'Failed to post response');
      return;
    }

    onTicketUpdated(res.data.ticket);
    setReplyMessage('');
    if (isInternalNote) {
      setFeedback('Internal audit note recorded.');
    } else if (res.data.emailResult?.sent) {
      setFeedback('Customer email response dispatched and logged.');
    } else {
      setFeedback(
        `Customer response saved in ticket timeline (${res.data.emailResult?.error ?? 'SMTP not configured yet'}).`,
      );
    }
  }

  async function handleExportCsv() {
    const token = useAdminAuthStore.getState().accessToken;
    const params = new URLSearchParams();
    if (search.trim()) params.set('search', search.trim());
    if (statusFilter) params.set('status', statusFilter);
    if (fromDate) params.set('fromDate', fromDate);
    if (toDate) params.set('toDate', toDate);
    if (overdueOnly) params.set('overdueOnly', 'true');

    const res = await fetch(`${API_BASE}/compliance/admin/grievances/export.csv?${params.toString()}`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      credentials: 'include',
    });
    if (!res.ok) {
      setError('Unable to export CSV report.');
      return;
    }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `giftsolution-grievances-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="space-y-6">
      {/* SLA Alert Strip */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-navy-100 bg-white p-4 shadow-sm">
          <div className="text-xs font-medium text-slate-500">Open Grievances</div>
          <div className="mt-1 text-2xl font-bold text-navy-900">{alerts.totalOpen}</div>
        </div>
        <div
          className={`rounded-xl border p-4 shadow-sm ${
            alerts.ackOverdueCount > 0 ? 'border-rose-300 bg-rose-50' : 'border-navy-100 bg-white'
          }`}
        >
          <div className="text-xs font-semibold text-rose-800">48-Hour Ack Overdue</div>
          <div className="mt-1 text-2xl font-bold text-rose-700">{alerts.ackOverdueCount}</div>
          <div className="text-[11px] text-rose-700">
            Due within 12h: {alerts.ackDueSoonCount}
          </div>
        </div>
        <div
          className={`rounded-xl border p-4 shadow-sm ${
            alerts.resolutionOverdueCount > 0 ? 'border-rose-300 bg-rose-50' : 'border-navy-100 bg-white'
          }`}
        >
          <div className="text-xs font-semibold text-rose-800">1-Month Resolution Overdue</div>
          <div className="mt-1 text-2xl font-bold text-rose-700">
            {alerts.resolutionOverdueCount}
          </div>
          <div className="text-[11px] text-amber-800">
            Due within 5 days: {alerts.resolutionDueSoonCount}
          </div>
        </div>
        <div className="flex flex-col justify-between rounded-xl border border-gold-400/50 bg-gold-50/40 p-4">
          <div className="text-xs font-semibold text-navy-900">Export Statutory Register</div>
          <button
            type="button"
            onClick={() => void handleExportCsv()}
            className="mt-2 rounded-lg bg-navy-900 px-3 py-2 text-xs font-semibold text-gold-400 hover:bg-navy-800"
          >
            Download CSV / Excel Report
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-end gap-3 rounded-2xl border border-navy-100 bg-white p-4 shadow-sm">
        <label className="min-w-[200px] flex-1 space-y-1 text-xs font-semibold text-navy-900">
          <span>Search Ticket #, Order ID, Customer or Subject</span>
          <input
            value={search}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="e.g. GSO-GRV-... or GSO-..."
            className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm font-normal"
          />
        </label>
        <label className="space-y-1 text-xs font-semibold text-navy-900">
          <span>Status</span>
          <select
            value={statusFilter}
            onChange={(e) => onStatusFilterChange(e.target.value)}
            className="rounded-lg border border-slate-200 px-3 py-2 text-sm font-normal"
          >
            <option value="">All Statuses</option>
            {GRIEVANCE_STATUS_OPTIONS.map((st) => (
              <option key={st} value={st}>
                {st.replaceAll('_', ' ')}
              </option>
            ))}
          </select>
        </label>
        <label className="space-y-1 text-xs font-semibold text-navy-900">
          <span>From Date</span>
          <input
            type="date"
            value={fromDate}
            onChange={(e) => onFromDateChange(e.target.value)}
            className="rounded-lg border border-slate-200 px-3 py-2 text-sm font-normal"
          />
        </label>
        <label className="space-y-1 text-xs font-semibold text-navy-900">
          <span>To Date</span>
          <input
            type="date"
            value={toDate}
            onChange={(e) => onToDateChange(e.target.value)}
            className="rounded-lg border border-slate-200 px-3 py-2 text-sm font-normal"
          />
        </label>
        <label className="flex items-center gap-2 pb-2 text-xs font-semibold text-rose-800">
          <input
            type="checkbox"
            checked={overdueOnly}
            onChange={(e) => onOverdueOnlyChange(e.target.checked)}
          />
          <span>Overdue Only</span>
        </label>
        <button
          type="button"
          onClick={() => void onApplyFilters()}
          className="rounded-lg bg-navy-900 px-4 py-2 text-xs font-semibold text-gold-400 hover:bg-navy-800"
        >
          Apply Filters
        </button>
      </div>

      {/* Queue + Detail */}
      <div className="grid gap-6 lg:grid-cols-[360px_1fr]">
        <div className="space-y-2 rounded-2xl border border-navy-100 bg-white p-4 shadow-sm">
          <h3 className="text-sm font-bold text-navy-900">
            Complaints ({tickets.length})
          </h3>
          {tickets.length === 0 ? (
            <p className="py-6 text-center text-xs text-slate-500">
              No grievance tickets match the active filter.
            </p>
          ) : (
            <>
              <div className="space-y-2">
                {pagedTickets.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => selectTicket(t)}
                    className={`w-full rounded-xl border p-3 text-left text-xs transition ${
                      selected?.id === t.id
                        ? 'border-gold-500 bg-navy-900 text-white'
                        : 'border-slate-200 bg-slate-50 text-navy-900 hover:border-gold-400'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 font-bold">
                      <span>{t.ticketNumber}</span>
                      <span
                        className={`rounded px-1.5 py-0.5 text-[10px] ${
                          t.sla.isAnyOverdue
                            ? 'bg-rose-100 text-rose-800'
                            : t.sla.isAnyDueSoon
                              ? 'bg-amber-100 text-amber-800'
                              : 'bg-emerald-100 text-emerald-800'
                        }`}
                      >
                        {t.status.replaceAll('_', ' ')}
                      </span>
                    </div>
                    <div className="mt-1 truncate font-semibold">{t.subject}</div>
                    <div
                      className={`mt-1 flex items-center justify-between text-[11px] ${
                        selected?.id === t.id ? 'text-slate-300' : 'text-slate-500'
                      }`}
                    >
                      <span>{t.customerName}</span>
                      <span>{new Date(t.submittedAt).toLocaleDateString()}</span>
                    </div>
                  </button>
                ))}
              </div>
              <PaginationBar
                page={safeTicketPage}
                pageSize={ticketPageSize}
                total={tickets.length}
                totalPages={ticketTotalPages}
                itemLabel="tickets"
                pageSizeOptions={[10, 20, 50]}
                onPageChange={setTicketPage}
                onPageSizeChange={(next) => {
                  setTicketPageSize(next);
                  setTicketPage(1);
                }}
              />
            </>
          )}
        </div>

        {selected && (
          <div className="space-y-5 rounded-2xl border border-navy-100 bg-white p-6 shadow-sm">
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-navy-100 pb-4">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-sm font-bold text-navy-900">
                    {selected.ticketNumber}
                  </span>
                  <span className="rounded-full bg-gold-100 px-2.5 py-0.5 text-[11px] font-semibold text-navy-900">
                    {GRIEVANCE_CATEGORY_LABELS[selected.category] ?? selected.category}
                  </span>
                  {selected.sla.ackOverdue && (
                    <span className="rounded-full bg-rose-100 px-2.5 py-0.5 text-[11px] font-bold text-rose-800">
                      48h Ack Overdue
                    </span>
                  )}
                  {selected.sla.resolutionOverdue && (
                    <span className="rounded-full bg-rose-100 px-2.5 py-0.5 text-[11px] font-bold text-rose-800">
                      1-Month SLA Overdue
                    </span>
                  )}
                </div>
                <h3 className="mt-1 text-lg font-bold text-navy-900">{selected.subject}</h3>
                <p className="mt-0.5 text-xs text-slate-600">
                  Customer: <strong>{selected.customerName}</strong> ({selected.customerEmail} ·{' '}
                  {selected.customerPhone})
                  {selected.orderNumberRef ? ` · Order Ref: ${selected.orderNumberRef}` : ''}
                </p>
              </div>
              {selected.attachmentUrl && (
                <a
                  href={selected.attachmentUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="rounded-lg border border-navy-100 px-3 py-1.5 text-xs font-semibold text-navy-900 hover:bg-slate-50"
                >
                  View Attachment →
                </a>
              )}
            </div>

            {error && (
              <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs text-rose-700">
                {error}
              </div>
            )}
            {feedback && (
              <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs text-emerald-700">
                {feedback}
              </div>
            )}

            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm text-navy-900">
              <div className="text-[11px] font-bold uppercase tracking-wide text-slate-500">
                Customer Complaint Description
              </div>
              <p className="mt-1 whitespace-pre-wrap">{selected.description}</p>
            </div>

            {/* SLA Clock Grid */}
            <div className="grid gap-3 text-xs sm:grid-cols-3">
              <div className="rounded-lg border border-slate-200 p-3">
                <div className="text-slate-500">Submitted At</div>
                <div className="font-semibold text-navy-900">
                  {new Date(selected.submittedAt).toLocaleString()}
                </div>
              </div>
              <div className="rounded-lg border border-slate-200 p-3">
                <div className="text-slate-500">48h Acknowledgement SLA</div>
                <div className="font-semibold text-navy-900">
                  {selected.acknowledgedAt
                    ? `Ack: ${new Date(selected.acknowledgedAt).toLocaleString()}`
                    : `Due: ${new Date(selected.acknowledgementDueAt).toLocaleString()}`}
                </div>
              </div>
              <div className="rounded-lg border border-slate-200 p-3">
                <div className="text-slate-500">1-Month Resolution SLA</div>
                <div className="font-semibold text-navy-900">
                  {selected.resolvedAt
                    ? `Resolved: ${new Date(selected.resolvedAt).toLocaleString()}`
                    : `Due: ${new Date(selected.resolutionDueAt).toLocaleString()}`}
                </div>
              </div>
            </div>

            {/* Status & Assignment Form */}
            <form
              onSubmit={(e) => void handleUpdateTicketMeta(e)}
              className="grid gap-3 rounded-xl border border-navy-100 bg-slate-50 p-4 sm:grid-cols-3 sm:items-end"
            >
              <label className="space-y-1 text-xs font-semibold text-navy-900">
                <span>Workflow Status</span>
                <select
                  value={nextStatus || selected.status}
                  onChange={(e) => setNextStatus(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-normal"
                >
                  {GRIEVANCE_STATUS_OPTIONS.map((st) => (
                    <option key={st} value={st}>
                      {st.replaceAll('_', ' ')}
                    </option>
                  ))}
                </select>
              </label>

              <label className="space-y-1 text-xs font-semibold text-navy-900">
                <span>Assign Administrator</span>
                <select
                  value={assignedTo}
                  onChange={(e) => setAssignedTo(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-normal"
                >
                  <option value="">Unassigned</option>
                  {assignableAdmins.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.fullName}
                    </option>
                  ))}
                </select>
              </label>

              <button
                type="submit"
                disabled={busy}
                className="rounded-lg bg-navy-900 px-4 py-2 text-xs font-semibold text-gold-400 hover:bg-navy-800 disabled:opacity-60"
              >
                Save Status / Assignee
              </button>
            </form>

            {/* Note / Customer Response Form */}
            <form onSubmit={(e) => void handleSendNoteOrReply(e)} className="space-y-3 rounded-xl border border-navy-100 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h4 className="text-xs font-bold uppercase tracking-wide text-navy-900">
                  Add Audit Note or Send Customer Email Reply
                </h4>
                <div className="flex items-center gap-4 text-xs font-semibold">
                  <label className="flex items-center gap-1.5 text-navy-900">
                    <input
                      type="checkbox"
                      checked={isInternalNote}
                      onChange={(e) => setIsInternalNote(e.target.checked)}
                    />
                    <span>Internal Staff Note Only (Hidden from Customer)</span>
                  </label>
                  {!isInternalNote && selected.status === 'SUBMITTED' && (
                    <label className="flex items-center gap-1.5 text-emerald-800">
                      <input
                        type="checkbox"
                        checked={markAcknowledged}
                        onChange={(e) => setMarkAcknowledged(e.target.checked)}
                      />
                      <span>Mark Status as Acknowledged</span>
                    </label>
                  )}
                </div>
              </div>
              <textarea
                required
                rows={3}
                value={replyMessage}
                onChange={(e) => setReplyMessage(e.target.value)}
                placeholder={
                  isInternalNote
                    ? 'Record internal investigation findings, courier proof, or refund approval note...'
                    : 'Write formal customer response (dispatched to registered customer email and visible in tracker)...'
                }
                className="w-full rounded-lg border border-slate-200 p-3 text-sm"
              />
              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={busy}
                  className="rounded-lg bg-navy-900 px-4 py-2 text-xs font-semibold text-gold-400 hover:bg-navy-800 disabled:opacity-60"
                >
                  {isInternalNote ? 'Save Internal Note' : 'Send Customer Response'}
                </button>
              </div>
            </form>

            {/* Complete Complaint Timeline */}
            <div className="space-y-2">
              <h4 className="text-xs font-bold uppercase tracking-wide text-slate-600">
                Audit History &amp; Communication Log
              </h4>
              <div className="space-y-2">
                {selected.notes.map((n) => (
                  <div
                    key={n.id}
                    className={`rounded-lg border px-3 py-2 text-xs ${
                      n.isInternal
                        ? 'border-amber-200 bg-amber-50/70'
                        : 'border-slate-200 bg-slate-50'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 font-semibold text-navy-900">
                      <span>
                        {n.actor?.fullName ?? n.actorType}{' '}
                        {n.isInternal ? '(Internal Note)' : '(Customer Visible)'}
                        {n.statusChangedTo ? ` · → ${n.statusChangedTo}` : ''}
                      </span>
                      <span className="text-[11px] font-normal text-slate-500">
                        {new Date(n.createdAt).toLocaleString()}
                      </span>
                    </div>
                    <p className="mt-1 whitespace-pre-wrap text-slate-700">{n.message}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
