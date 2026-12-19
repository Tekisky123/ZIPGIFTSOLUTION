'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { BrandLogo } from '@gso/ui';
import { apiFetch } from '../../lib/api';
import { useAdminAuthStore } from '../../stores/auth-store';
import { BusinessConfigTab } from '../../components/compliance/BusinessConfigTab';
import { GrievanceQueueTab } from '../../components/compliance/GrievanceQueueTab';
import { LegalPagesTab } from '../../components/compliance/LegalPagesTab';
import type {
  BusinessComplianceConfigDto,
  ComplianceStatusDto,
  GrievanceAlertsDto,
  GrievanceTicketDto,
  LegalPageDto,
} from '../../components/compliance/types';

export default function AdminCompliancePage() {
  const user = useAdminAuthStore((s) => s.user);
  const [tab, setTab] = useState<'grievances' | 'business' | 'pages'>('grievances');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [config, setConfig] = useState<BusinessComplianceConfigDto | null>(null);
  const [complianceStatus, setComplianceStatus] = useState<ComplianceStatusDto | null>(null);
  const [pages, setPages] = useState<LegalPageDto[]>([]);

  const [tickets, setTickets] = useState<GrievanceTicketDto[]>([]);
  const [alerts, setAlerts] = useState<GrievanceAlertsDto>({
    totalOpen: 0,
    ackOverdueCount: 0,
    ackDueSoonCount: 0,
    resolutionOverdueCount: 0,
    resolutionDueSoonCount: 0,
  });
  const [assignableAdmins, setAssignableAdmins] = useState<
    Array<{ id: string; fullName: string; email: string }>
  >([]);

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [overdueOnly, setOverdueOnly] = useState(false);

  async function loadOverview() {
    const res = await apiFetch<{
      config: BusinessComplianceConfigDto;
      complianceStatus: ComplianceStatusDto;
      pages: LegalPageDto[];
    }>('/compliance/admin/overview');
    if (res.success && res.data) {
      setConfig(res.data.config);
      setComplianceStatus(res.data.complianceStatus);
      setPages(res.data.pages);
    } else if (!res.success) {
      setError(res.error?.message ?? 'Unable to load compliance overview');
    }
  }

  async function loadGrievances() {
    const params = new URLSearchParams();
    if (search.trim()) params.set('search', search.trim());
    if (statusFilter) params.set('status', statusFilter);
    if (fromDate) params.set('fromDate', fromDate);
    if (toDate) params.set('toDate', toDate);
    if (overdueOnly) params.set('overdueOnly', 'true');

    const res = await apiFetch<{
      tickets: GrievanceTicketDto[];
      alerts: GrievanceAlertsDto;
      assignableAdmins: Array<{ id: string; fullName: string; email: string }>;
    }>(`/compliance/admin/grievances?${params.toString()}`);

    if (res.success && res.data) {
      setTickets(res.data.tickets);
      setAlerts(res.data.alerts);
      setAssignableAdmins(res.data.assignableAdmins);
    }
  }

  useEffect(() => {
    if (!user) {
      setLoading(false);
      return;
    }
    setLoading(true);
    Promise.all([loadOverview(), loadGrievances()]).finally(() => setLoading(false));
  }, [user]);

  if (!user) {
    return (
      <main className="mx-auto max-w-xl px-6 py-16 text-center">
        <h1 className="text-xl font-bold text-navy-900">Admin Sign In Required</h1>
        <p className="mt-2 text-sm text-slate-600">
          Please sign in to the GiftSolutionsOnline Admin ERP to manage legal policies and customer grievances.
        </p>
        <Link
          href="/login"
          className="mt-4 inline-block rounded-xl bg-navy-900 px-5 py-2.5 text-sm font-semibold text-gold-400"
        >
          Go to Admin Login
        </Link>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-slate-50 pb-16">
      <header className="border-b border-navy-100 bg-white">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-6 py-4">
          <div className="flex items-center gap-3">
            <Link href="/">
              <BrandLogo subtitle="Legal Compliance & Grievance Redressal" />
            </Link>
          </div>
          <div className="flex items-center gap-3">
            <Link
              href="/"
              className="rounded-lg border border-navy-100 bg-white px-3 py-1.5 text-xs font-semibold text-navy-900 hover:border-gold-500 hover:bg-gold-50"
            >
              ← Dashboard
            </Link>
            <Link
              href="/orders"
              className="rounded-lg border border-navy-100 bg-white px-3 py-1.5 text-xs font-semibold text-navy-900 hover:border-gold-500 hover:bg-gold-50"
            >
              Orders
            </Link>
            <Link
              href="/audit"
              className="rounded-lg border border-navy-100 bg-white px-3 py-1.5 text-xs font-semibold text-navy-900 hover:border-gold-500 hover:bg-gold-50"
            >
              Audit Log
            </Link>
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-7xl space-y-6 px-6 pt-6">
        {error && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
            {error}
          </div>
        )}

        {complianceStatus && !complianceStatus.isBusinessInfoComplete && (
          <div className="rounded-2xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950 shadow-sm">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="font-bold text-amber-900">
                  Action Required: Incomplete Business &amp; Statutory Compliance Profile
                </h2>
                <p className="mt-1 text-xs text-amber-900">
                  Placeholders are currently displayed on your storefront. Legal pages cannot be marked live/published until these mandatory fields are filled:{' '}
                  <strong>
                    {complianceStatus.missingMandatoryFields.map((f) => f.label).join(', ')}
                  </strong>
                  .
                </p>
                {!complianceStatus.smtpEmailConfigured && (
                  <p className="mt-1 text-xs text-amber-800">
                    Note: SMTP email credentials (<code>SMTP_HOST</code>, <code>SMTP_USER</code>, <code>SMTP_PASS</code>) are not configured yet — grievance email confirmations are queued/logged locally until SMTP is added.
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => setTab('business')}
                className="shrink-0 rounded-lg bg-navy-900 px-3 py-2 text-xs font-semibold text-gold-400 hover:bg-navy-800"
              >
                Complete Business Info →
              </button>
            </div>
          </div>
        )}

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setTab('grievances')}
            className={`rounded-xl px-4 py-2 text-sm font-semibold transition ${
              tab === 'grievances'
                ? 'bg-navy-900 text-gold-400'
                : 'border border-navy-100 bg-white text-navy-900 hover:bg-gold-50'
            }`}
          >
            Grievance Redressal Queue ({alerts.totalOpen} Open
            {alerts.ackOverdueCount + alerts.resolutionOverdueCount > 0
              ? ` · ${alerts.ackOverdueCount + alerts.resolutionOverdueCount} Overdue`
              : ''}
            )
          </button>
          <button
            type="button"
            onClick={() => setTab('business')}
            className={`rounded-xl px-4 py-2 text-sm font-semibold transition ${
              tab === 'business'
                ? 'bg-navy-900 text-gold-400'
                : 'border border-navy-100 bg-white text-navy-900 hover:bg-gold-50'
            }`}
          >
            Business Info &amp; Grievance Officer
          </button>
          <button
            type="button"
            onClick={() => setTab('pages')}
            className={`rounded-xl px-4 py-2 text-sm font-semibold transition ${
              tab === 'pages'
                ? 'bg-navy-900 text-gold-400'
                : 'border border-navy-100 bg-white text-navy-900 hover:bg-gold-50'
            }`}
          >
            10 Legal &amp; Policy Pages
          </button>
        </div>

        {loading ? (
          <div className="rounded-2xl border border-navy-100 bg-white p-10 text-center text-sm text-slate-500">
            Loading Legal Compliance workspace...
          </div>
        ) : (
          <>
            {tab === 'grievances' && (
              <GrievanceQueueTab
                tickets={tickets}
                alerts={alerts}
                assignableAdmins={assignableAdmins}
                search={search}
                statusFilter={statusFilter}
                fromDate={fromDate}
                toDate={toDate}
                overdueOnly={overdueOnly}
                onSearchChange={setSearch}
                onStatusFilterChange={setStatusFilter}
                onFromDateChange={setFromDate}
                onToDateChange={setToDate}
                onOverdueOnlyChange={setOverdueOnly}
                onApplyFilters={loadGrievances}
                onTicketUpdated={(updated) => {
                  setTickets((prev) => prev.map((t) => (t.id === updated.id ? updated : t)));
                  void loadGrievances();
                }}
              />
            )}

            {tab === 'business' && config && complianceStatus && (
              <BusinessConfigTab
                config={config}
                complianceStatus={complianceStatus}
                onUpdated={(nextConfig, nextStatus) => {
                  setConfig(nextConfig);
                  setComplianceStatus(nextStatus);
                  void loadOverview();
                }}
              />
            )}

            {tab === 'pages' && complianceStatus && (
              <LegalPagesTab
                pages={pages}
                complianceStatus={complianceStatus}
                onPageSaved={(updatedPage) =>
                  setPages((prev) => prev.map((p) => (p.id === updatedPage.id ? updatedPage : p)))
                }
              />
            )}
          </>
        )}
      </div>
    </main>
  );
}
