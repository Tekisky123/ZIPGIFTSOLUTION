'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { BrandLogo, StatusBadge } from '@gso/ui';
import { createSupplierSchema } from '@gso/validations';
import { PaginationBar } from '../../components/PaginationBar';
import { apiFetch } from '../../lib/api';
import { useAdminAuthStore } from '../../stores/auth-store';

interface SupplierRow {
  id: string;
  code: string;
  name: string;
  phone: string;
  gstin: string | null;
  currentPayableBalance: string;
}

interface ReceiptRow {
  id: string;
  grnNumber: string;
  supplierInvoiceNo: string;
  grandTotal: string;
  paidAmount: string;
  paymentStatus: string;
  supplier: { name: string };
}

export default function AdminPurchasesPage() {
  const user = useAdminAuthStore((s) => s.user);
  const [suppliers, setSuppliers] = useState<SupplierRow[]>([]);
  const [receipts, setReceipts] = useState<ReceiptRow[]>([]);
  const [supPage, setSupPage] = useState(1);
  const [supPageSize, setSupPageSize] = useState(10);
  const [recPage, setRecPage] = useState(1);
  const [recPageSize, setRecPageSize] = useState(10);

  const supTotalPages = Math.max(1, Math.ceil(suppliers.length / supPageSize));
  const safeSupPage = Math.min(supPage, supTotalPages);
  const pagedSuppliers = useMemo(
    () =>
      suppliers.slice(
        (safeSupPage - 1) * supPageSize,
        safeSupPage * supPageSize
      ),
    [suppliers, safeSupPage, supPageSize]
  );

  const recTotalPages = Math.max(1, Math.ceil(receipts.length / recPageSize));
  const safeRecPage = Math.min(recPage, recTotalPages);
  const pagedReceipts = useMemo(
    () =>
      receipts.slice(
        (safeRecPage - 1) * recPageSize,
        safeRecPage * recPageSize
      ),
    [receipts, safeRecPage, recPageSize]
  );
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [gstin, setGstin] = useState('');
  const [error, setError] = useState<string | null>(null);

  async function loadData() {
    setError(null);
    const [supRes, recRes] = await Promise.all([
      apiFetch<SupplierRow[]>('/purchases/suppliers'),
      apiFetch<ReceiptRow[]>('/purchases/receipts'),
    ]);
    if (!supRes.success) {
      setError(supRes.error?.message ?? 'Unable to load purchases');
      return;
    }
    setSuppliers(supRes.data ?? []);
    if (recRes.success && recRes.data) setReceipts(recRes.data);
  }

  useEffect(() => {
    if (user) void loadData();
  }, [user]);

  async function handleCreateSupplier(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const parsed = createSupplierSchema.safeParse({
      name: name.trim(),
      phone: phone.replace(/\s+/g, '').trim(),
      gstin: gstin.trim() || undefined,
    });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Please enter valid supplier details.');
      return;
    }
    const res = await apiFetch('/purchases/suppliers', {
      method: 'POST',
      body: JSON.stringify(parsed.data),
    });
    if (!res.success) {
      setError(res.error?.message ?? 'Failed to add supplier');
      return;
    }
    setName('');
    setPhone('');
    setGstin('');
    await loadData();
  }

  return (
    <main className="mx-auto max-w-6xl px-4 py-8">
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-5">
        <BrandLogo subtitle="Suppliers, Purchase Orders & Landed Cost" />
        <Link href="/" className="text-sm font-medium text-navy-900 hover:text-gold-600 hover:underline">
          ← Dashboard
        </Link>
      </header>

      {!user ? (
        <div className="mt-8 rounded-xl bg-white p-6 text-sm text-slate-600 shadow-sm ring-1 ring-slate-200">
          Please{' '}
          <Link href="/login" className="font-semibold text-gold-600 hover:underline">
            sign in
          </Link>{' '}
          to manage suppliers and purchase invoices.
        </div>
      ) : (
        <div className="mt-6 grid gap-6 lg:grid-cols-3">
          <form
            onSubmit={handleCreateSupplier}
            noValidate
            className="space-y-3 rounded-xl bg-white p-6 shadow-sm ring-1 ring-slate-200"
          >
            <h2 className="text-base font-bold text-slate-900">Register Supplier</h2>
            {error ? (
              <div className="rounded-lg bg-rose-50 p-2.5 text-xs text-rose-700">{error}</div>
            ) : null}
            <input
              type="text"
              required
              placeholder="Supplier / Wholesaler Name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <input
              type="text"
              required
              placeholder="10-digit Phone"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <input
              type="text"
              placeholder="GSTIN (Optional)"
              value={gstin}
              onChange={(e) => setGstin(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <button
              type="submit"
              className="w-full rounded-lg bg-navy-900 px-4 py-2 text-sm font-semibold text-gold-400 ring-1 ring-gold-500/50 hover:bg-navy-800"
            >
              Add Supplier
            </button>
          </form>

          <div className="space-y-6 lg:col-span-2">
            <div className="overflow-x-auto rounded-xl bg-white p-6 shadow-sm ring-1 ring-slate-200">
              <h2 className="mb-3 text-base font-bold text-slate-900">
                Suppliers &amp; Outstanding Balances
              </h2>
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 text-xs uppercase text-slate-500">
                  <tr>
                    <th className="py-2">Supplier</th>
                    <th className="py-2">Phone</th>
                    <th className="py-2">GSTIN</th>
                    <th className="py-2 text-right">Payable</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {pagedSuppliers.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="py-6 text-center text-sm text-slate-500">
                        No suppliers added yet.
                      </td>
                    </tr>
                  ) : (
                    pagedSuppliers.map((s) => (
                      <tr key={s.id}>
                        <td className="py-2.5">
                          <div className="font-medium text-slate-900">{s.name}</div>
                          <div className="font-mono text-xs text-slate-500">{s.code}</div>
                        </td>
                        <td className="py-2.5 text-xs">{s.phone}</td>
                        <td className="py-2.5 font-mono text-xs">{s.gstin ?? '—'}</td>
                        <td className="py-2.5 text-right font-semibold">
                          ₹{s.currentPayableBalance}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
              <PaginationBar
                page={safeSupPage}
                pageSize={supPageSize}
                total={suppliers.length}
                totalPages={supTotalPages}
                itemLabel="suppliers"
                pageSizeOptions={[10, 20, 50]}
                onPageChange={setSupPage}
                onPageSizeChange={(next) => {
                  setSupPageSize(next);
                  setSupPage(1);
                }}
              />
            </div>

            <div className="overflow-x-auto rounded-xl bg-white p-6 shadow-sm ring-1 ring-slate-200">
              <h2 className="mb-3 text-base font-bold text-slate-900">Purchase Invoices (GRN)</h2>
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 text-xs uppercase text-slate-500">
                  <tr>
                    <th className="py-2">GRN #</th>
                    <th className="py-2">Supplier / Inv #</th>
                    <th className="py-2 text-right">Total</th>
                    <th className="py-2">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {pagedReceipts.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="py-6 text-center text-sm text-slate-500">
                        No purchase receipts recorded yet.
                      </td>
                    </tr>
                  ) : (
                    pagedReceipts.map((r) => (
                      <tr key={r.id}>
                        <td className="py-2.5 font-mono text-xs">{r.grnNumber}</td>
                        <td className="py-2.5 text-xs">
                          {r.supplier.name} · {r.supplierInvoiceNo}
                        </td>
                        <td className="py-2.5 text-right font-semibold">₹{r.grandTotal}</td>
                        <td className="py-2.5">
                          <StatusBadge
                            label={r.paymentStatus}
                            tone={r.paymentStatus === 'PAID' ? 'success' : 'warning'}
                          />
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
              <PaginationBar
                page={safeRecPage}
                pageSize={recPageSize}
                total={receipts.length}
                totalPages={recTotalPages}
                itemLabel="receipts"
                pageSizeOptions={[10, 20, 50]}
                onPageChange={setRecPage}
                onPageSizeChange={(next) => {
                  setRecPageSize(next);
                  setRecPage(1);
                }}
              />
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
