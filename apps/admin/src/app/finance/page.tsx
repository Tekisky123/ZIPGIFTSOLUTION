'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { BrandLogo } from '@gso/ui';
import { apiFetch } from '../../lib/api';
import { useAdminAuthStore } from '../../stores/auth-store';

interface PnlSummary {
  grossSalesInclTax: number;
  discountsTotal: number;
  gstCollected: number;
  returnsAndRefunds: number;
  netSalesExclTax: number;
  cogsTotal: number;
  grossProfit: number;
  grossMarginPercent: number;
  operatingExpenses: number;
  netOperatingProfit: number;
  netMarginPercent: number;
}

interface GstSummary {
  outputCgst: number;
  outputSgst: number;
  outputIgst: number;
  totalOutputGst: number;
  totalInputCredit: number;
  netGstPayable: number;
}

interface ExpenseRow {
  id: string;
  expenseNumber: string;
  amount: string;
  vendorName: string | null;
  incurredDate: string;
  category: { name: string };
}

export default function AdminFinancePage() {
  const user = useAdminAuthStore((s) => s.user);
  const [pnl, setPnl] = useState<PnlSummary | null>(null);
  const [gst, setGst] = useState<GstSummary | null>(null);
  const [expenses, setExpenses] = useState<ExpenseRow[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!user) return;
    Promise.all([
      apiFetch<PnlSummary>('/finance/pnl'),
      apiFetch<GstSummary>('/finance/gst-report'),
      apiFetch<ExpenseRow[]>('/finance/expenses'),
    ]).then(([pnlRes, gstRes, expRes]) => {
      if (!pnlRes.success && pnlRes.error) setError(pnlRes.error.message);
      if (pnlRes.success && pnlRes.data) setPnl(pnlRes.data);
      if (gstRes.success && gstRes.data) setGst(gstRes.data);
      if (expRes.success && expRes.data) setExpenses(expRes.data);
    });
  }, [user]);

  return (
    <main className="mx-auto max-w-6xl px-4 py-8">
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-5">
        <BrandLogo subtitle="Financial Management, GST & Profit/Loss" />
        <Link href="/" className="text-sm font-medium text-navy-900 hover:text-gold-600 hover:underline">
          ← Dashboard
        </Link>
      </header>

      {!user ? (
        <div className="mt-8 rounded-xl bg-white p-6 text-sm text-slate-600 ring-1 ring-slate-200">
          Please <Link href="/login" className="font-semibold text-gold-600 hover:underline">sign in</Link> to view financial reports.
        </div>
      ) : (
        <div className="mt-6 space-y-6">
          {error ? <div className="rounded-lg bg-rose-50 p-3 text-sm text-rose-700">{error}</div> : null}

          {pnl ? (
            <section className="grid gap-4 sm:grid-cols-4">
              <div className="rounded-xl bg-white p-5 ring-1 ring-slate-200">
                <div className="text-xs text-slate-500">Net Sales (Excl. GST &amp; Returns)</div>
                <div className="mt-1 text-2xl font-bold">₹{pnl.netSalesExclTax.toLocaleString('en-IN')}</div>
              </div>
              <div className="rounded-xl bg-white p-5 ring-1 ring-slate-200">
                <div className="text-xs text-slate-500">COGS</div>
                <div className="mt-1 text-2xl font-bold">₹{pnl.cogsTotal.toLocaleString('en-IN')}</div>
              </div>
              <div className="rounded-xl bg-white p-5 ring-1 ring-slate-200">
                <div className="text-xs text-slate-500">Gross Profit ({pnl.grossMarginPercent}%)</div>
                <div className="mt-1 text-2xl font-bold text-emerald-700">
                  ₹{pnl.grossProfit.toLocaleString('en-IN')}
                </div>
              </div>
              <div className="rounded-xl bg-white p-5 ring-1 ring-slate-200">
                <div className="text-xs text-slate-500">Net Operating Profit ({pnl.netMarginPercent}%)</div>
                <div className="mt-1 text-2xl font-bold text-gold-600">
                  ₹{pnl.netOperatingProfit.toLocaleString('en-IN')}
                </div>
              </div>
            </section>
          ) : null}

          {gst ? (
            <section className="rounded-xl bg-white p-6 ring-1 ring-slate-200">
              <h2 className="text-base font-bold text-slate-900">GST Summary (Output vs Input Tax Credit)</h2>
              <div className="mt-3 grid gap-4 text-sm sm:grid-cols-4">
                <div>Output CGST: <strong>₹{gst.outputCgst}</strong></div>
                <div>Output SGST: <strong>₹{gst.outputSgst}</strong></div>
                <div>Output IGST: <strong>₹{gst.outputIgst}</strong></div>
                <div>Input Credit: <strong>₹{gst.totalInputCredit}</strong></div>
              </div>
              <div className="mt-3 text-base font-bold text-slate-900">
                Net GST Payable: ₹{gst.netGstPayable}
              </div>
            </section>
          ) : null}

          <section className="overflow-x-auto rounded-xl bg-white p-6 ring-1 ring-slate-200">
            <h2 className="mb-3 text-base font-bold text-slate-900">Operating Expenses</h2>
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 text-xs uppercase text-slate-500">
                <tr>
                  <th className="py-2">Expense #</th>
                  <th className="py-2">Category</th>
                  <th className="py-2">Vendor</th>
                  <th className="py-2">Date</th>
                  <th className="py-2 text-right">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {expenses.map((e) => (
                  <tr key={e.id}>
                    <td className="py-2 font-mono text-xs">{e.expenseNumber}</td>
                    <td className="py-2">{e.category.name}</td>
                    <td className="py-2 text-xs">{e.vendorName ?? '—'}</td>
                    <td className="py-2 text-xs">{new Date(e.incurredDate).toLocaleDateString()}</td>
                    <td className="py-2 text-right font-semibold">₹{e.amount}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        </div>
      )}
    </main>
  );
}
