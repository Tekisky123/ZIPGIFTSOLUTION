'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { DEFAULT_BRANCH_CONFIG } from '@gso/shared';
import { BrandLogo, StatusBadge } from '@gso/ui';
import { apiFetch } from '../lib/api';
import { useAdminAuthStore } from '../stores/auth-store';

interface OwnerDashboardData {
  kpis: {
    todaySales: number;
    monthlySales: number;
    onlineSales: number;
    offlineSales: number;
    totalOrders: number;
    pendingOrders: number;
    totalProducts: number;
    lowStockProducts: number;
    purchaseValue: number;
    inventoryValuation: number;
    expenses: number;
    grossProfit: number;
    netOperatingProfit: number;
  };
  dailyTrend: Array<{ date: string; online: number; pos: number }>;
  bestSellingProducts: Array<{ sku: string; name: string; qtySold: number; revenue: number }>;
  slowMovingProducts: Array<{ sku: string; name: string; onHandQty: number; qtySold: number }>;
  branchPerformance: Array<{ code: string; name: string; orders: number; sales: number; expenses: number }>;
  employeePerformance: Array<{ name: string; bills: number; sales: number }>;
}

interface BranchOption {
  id: string;
  code: string;
  name: string;
}

export default function AdminHomePage() {
  const { user, activeBranchId, setActiveBranchId, clearSession } = useAdminAuthStore();
  const [preset, setPreset] = useState('last_30_days');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [branches, setBranches] = useState<BranchOption[]>([]);
  const [dashboard, setDashboard] = useState<OwnerDashboardData | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!user) return;
    apiFetch<BranchOption[]>('/branches').then((res) => {
      if (res.success && res.data) setBranches(res.data);
    });
  }, [user]);

  useEffect(() => {
    if (!user) return;
    setError(null);
    const params = new URLSearchParams({ preset });
    if (preset === 'custom' && fromDate) params.set('fromDate', fromDate);
    if (preset === 'custom' && toDate) params.set('toDate', toDate);

    apiFetch<OwnerDashboardData>(`/analytics/owner-dashboard?${params.toString()}`).then((res) => {
      if (!res.success) {
        setError(res.error?.message ?? 'Analytics unavailable for your role');
        setDashboard(null);
        return;
      }
      setDashboard(res.data ?? null);
    });
  }, [user, preset, fromDate, toDate, activeBranchId]);

  async function handleLogout() {
    await apiFetch('/auth/logout', { method: 'POST' });
    clearSession();
  }

  return (
    <main className="mx-auto max-w-7xl px-4 py-8">
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-gold-500/30 pb-5">
        <BrandLogo subtitle="admin.giftsolutiononline.com" />
        <div className="flex flex-wrap items-center gap-2">
          <StatusBadge label={`Default: ${DEFAULT_BRANCH_CONFIG.CODE}`} tone="success" />
          {user ? (
            <>
              <Link href="/catalog" className="rounded-lg border border-navy-100 bg-white px-3 py-1.5 text-xs font-semibold text-navy-900 hover:border-gold-500 hover:bg-gold-50">
                Catalog
              </Link>
              <Link href="/inventory" className="rounded-lg border border-navy-100 bg-white px-3 py-1.5 text-xs font-semibold text-navy-900 hover:border-gold-500 hover:bg-gold-50">
                Inventory
              </Link>
              <Link href="/purchases" className="rounded-lg border border-navy-100 bg-white px-3 py-1.5 text-xs font-semibold text-navy-900 hover:border-gold-500 hover:bg-gold-50">
                Purchases
              </Link>
              <Link href="/orders" className="rounded-lg border border-navy-100 bg-white px-3 py-1.5 text-xs font-semibold text-navy-900 hover:border-gold-500 hover:bg-gold-50">
                Orders
              </Link>
              <Link href="/quotes" className="rounded-lg border border-gold-400 bg-gold-50 px-3 py-1.5 text-xs font-semibold text-navy-900 hover:border-gold-500 hover:bg-gold-100">
                Custom Quotes
              </Link>
              <Link href="/offers" className="rounded-lg border border-gold-400 bg-gold-50 px-3 py-1.5 text-xs font-semibold text-navy-900 hover:border-gold-500 hover:bg-gold-100">
                Offers &amp; Wheel
              </Link>
              <Link href="/finance" className="rounded-lg border border-navy-100 bg-white px-3 py-1.5 text-xs font-semibold text-navy-900 hover:border-gold-500 hover:bg-gold-50">
                Finance
              </Link>
              <Link href="/staff" className="rounded-lg border border-navy-100 bg-white px-3 py-1.5 text-xs font-semibold text-navy-900 hover:border-gold-500 hover:bg-gold-50">
                Staff
              </Link>
              <Link href="/audit" className="rounded-lg border border-navy-100 bg-white px-3 py-1.5 text-xs font-semibold text-navy-900 hover:border-gold-500 hover:bg-gold-50">
                Audit
              </Link>
              <Link href="/compliance" className="rounded-lg border border-gold-400 bg-gold-50 px-3 py-1.5 text-xs font-semibold text-navy-900 hover:border-gold-500 hover:bg-gold-100">
                Legal &amp; Compliance
              </Link>
              <button
                type="button"
                onClick={() => void handleLogout()}
                className="rounded-lg bg-navy-900 px-3 py-1.5 text-xs font-semibold text-gold-400 ring-1 ring-gold-500/50 hover:bg-navy-800"
              >
                {user.fullName} · Sign Out
              </button>
            </>
          ) : (
            <Link
              href="/login"
              className="rounded-lg bg-navy-900 px-4 py-1.5 text-xs font-semibold text-gold-400 ring-1 ring-gold-500/50 hover:bg-navy-800"
            >
              Sign In
            </Link>
          )}
        </div>
      </header>

      {!user ? (
        <section className="mt-8 rounded-2xl bg-gradient-to-br from-navy-950 via-navy-900 to-navy-800 p-8 text-white shadow-lg ring-1 ring-gold-500/40">
          <h1 className="text-xl font-bold text-white">GiftSolutionOnline Owner &amp; ERP Control Center</h1>
          <p className="mt-2 text-sm text-slate-300">
            Sign in with your Owner, Manager, or Operations Staff credentials to access remote analytics, inventory ledger, purchasing, order fulfillment, and GST financials.
          </p>
          <Link
            href="/login"
            className="mt-5 inline-block rounded-xl bg-gold-500 px-5 py-2.5 text-sm font-bold text-navy-950 hover:bg-gold-400"
          >
            Sign In to ERP
          </Link>
        </section>
      ) : (
        <div className="mt-6 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-white p-4 shadow-sm ring-1 ring-slate-200">
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={preset}
                onChange={(e) => setPreset(e.target.value)}
                className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium"
              >
                <option value="today">Today</option>
                <option value="yesterday">Yesterday</option>
                <option value="last_7_days">Last 7 Days</option>
                <option value="last_30_days">Last 30 Days</option>
                <option value="this_month">This Month</option>
                <option value="previous_month">Previous Month</option>
                <option value="custom">Custom Range</option>
              </select>
              {preset === 'custom' ? (
                <>
                  <input
                    type="date"
                    value={fromDate}
                    onChange={(e) => setFromDate(e.target.value)}
                    className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                  />
                  <input
                    type="date"
                    value={toDate}
                    onChange={(e) => setToDate(e.target.value)}
                    className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                  />
                </>
              ) : null}
            </div>

            {user.isGlobalAccess ? (
              <select
                value={activeBranchId}
                onChange={(e) => setActiveBranchId(e.target.value)}
                className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium"
              >
                <option value="ALL">All Branches (Consolidated)</option>
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.code} — {b.name}
                  </option>
                ))}
              </select>
            ) : null}
          </div>

          {error ? (
            <div className="rounded-xl bg-amber-50 p-4 text-sm text-amber-800">{error}</div>
          ) : null}

          {dashboard ? (
            <>
              <section className="grid gap-4 sm:grid-cols-2 md:grid-cols-4 lg:grid-cols-5">
                {[
                  { label: "Today's Sales", val: `₹${dashboard.kpis.todaySales.toLocaleString('en-IN')}` },
                  { label: 'Monthly Sales', val: `₹${dashboard.kpis.monthlySales.toLocaleString('en-IN')}` },
                  { label: 'Online Sales', val: `₹${dashboard.kpis.onlineSales.toLocaleString('en-IN')}` },
                  { label: 'Offline POS Sales', val: `₹${dashboard.kpis.offlineSales.toLocaleString('en-IN')}` },
                  { label: 'Net Operating Profit', val: `₹${dashboard.kpis.netOperatingProfit.toLocaleString('en-IN')}` },
                  { label: 'Gross Profit', val: `₹${dashboard.kpis.grossProfit.toLocaleString('en-IN')}` },
                  { label: 'Inventory Valuation', val: `₹${dashboard.kpis.inventoryValuation.toLocaleString('en-IN')}` },
                  { label: 'Purchase Value', val: `₹${dashboard.kpis.purchaseValue.toLocaleString('en-IN')}` },
                  { label: 'Expenses', val: `₹${dashboard.kpis.expenses.toLocaleString('en-IN')}` },
                  { label: 'Orders / Pending / Low Stock', val: `${dashboard.kpis.totalOrders} / ${dashboard.kpis.pendingOrders} / ${dashboard.kpis.lowStockProducts}` },
                ].map((card) => (
                  <div key={card.label} className="rounded-xl bg-white p-4 shadow-sm ring-1 ring-slate-200">
                    <div className="text-xs text-slate-500">{card.label}</div>
                    <div className="mt-1 text-lg font-bold text-slate-900">{card.val}</div>
                  </div>
                ))}
              </section>

              <section className="rounded-xl bg-white p-6 shadow-sm ring-1 ring-slate-200">
                <h2 className="mb-4 text-base font-bold text-slate-900">Online vs Offline POS Revenue</h2>
                <div className="h-72 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={dashboard.dailyTrend}>
                      <CartesianGrid strokeDasharray="3 3" />
                      <XAxis dataKey="date" fontSize={11} />
                      <YAxis fontSize={11} />
                      <Tooltip />
                      <Legend />
                      <Bar dataKey="online" name="Online (₹)" fill="#D4AF37" radius={[4, 4, 0, 0]} />
                      <Bar dataKey="pos" name="POS Counter (₹)" fill="#0B1D36" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </section>

              <div className="grid gap-6 md:grid-cols-2">
                <section className="rounded-xl bg-white p-6 shadow-sm ring-1 ring-slate-200">
                  <h2 className="mb-3 text-base font-bold text-slate-900">Best-Selling Products</h2>
                  <ul className="divide-y divide-slate-100 text-sm">
                    {dashboard.bestSellingProducts.map((p) => (
                      <li key={p.sku} className="flex justify-between py-2">
                        <span>{p.name} ({p.qtySold})</span>
                        <strong>₹{p.revenue.toLocaleString('en-IN')}</strong>
                      </li>
                    ))}
                  </ul>
                </section>

                <section className="rounded-xl bg-white p-6 shadow-sm ring-1 ring-slate-200">
                  <h2 className="mb-3 text-base font-bold text-slate-900">Branch &amp; Employee Performance</h2>
                  <ul className="divide-y divide-slate-100 text-sm">
                    {dashboard.branchPerformance.map((b) => (
                      <li key={b.code} className="flex justify-between py-2">
                        <span>{b.code} — {b.name} ({b.orders} orders)</span>
                        <strong>₹{b.sales.toLocaleString('en-IN')}</strong>
                      </li>
                    ))}
                  </ul>
                </section>
              </div>
            </>
          ) : null}
        </div>
      )}
    </main>
  );
}
