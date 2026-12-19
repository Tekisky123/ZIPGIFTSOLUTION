'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { BrandLogo, StatusBadge } from '@gso/ui';
import { PaginationBar } from '../../components/PaginationBar';
import { apiFetch } from '../../lib/api';
import { useAdminAuthStore } from '../../stores/auth-store';

interface AdminCouponRow {
  id: string;
  code: string;
  title: string;
  discountType: 'PERCENT' | 'FLAT' | 'FREE_GIFT_WRAP';
  discountValue: number;
  minOrderAmount: number;
  maxDiscountAmount: number | null;
  spinWeight: number;
  showOnSpinner: boolean;
  usedCount: number;
  maxUses: number | null;
  isActive: boolean;
}

export default function AdminOffersPage() {
  const user = useAdminAuthStore((s) => s.user);
  const [coupons, setCoupons] = useState<AdminCouponRow[]>([]);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  const totalPages = Math.max(1, Math.ceil(coupons.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const pagedCoupons = useMemo(
    () => coupons.slice((safePage - 1) * pageSize, safePage * pageSize),
    [coupons, safePage, pageSize]
  );
  const [code, setCode] = useState('');
  const [title, setTitle] = useState('');
  const [discountType, setDiscountType] = useState<'FLAT' | 'PERCENT' | 'FREE_GIFT_WRAP'>('FLAT');
  const [discountValue, setDiscountValue] = useState('100');
  const [minOrderAmount, setMinOrderAmount] = useState('999');
  const [maxDiscountAmount, setMaxDiscountAmount] = useState('');
  const [spinWeight, setSpinWeight] = useState('15');
  const [showOnSpinner, setShowOnSpinner] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  async function loadCoupons() {
    setError(null);
    const res = await apiFetch<AdminCouponRow[]>('/offers/admin');
    if (!res.success) {
      setError(res.error?.message ?? 'Unable to load offers');
      return;
    }
    setCoupons(res.data ?? []);
  }

  useEffect(() => {
    if (user) void loadCoupons();
  }, [user]);

  async function handleCreateCoupon(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setMessage(null);
    const res = await apiFetch('/offers/admin', {
      method: 'POST',
      body: JSON.stringify({
        code: code.trim().toUpperCase(),
        title: title.trim(),
        discountType,
        discountValue: Number(discountValue),
        minOrderAmount: Number(minOrderAmount || 0),
        maxDiscountAmount: maxDiscountAmount.trim() ? Number(maxDiscountAmount) : null,
        spinWeight: Number(spinWeight || 10),
        showOnSpinner,
        isActive: true,
      }),
    });
    if (!res.success) {
      setError(res.error?.message ?? 'Failed to create coupon');
      return;
    }
    setCode('');
    setTitle('');
    setMessage('Offer coupon created and synced to Storefront!');
    await loadCoupons();
  }

  async function handleToggle(c: AdminCouponRow, field: 'isActive' | 'showOnSpinner') {
    setError(null);
    const res = await apiFetch(`/offers/admin/${c.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ [field]: !c[field] }),
    });
    if (!res.success) {
      setError(res.error?.message ?? 'Update failed');
      return;
    }
    await loadCoupons();
  }

  return (
    <main className="mx-auto max-w-6xl px-4 py-8">
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-5">
        <BrandLogo subtitle="Offer Spinner & Promo Coupons" />
        <Link href="/" className="text-sm font-medium text-navy-900 hover:text-gold-600 hover:underline">
          ← Dashboard
        </Link>
      </header>

      {!user ? (
        <div className="mt-8 rounded-xl bg-white p-6 text-sm text-slate-600 ring-1 ring-slate-200">
          Please <Link href="/login" className="font-semibold text-gold-600 hover:underline">sign in</Link> to manage store offers.
        </div>
      ) : (
        <>
          {error ? <div className="mt-4 rounded-lg bg-rose-50 p-3 text-sm text-rose-700">{error}</div> : null}
          {message ? <div className="mt-4 rounded-lg bg-emerald-50 p-3 text-sm text-emerald-700">{message}</div> : null}

          <div className="mt-6 grid gap-6 lg:grid-cols-3">
            <form
              onSubmit={handleCreateCoupon}
              className="h-fit space-y-3 rounded-xl bg-white p-6 shadow-sm ring-1 ring-slate-200"
            >
              <h2 className="text-base font-bold text-slate-900">Create Promo / Wheel Offer</h2>
              <input
                type="text"
                required
                placeholder="Code (e.g. DIWALI200)"
                value={code}
                onChange={(e) => setCode(e.target.value.toUpperCase())}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm uppercase"
              />
              <input
                type="text"
                required
                placeholder="Display Title (e.g. ₹200 Diwali Gift Saver)"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
              <select
                value={discountType}
                onChange={(e) => setDiscountType(e.target.value as 'FLAT' | 'PERCENT' | 'FREE_GIFT_WRAP')}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              >
                <option value="FLAT">Flat Discount (₹)</option>
                <option value="PERCENT">Percentage Discount (%)</option>
                <option value="FREE_GIFT_WRAP">Free Luxury Gift Wrapping</option>
              </select>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="mb-0.5 block text-[11px] font-semibold text-slate-600">
                    {discountType === 'PERCENT' ? 'Percent %' : 'Amount ₹'}
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={discountValue}
                    onChange={(e) => setDiscountValue(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-0.5 block text-[11px] font-semibold text-slate-600">
                    Min Order ₹
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={minOrderAmount}
                    onChange={(e) => setMinOrderAmount(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-sm"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="mb-0.5 block text-[11px] font-semibold text-slate-600">
                    Max Cap ₹ (Opt)
                  </label>
                  <input
                    type="number"
                    min="1"
                    placeholder="Optional"
                    value={maxDiscountAmount}
                    onChange={(e) => setMaxDiscountAmount(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-0.5 block text-[11px] font-semibold text-slate-600">
                    Spin Weight
                  </label>
                  <input
                    type="number"
                    min="1"
                    max="100"
                    value={spinWeight}
                    onChange={(e) => setSpinWeight(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-sm"
                  />
                </div>
              </div>
              <label className="flex items-center gap-2 text-xs text-slate-700">
                <input
                  type="checkbox"
                  checked={showOnSpinner}
                  onChange={(e) => setShowOnSpinner(e.target.checked)}
                />
                Include in Storefront Spin-the-Wheel Modal
              </label>
              <button
                type="submit"
                className="w-full rounded-lg bg-navy-900 py-2 text-sm font-bold text-gold-400 hover:bg-navy-800"
              >
                Create Offer
              </button>
            </form>

            <div className="rounded-xl bg-white p-6 shadow-sm ring-1 ring-slate-200 lg:col-span-2">
              <h2 className="text-base font-bold text-slate-900">Active Offers &amp; Spinner Slices ({coupons.length})</h2>
              <div className="mt-4 divide-y divide-slate-100">
                {pagedCoupons.length === 0 ? (
                  <p className="py-6 text-center text-sm text-slate-500">No offers created yet.</p>
                ) : (
                  pagedCoupons.map((c) => (
                    <div key={c.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="rounded bg-gold-100 px-2 py-0.5 font-mono text-xs font-extrabold text-navy-900">
                            {c.code}
                          </span>
                          <span className="font-semibold text-slate-900">{c.title}</span>
                          <StatusBadge
                            label={c.isActive ? 'Active' : 'Paused'}
                            tone={c.isActive ? 'success' : 'warning'}
                          />
                        </div>
                        <div className="mt-1 text-xs text-slate-500">
                          Type: {c.discountType} · Value: {c.discountValue} · Min Order: ₹{c.minOrderAmount}
                          {c.maxDiscountAmount ? ` · Cap: ₹${c.maxDiscountAmount}` : ''} · Used: {c.usedCount} times
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => void handleToggle(c, 'showOnSpinner')}
                          className={`rounded border px-2.5 py-1 text-xs font-semibold ${
                            c.showOnSpinner
                              ? 'border-gold-500 bg-gold-50 text-navy-900'
                              : 'border-slate-200 text-slate-500'
                          }`}
                        >
                          {c.showOnSpinner ? 'On Wheel' : 'Code Only'}
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleToggle(c, 'isActive')}
                          className="rounded border border-slate-300 px-2.5 py-1 text-xs font-semibold text-navy-900 hover:bg-slate-50"
                        >
                          {c.isActive ? 'Pause' : 'Enable'}
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
              <PaginationBar
                page={safePage}
                pageSize={pageSize}
                total={coupons.length}
                totalPages={totalPages}
                itemLabel="offers"
                pageSizeOptions={[10, 20, 50]}
                onPageChange={setPage}
                onPageSizeChange={(next) => {
                  setPageSize(next);
                  setPage(1);
                }}
              />
            </div>
          </div>
        </>
      )}
    </main>
  );
}
