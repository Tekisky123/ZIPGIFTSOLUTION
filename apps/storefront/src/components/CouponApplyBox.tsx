'use client';

import { useEffect, useState } from 'react';
import { useCartStore } from '../stores/cart-store';

const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000/api/v1';

interface CouponApplyBoxProps {
  itemsSubtotal: number;
  giftWrapTotal: number;
  onDiscountChange?: (discountAmount: number) => void;
  onValidCouponChange?: (validCode: string | null) => void;
}

/** Shared Coupon / Spin-Wheel Promo validator for Cart and Checkout. */
export function CouponApplyBox({
  itemsSubtotal,
  giftWrapTotal,
  onDiscountChange,
  onValidCouponChange,
}: CouponApplyBoxProps) {
  const { appliedCouponCode, setAppliedCouponCode } = useCartStore();
  const [inputCode, setInputCode] = useState(appliedCouponCode);
  const [discountAmount, setDiscountAmount] = useState(0);
  const [statusNote, setStatusNote] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);

  async function validateCode(codeToCheck: string) {
    const clean = codeToCheck.trim().toUpperCase();
    if (!clean) {
      setDiscountAmount(0);
      setStatusNote(null);
      setError(null);
      onDiscountChange?.(0);
      onValidCouponChange?.(null);
      return;
    }

    setChecking(true);
    setError(null);
    try {
      const res = await fetch(`${API_BASE}/offers/validate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          couponCode: clean,
          subtotal: itemsSubtotal,
          giftWrapTotal,
        }),
      });
      const json = (await res.json()) as {
        success: boolean;
        data?: { discountAmount: number; note: string; coupon: { code: string } };
        error?: { message: string };
      };
      if (!json.success || !json.data) {
        setDiscountAmount(0);
        setStatusNote(null);
        setError(json.error?.message ?? 'Invalid coupon code');
        onDiscountChange?.(0);
        onValidCouponChange?.(null);
        return;
      }
      setAppliedCouponCode(json.data.coupon.code);
      setInputCode(json.data.coupon.code);
      setDiscountAmount(json.data.discountAmount);
      setStatusNote(json.data.note);
      onDiscountChange?.(json.data.discountAmount);
      onValidCouponChange?.(json.data.coupon.code);
    } catch {
      setError('Could not validate coupon code right now.');
      onValidCouponChange?.(null);
    } finally {
      setChecking(false);
    }
  }

  useEffect(() => {
    setInputCode(appliedCouponCode);
    if (appliedCouponCode && itemsSubtotal > 0) {
      void validateCode(appliedCouponCode);
    } else if (!appliedCouponCode) {
      setDiscountAmount(0);
      setStatusNote(null);
      setError(null);
      onDiscountChange?.(0);
      onValidCouponChange?.(null);
    }
  }, [appliedCouponCode, itemsSubtotal, giftWrapTotal]);

  return (
    <div className="rounded-xl border border-gold-400/50 bg-gold-50/60 p-3.5">
      <div className="flex items-center justify-between gap-2">
        <div className="text-xs font-bold text-navy-900">Offer / Spin-Wheel Coupon Code</div>
        <button
          type="button"
          onClick={() => window.dispatchEvent(new Event('gso-open-spin'))}
          className="text-[11px] font-bold text-gold-700 hover:underline"
        >
          Spin &amp; Win →
        </button>
      </div>
      <div className="mt-2 flex gap-2">
        <input
          type="text"
          value={inputCode}
          onChange={(e) => setInputCode(e.target.value.toUpperCase())}
          placeholder="e.g. SAVE100, FREEWRAP"
          className="min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-mono text-xs uppercase text-navy-900"
        />
        <button
          type="button"
          disabled={checking || !inputCode.trim()}
          onClick={() => void validateCode(inputCode)}
          className="rounded-lg bg-navy-900 px-3.5 py-1.5 text-xs font-bold text-gold-400 hover:bg-navy-800 disabled:opacity-50"
        >
          {checking ? '...' : 'Apply'}
        </button>
        {appliedCouponCode ? (
          <button
            type="button"
            onClick={() => {
              setAppliedCouponCode('');
              setInputCode('');
            }}
            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-50"
          >
            Remove
          </button>
        ) : null}
      </div>
      {error ? <p className="mt-1.5 text-xs font-medium text-rose-700">{error}</p> : null}
      {statusNote ? (
        <p className="mt-1.5 text-xs font-semibold text-emerald-700">
          ✓ {statusNote}
          {discountAmount > 0 ? ` (Saving ₹${discountAmount})` : ''}
        </p>
      ) : null}
    </div>
  );
}
