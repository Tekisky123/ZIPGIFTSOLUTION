'use client';

import { useEffect, useState } from 'react';
import { customerApiFetch } from '../../lib/api';
import { useCustomerAuthStore } from '../../stores/customer-auth-store';

const CATEGORIES = [
  { value: 'ORDER_NOT_DELIVERED', label: 'Order Not Delivered' },
  { value: 'DELAYED_DELIVERY', label: 'Delayed Delivery' },
  { value: 'DAMAGED_PRODUCT', label: 'Damaged Product' },
  { value: 'WRONG_PRODUCT_RECEIVED', label: 'Wrong Product Received' },
  { value: 'REFUND_PENDING', label: 'Refund Pending' },
  { value: 'PAYMENT_ISSUE', label: 'Payment Issue' },
  { value: 'CANCELLATION_REQUEST', label: 'Cancellation Request' },
  { value: 'PRODUCT_QUALITY', label: 'Product Quality' },
  { value: 'PRIVACY_CONCERN', label: 'Privacy Concern' },
  { value: 'OTHER', label: 'Other' },
] as const;

interface TrackedGrievance {
  id: string;
  ticketNumber: string;
  orderNumberRef: string | null;
  category: string;
  subject: string;
  description: string;
  status: string;
  assignedOfficer?: string | null;
  submittedAt: string;
  acknowledgementDueAt: string;
  acknowledgedAt: string | null;
  resolutionDueAt: string;
  resolvedAt: string | null;
  notes: Array<{
    id: string;
    actorType: string;
    statusChangedTo: string | null;
    message: string;
    createdAt: string;
  }>;
  sla: {
    ackOverdue: boolean;
    resolutionOverdue: boolean;
  };
}

export function GrievancePortal() {
  const user = useCustomerAuthStore((s) => s.user);
  const accessToken = useCustomerAuthStore((s) => s.accessToken);

  const [activeTab, setActiveTab] = useState<'submit' | 'track'>('submit');

  const [customerName, setCustomerName] = useState('');
  const [customerEmail, setCustomerEmail] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [orderNumberRef, setOrderNumberRef] = useState('');
  const [category, setCategory] = useState<string>('ORDER_NOT_DELIVERED');
  const [subject, setSubject] = useState('');
  const [description, setDescription] = useState('');
  const [attachmentUrl, setAttachmentUrl] = useState<string | null>(null);
  const [attachmentName, setAttachmentName] = useState<string | null>(null);
  const [uploadingFile, setUploadingFile] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [receipt, setReceipt] = useState<{
    ticket: TrackedGrievance;
    emailReceiptStatus: { sent: boolean; configured: boolean; error?: string };
  } | null>(null);

  const [trackTicketNo, setTrackTicketNo] = useState('');
  const [trackVerifier, setTrackVerifier] = useState('');
  const [trackingResult, setTrackingResult] = useState<TrackedGrievance | null>(null);
  const [trackError, setTrackError] = useState<string | null>(null);
  const [trackingLoading, setTrackingLoading] = useState(false);

  const [myGrievances, setMyGrievances] = useState<TrackedGrievance[]>([]);

  useEffect(() => {
    if (user) {
      if (!customerName && user.fullName) setCustomerName(user.fullName);
      if (!customerEmail && user.email) setCustomerEmail(user.email);
      if (!customerPhone && user.phone) setCustomerPhone(user.phone);
    }
  }, [user]);

  useEffect(() => {
    if (!accessToken) {
      setMyGrievances([]);
      return;
    }
    customerApiFetch<TrackedGrievance[]>('/compliance/my-grievances').then((res) => {
      if (res.success && res.data) {
        setMyGrievances(res.data);
      }
    });
  }, [accessToken]);

  async function handleFileSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 4 * 1024 * 1024) {
      setSubmitError('Supporting file must be under 4 MB (JPG, PNG, WebP, or PDF).');
      return;
    }

    setSubmitError(null);
    setUploadingFile(true);
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(new Error('Failed to read selected file'));
        reader.readAsDataURL(file);
      });

      const res = await customerApiFetch<{ url: string }>('/compliance/grievances/attachment', {
        method: 'POST',
        body: JSON.stringify({ dataUrl }),
      });

      if (!res.success || !res.data) {
        setSubmitError(res.error?.message ?? 'File upload failed');
        return;
      }

      setAttachmentUrl(res.data.url);
      setAttachmentName(file.name);
    } catch {
      setSubmitError('Unable to upload supporting file.');
    } finally {
      setUploadingFile(false);
    }
  }

  async function handleSubmitGrievance(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setSubmitError(null);

    const res = await customerApiFetch<{
      ticket: TrackedGrievance;
      emailReceiptStatus: { sent: boolean; configured: boolean; error?: string };
    }>('/compliance/grievances', {
      method: 'POST',
      body: JSON.stringify({
        customerName: customerName.trim(),
        customerEmail: customerEmail.trim(),
        customerPhone: customerPhone.trim(),
        orderNumberRef: orderNumberRef.trim() || undefined,
        category,
        subject: subject.trim(),
        description: description.trim(),
        attachmentUrl: attachmentUrl ?? undefined,
      }),
    });

    setSubmitting(false);
    if (!res.success || !res.data) {
      setSubmitError(res.error?.message ?? 'Failed to submit grievance. Please check your inputs.');
      return;
    }

    setReceipt(res.data);
    setTrackTicketNo(res.data.ticket.ticketNumber);
    setTrackVerifier(customerEmail.trim() || customerPhone.trim());
    setSubject('');
    setDescription('');
    setAttachmentUrl(null);
    setAttachmentName(null);
  }

  async function handleTrackLookup(e: React.FormEvent) {
    e.preventDefault();
    setTrackingLoading(true);
    setTrackError(null);
    setTrackingResult(null);

    const params = new URLSearchParams({
      ticketNumber: trackTicketNo.trim(),
      verifier: trackVerifier.trim(),
    });
    const res = await customerApiFetch<TrackedGrievance>(`/compliance/grievances/track?${params.toString()}`);

    setTrackingLoading(false);
    if (!res.success || !res.data) {
      setTrackError(res.error?.message ?? 'Could not find a matching grievance ticket.');
      return;
    }
    setTrackingResult(res.data);
  }

  return (
    <section className="rounded-2xl border border-gold-500/35 bg-white p-6 shadow-sm sm:p-8">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 pb-4">
        <div>
          <span className="inline-block rounded-full bg-gold-100 px-3 py-0.5 text-[11px] font-bold uppercase tracking-wider text-navy-900">
            Statutory Redressal Portal
          </span>
          <h2 className="mt-1.5 text-xl font-bold text-navy-900">
            Submit or Track a Customer Grievance
          </h2>
          <p className="text-xs text-slate-600">
            48-hour formal review acknowledgement target · 1-month resolution commitment
          </p>
        </div>

        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setActiveTab('submit')}
            className={`rounded-lg px-3.5 py-2 text-xs font-semibold ${
              activeTab === 'submit'
                ? 'bg-navy-900 text-gold-400'
                : 'border border-navy-100 bg-slate-50 text-navy-900 hover:bg-gold-50'
            }`}
          >
            File New Grievance
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('track')}
            className={`rounded-lg px-3.5 py-2 text-xs font-semibold ${
              activeTab === 'track'
                ? 'bg-navy-900 text-gold-400'
                : 'border border-navy-100 bg-slate-50 text-navy-900 hover:bg-gold-50'
            }`}
          >
            Track Ticket Status
          </button>
        </div>
      </div>

      {activeTab === 'submit' ? (
        <div className="mt-6 space-y-6">
          {receipt && (
            <div className="rounded-xl border border-emerald-300 bg-emerald-50 p-5 text-sm text-emerald-950">
              <div className="font-bold text-emerald-900">
                Grievance Submitted Successfully — Ticket #{receipt.ticket.ticketNumber}
              </div>
              <p className="mt-1 text-xs leading-relaxed">
                Recorded on {new Date(receipt.ticket.submittedAt).toLocaleString('en-IN')}. Current status:{' '}
                <strong>{receipt.ticket.status}</strong> (awaiting formal officer review within 48 hours by{' '}
                {new Date(receipt.ticket.acknowledgementDueAt).toLocaleString('en-IN')}; full resolution SLA by{' '}
                {new Date(receipt.ticket.resolutionDueAt).toLocaleDateString('en-IN')}).
              </p>
              <p className="mt-1 text-xs text-emerald-800">
                {receipt.emailReceiptStatus.sent
                  ? 'Confirmation email dispatched to your registered email address.'
                  : 'Receipt logged in your account & grievance register (live SMTP email dispatch activates once SMTP settings are configured).'}
              </p>
            </div>
          )}

          {submitError && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-700">
              {submitError}
            </div>
          )}

          <form onSubmit={(e) => void handleSubmitGrievance(e)} className="grid gap-4 md:grid-cols-2">
            <label className="space-y-1 text-xs font-semibold text-navy-900">
              <span>Customer Full Name *</span>
              <input
                required
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                placeholder="Enter your full name"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal"
              />
            </label>

            <label className="space-y-1 text-xs font-semibold text-navy-900">
              <span>Registered Email Address *</span>
              <input
                type="email"
                required
                value={customerEmail}
                onChange={(e) => setCustomerEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal"
              />
            </label>

            <label className="space-y-1 text-xs font-semibold text-navy-900">
              <span>10-Digit Mobile Number *</span>
              <input
                type="tel"
                required
                value={customerPhone}
                onChange={(e) => setCustomerPhone(e.target.value)}
                placeholder="e.g. 9876543210"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal"
              />
            </label>

            <label className="space-y-1 text-xs font-semibold text-navy-900">
              <span>Order ID / Number (Optional)</span>
              <input
                value={orderNumberRef}
                onChange={(e) => setOrderNumberRef(e.target.value)}
                placeholder="e.g. GSO-261217-..."
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal"
              />
            </label>

            <label className="space-y-1 text-xs font-semibold text-navy-900">
              <span>Complaint Category *</span>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal"
              >
                {CATEGORIES.map((c) => (
                  <option key={c.value} value={c.value}>
                    {c.label}
                  </option>
                ))}
              </select>
            </label>

            <label className="space-y-1 text-xs font-semibold text-navy-900">
              <span>Complaint Subject *</span>
              <input
                required
                minLength={4}
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                placeholder="Brief summary of the issue"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal"
              />
            </label>

            <label className="space-y-1 text-xs font-semibold text-navy-900 md:col-span-2">
              <span>Detailed Complaint *</span>
              <textarea
                required
                minLength={15}
                rows={4}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Describe what happened, date/time of delivery or payment, and the resolution you are requesting..."
                className="w-full rounded-lg border border-slate-300 p-3 text-sm font-normal"
              />
            </label>

            <div className="space-y-1 text-xs font-semibold text-navy-900 md:col-span-2">
              <span>Supporting Attachment (Optional — Photo or PDF up to 4 MB)</span>
              <div className="flex flex-wrap items-center gap-3">
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp,application/pdf"
                  onChange={(e) => void handleFileSelect(e)}
                  className="text-xs font-normal text-slate-600"
                />
                {uploadingFile && <span className="text-xs text-amber-700">Uploading file...</span>}
                {attachmentName && (
                  <span className="rounded bg-emerald-100 px-2 py-0.5 text-[11px] font-semibold text-emerald-800">
                    Attached: {attachmentName}
                  </span>
                )}
              </div>
            </div>

            <div className="flex justify-end md:col-span-2">
              <button
                type="submit"
                disabled={submitting || uploadingFile}
                className="rounded-xl bg-navy-900 px-6 py-2.5 text-sm font-bold text-gold-400 ring-1 ring-gold-500/50 hover:bg-navy-800 disabled:opacity-60"
              >
                {submitting ? 'Submitting Complaint...' : 'Submit Official Grievance'}
              </button>
            </div>
          </form>
        </div>
      ) : (
        <div className="mt-6 space-y-6">
          <form onSubmit={(e) => void handleTrackLookup(e)} className="grid gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
            <label className="space-y-1 text-xs font-semibold text-navy-900">
              <span>Grievance Ticket Number *</span>
              <input
                required
                value={trackTicketNo}
                onChange={(e) => setTrackTicketNo(e.target.value)}
                placeholder="e.g. GSO-GRV-261217-..."
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-normal"
              />
            </label>
            <label className="space-y-1 text-xs font-semibold text-navy-900">
              <span>Registered Email or 10-Digit Phone *</span>
              <input
                required
                value={trackVerifier}
                onChange={(e) => setTrackVerifier(e.target.value)}
                placeholder="Email or mobile number used"
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-normal"
              />
            </label>
            <button
              type="submit"
              disabled={trackingLoading}
              className="rounded-lg bg-navy-900 px-5 py-2.5 text-xs font-bold text-gold-400 hover:bg-navy-800"
            >
              {trackingLoading ? 'Checking...' : 'Track Ticket'}
            </button>
          </form>

          {trackError && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-700">
              {trackError}
            </div>
          )}

          {trackingResult && (
            <div className="space-y-4 rounded-xl border border-gold-500/40 bg-white p-5">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
                <div>
                  <span className="font-mono text-sm font-bold text-navy-900">
                    {trackingResult.ticketNumber}
                  </span>
                  <h3 className="text-base font-bold text-navy-900">{trackingResult.subject}</h3>
                </div>
                <span className="rounded-full bg-navy-900 px-3 py-1 text-xs font-bold text-gold-400">
                  {trackingResult.status.replaceAll('_', ' ')}
                </span>
              </div>

              <div className="grid gap-3 text-xs sm:grid-cols-3">
                <div className="rounded-lg bg-slate-50 p-3">
                  <div className="text-slate-500">Submitted</div>
                  <div className="font-semibold text-navy-900">
                    {new Date(trackingResult.submittedAt).toLocaleString('en-IN')}
                  </div>
                </div>
                <div className="rounded-lg bg-slate-50 p-3">
                  <div className="text-slate-500">48-Hour Acknowledgement</div>
                  <div className="font-semibold text-navy-900">
                    {trackingResult.acknowledgedAt
                      ? `Acknowledged ${new Date(trackingResult.acknowledgedAt).toLocaleString('en-IN')}`
                      : `Target: ${new Date(trackingResult.acknowledgementDueAt).toLocaleString('en-IN')}`}
                  </div>
                </div>
                <div className="rounded-lg bg-slate-50 p-3">
                  <div className="text-slate-500">1-Month Resolution Target</div>
                  <div className="font-semibold text-navy-900">
                    {trackingResult.resolvedAt
                      ? `Resolved ${new Date(trackingResult.resolvedAt).toLocaleDateString('en-IN')}`
                      : new Date(trackingResult.resolutionDueAt).toLocaleDateString('en-IN')}
                  </div>
                </div>
              </div>

              <div className="space-y-2">
                <div className="text-xs font-bold uppercase tracking-wide text-slate-500">
                  Ticket Updates
                </div>
                {trackingResult.notes.map((n) => (
                  <div key={n.id} className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs">
                    <div className="flex justify-between font-semibold text-navy-900">
                      <span>{n.actorType}{n.statusChangedTo ? ` · → ${n.statusChangedTo}` : ''}</span>
                      <span className="font-normal text-slate-500">
                        {new Date(n.createdAt).toLocaleString('en-IN')}
                      </span>
                    </div>
                    <p className="mt-1 text-slate-700">{n.message}</p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {myGrievances.length > 0 && (
            <div className="space-y-2 pt-2">
              <h3 className="text-xs font-bold uppercase tracking-wide text-slate-500">
                Your Recent Account Grievances
              </h3>
              <div className="grid gap-2 sm:grid-cols-2">
                {myGrievances.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setTrackingResult(t)}
                    className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-left text-xs hover:border-gold-500"
                  >
                    <div className="flex justify-between font-bold text-navy-900">
                      <span>{t.ticketNumber}</span>
                      <span>{t.status.replaceAll('_', ' ')}</span>
                    </div>
                    <div className="mt-1 truncate text-slate-700">{t.subject}</div>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
