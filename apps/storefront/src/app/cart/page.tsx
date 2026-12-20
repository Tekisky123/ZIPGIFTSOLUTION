'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { BrandLogo, StatusBadge } from '@gso/ui';
import { CouponApplyBox } from '../../components/CouponApplyBox';
import { useCartStore } from '../../stores/cart-store';
import { useCustomerAuthStore } from '../../stores/customer-auth-store';

const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000/api/v1';
const FREE_DELIVERY_THRESHOLD = 999;

interface StockCheckRow {
  variantId: string;
  availableQty: number;
  isAvailable: boolean;
}

export default function CartPage() {
  const { items, hasHydrated, updateQty, toggleGiftWrap, removeItem } = useCartStore();
  const user = useCustomerAuthStore((s) => s.user);
  const [stockMap, setStockMap] = useState<Record<string, StockCheckRow>>({});
  const [couponDiscount, setCouponDiscount] = useState(0);

  useEffect(() => {
    const ids = Array.from(new Set(items.map((i) => i.variantId)));
    if (ids.length === 0) {
      setStockMap({});
      return;
    }
    fetch(`${API_BASE}/storefront/availability`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ variantIds: ids }),
    })
      .then((r) => r.json())
      .then((j: { success: boolean; data?: StockCheckRow[] }) => {
        if (j.success && j.data) {
          const map: Record<string, StockCheckRow> = {};
          for (const row of j.data) map[row.variantId] = row;
          setStockMap(map);
        }
      })
      .catch(() => undefined);
  }, [items]);

  const totalUnits = items.reduce((sum, i) => sum + i.quantity, 0);
  const itemsSubtotal = items.reduce((sum, i) => sum + i.unitPrice * i.quantity, 0);
  const giftWrapTotal = items.reduce(
    (sum, i) => sum + (i.giftWrapRequired ? 49 * i.quantity : 0),
    0,
  );
  const subtotal = itemsSubtotal + giftWrapTotal;
  const shippingFee = items.length === 0 || subtotal >= FREE_DELIVERY_THRESHOLD ? 0 : 79;
  const finalEstimate = Math.max(0, Number((subtotal + shippingFee - couponDiscount).toFixed(2)));
  const amountRemainingForFreeDelivery = Math.max(0, FREE_DELIVERY_THRESHOLD - subtotal);
  const freeDeliveryProgressPct = Math.min(
    100,
    Math.round((subtotal / FREE_DELIVERY_THRESHOLD) * 100),
  );

  const requestedByVariant = items.reduce<Record<string, number>>((acc, item) => {
    acc[item.variantId] = (acc[item.variantId] ?? 0) + item.quantity;
    return acc;
  }, {});

  const hasStockIssue = items.some((i) => {
    const info = stockMap[i.variantId];
    return info ? info.availableQty < (requestedByVariant[i.variantId] ?? i.quantity) : false;
  });

  return (
    <main className="mx-auto min-h-[68vh] max-w-6xl px-4 py-8 sm:px-6">
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-gold-500/30 pb-5">
        <div className="flex items-center gap-3">
          <Link href="/">
            <BrandLogo subtitle="Shopping Cart" />
          </Link>
        </div>
        <div className="flex items-center gap-3">
          <Link
            href="/custom-hamper"
            className="hidden rounded-lg border border-gold-400 bg-gold-50 px-3.5 py-2 text-xs font-semibold text-navy-900 hover:bg-gold-100 sm:inline-block"
          >
            + Custom Hamper
          </Link>
          <Link
            href="/shop"
            className="rounded-lg border border-navy-100 bg-white px-3.5 py-2 text-xs font-semibold text-navy-900 hover:border-gold-500 hover:bg-gold-50"
          >
            ← Continue Shopping
          </Link>
        </div>
      </header>

      {!hasHydrated ? (
        <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_390px]">
          <div className="space-y-3">
            {[0, 1].map((idx) => (
              <div
                key={idx}
                className="h-28 animate-pulse rounded-2xl border border-navy-100 bg-white p-5"
              >
                <div className="flex items-center gap-4">
                  <div className="h-16 w-16 rounded-xl bg-slate-100" />
                  <div className="flex-1 space-y-2">
                    <div className="h-4 w-44 rounded bg-slate-100" />
                    <div className="h-3 w-28 rounded bg-slate-100" />
                  </div>
                </div>
              </div>
            ))}
          </div>
          <div className="h-64 animate-pulse rounded-2xl border border-navy-100 bg-white p-5" />
        </div>
      ) : items.length === 0 ? (
        <section className="mx-auto mt-10 max-w-xl rounded-3xl border border-gold-500/30 bg-white p-10 text-center shadow-sm">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-navy-900 text-2xl text-gold-400 shadow-sm ring-2 ring-gold-500/40">
            🎁
          </div>
          <h1 className="mt-4 text-xl font-bold text-navy-900">Your Gift Cart is Empty</h1>
          <p className="mt-2 text-sm leading-relaxed text-slate-600">
            Explore curated celebration gifts, couple watches, personalised keepsakes, or design your own custom hamper for 1-day Nanded delivery.
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <Link
              href="/shop"
              className="rounded-xl bg-navy-900 px-6 py-2.5 text-sm font-bold text-gold-400 ring-1 ring-gold-500/50 hover:bg-navy-800"
            >
              Explore All Gifts →
            </Link>
            <Link
              href="/custom-hamper"
              className="rounded-xl border border-gold-500 bg-gold-50 px-5 py-2.5 text-sm font-semibold text-navy-900 hover:bg-gold-100"
            >
              Build Custom Hamper
            </Link>
          </div>
        </section>
      ) : (
        <div className="mt-6 space-y-6">
          {/* Free Delivery Progress Banner */}
          <div className="rounded-2xl border border-gold-500/35 bg-navy-900 px-5 py-4 text-white shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm">
              <div className="flex items-center gap-2 font-semibold">
                <span className="rounded-full bg-gold-500 px-2.5 py-0.5 text-[11px] font-bold text-navy-950">
                  {totalUnits} {totalUnits === 1 ? 'GIFT ITEM' : 'GIFT ITEMS'}
                </span>
                {amountRemainingForFreeDelivery === 0 ? (
                  <span className="text-gold-400">
                    Free Local Nanded Delivery Unlocked (Orders above ₹{FREE_DELIVERY_THRESHOLD})
                  </span>
                ) : (
                  <span>
                    Add <strong className="text-gold-400">₹{amountRemainingForFreeDelivery}</strong> more to unlock Free Local Delivery (above ₹{FREE_DELIVERY_THRESHOLD})
                  </span>
                )}
              </div>
              <span className="text-[11px] text-slate-300">
                1-Day Express Dispatch Available
              </span>
            </div>
            <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-navy-800">
              <div
                className="h-full rounded-full bg-gold-400 transition-all duration-300"
                style={{ width: `${freeDeliveryProgressPct}%` }}
              />
            </div>
          </div>

          <div className="grid gap-6 lg:grid-cols-[1fr_390px] lg:items-start">
            {/* Left Column: Gift Cart Line Items */}
            <section className="space-y-4">
              {hasStockIssue ? (
                <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-semibold text-rose-700">
                  One or more items in your cart are out of stock or exceed available quantity. Adjust quantity or remove unavailable items to proceed.
                </div>
              ) : null}

              <div className="space-y-3">
                {items.map((item, idx) => {
                  const stockInfo = stockMap[item.variantId];
                  const totalVariantRequested = requestedByVariant[item.variantId] ?? item.quantity;
                  const otherRowsQty = totalVariantRequested - item.quantity;
                  const outOfStock = stockInfo ? stockInfo.availableQty <= 0 : false;
                  const shortStock = stockInfo
                    ? stockInfo.availableQty > 0 && stockInfo.availableQty < totalVariantRequested
                    : false;
                  const maxQty = stockInfo
                    ? Math.max(item.quantity, stockInfo.availableQty - otherRowsQty)
                    : 50;
                  const itemWrapCost = item.giftWrapRequired ? 49 * item.quantity : 0;
                  const lineTotal = item.unitPrice * item.quantity + itemWrapCost;

                  return (
                    <article
                      key={`${item.variantId}-${idx}`}
                      className="rounded-2xl border border-gold-500/25 bg-white p-4 shadow-sm transition hover:border-gold-500/50 sm:p-5"
                    >
                      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                        <div className="flex items-start gap-4">
                          {/* Thumbnail / Monogram Card */}
                          <div className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-gold-500/30 bg-navy-900 text-gold-400 shadow-sm">
                            {item.customPhotoUrl ? (
                              <img
                                src={item.customPhotoUrl}
                                alt={item.productName}
                                className="h-full w-full object-cover"
                              />
                            ) : (
                              <div className="text-center">
                                <div className="text-lg leading-none">🎁</div>
                                <div className="mt-0.5 text-[10px] font-bold tracking-wider text-gold-400">
                                  GIFT
                                </div>
                              </div>
                            )}
                          </div>

                          <div className="space-y-1.5">
                            <div className="flex flex-wrap items-center gap-2">
                              <h2 className="text-base font-bold text-navy-900">
                                {item.productName}
                              </h2>
                              {stockInfo ? (
                                outOfStock ? (
                                  <StatusBadge label="Out of Stock" tone="danger" />
                                ) : shortStock ? (
                                  <StatusBadge label={`Only ${stockInfo.availableQty} left`} tone="danger" />
                                ) : (
                                  <StatusBadge label={`In Stock (${stockInfo.availableQty})`} tone="success" />
                                )
                              ) : null}
                            </div>

                            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600">
                              <span>Variant: <strong className="text-navy-900">{item.variantName}</strong></span>
                              <span>·</span>
                              <span>Unit Price: <strong className="text-navy-900">₹{item.unitPrice}</strong></span>
                            </div>

                            {/* Personalisation & Wrap Tags */}
                            <div className="flex flex-wrap gap-1.5 pt-1">
                              <button
                                type="button"
                                onClick={() => toggleGiftWrap(idx)}
                                className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold transition ${
                                  item.giftWrapRequired
                                    ? 'border-gold-400 bg-gold-50 text-navy-900 hover:bg-gold-100'
                                    : 'border-slate-200 bg-slate-50 text-slate-600 hover:border-gold-400 hover:text-navy-900'
                                }`}
                              >
                                {item.giftWrapRequired ? '✓ Gift Wrap +₹49/pc' : '+ Add Gift Wrap (₹49/pc)'}
                              </button>
                              {item.customNameText ? (
                                <span className="rounded-full border border-navy-100 bg-navy-50 px-2.5 py-0.5 text-[11px] font-medium text-navy-900">
                                  Name: {item.customNameText}
                                </span>
                              ) : null}
                              {item.giftMessage ? (
                                <span className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-[11px] text-slate-700">
                                  Note: &ldquo;{item.giftMessage}&rdquo;
                                </span>
                              ) : null}
                            </div>
                          </div>
                        </div>

                        {/* Stepper + Line Price + Remove */}
                        <div className="flex items-center justify-between gap-4 border-t border-slate-100 pt-3 sm:flex-col sm:items-end sm:border-t-0 sm:pt-0">
                          <div className="text-right">
                            <div className="text-base font-bold text-navy-900">₹{lineTotal}</div>
                            {itemWrapCost > 0 ? (
                              <div className="text-[11px] text-slate-500">
                                incl. ₹{itemWrapCost} wrap
                              </div>
                            ) : null}
                          </div>

                          <div className="flex items-center gap-3">
                            <div className="inline-flex items-center rounded-xl border border-navy-100 bg-slate-50">
                              <button
                                type="button"
                                aria-label={`Decrease quantity for ${item.productName}`}
                                disabled={item.quantity <= 1}
                                onClick={() => updateQty(idx, Math.max(1, item.quantity - 1))}
                                className="px-3 py-1.5 text-sm font-bold text-navy-900 hover:bg-gold-50 disabled:cursor-not-allowed disabled:opacity-40"
                              >
                                −
                              </button>
                              <span className="min-w-[2rem] text-center text-xs font-bold text-navy-900">
                                {item.quantity}
                              </span>
                              <button
                                type="button"
                                aria-label={`Increase quantity for ${item.productName}`}
                                disabled={item.quantity >= maxQty}
                                onClick={() => updateQty(idx, Math.min(maxQty, item.quantity + 1))}
                                className="px-3 py-1.5 text-sm font-bold text-navy-900 hover:bg-gold-50 disabled:cursor-not-allowed disabled:opacity-40"
                              >
                                +
                              </button>
                            </div>

                            <button
                              type="button"
                              onClick={() => removeItem(idx)}
                              className="rounded-lg border border-rose-200 px-2.5 py-1.5 text-xs font-semibold text-rose-600 hover:bg-rose-50"
                            >
                              Remove
                            </button>
                          </div>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            </section>

            {/* Right Column: Sticky Order Summary */}
            <aside className="space-y-4 rounded-2xl border border-gold-500/35 bg-white p-5 shadow-sm lg:sticky lg:top-6">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <h2 className="text-base font-bold text-navy-900">Order Summary</h2>
                <span className="text-xs font-semibold text-slate-500">
                  {totalUnits} {totalUnits === 1 ? 'unit' : 'units'}
                </span>
              </div>

              <CouponApplyBox
                itemsSubtotal={itemsSubtotal}
                giftWrapTotal={giftWrapTotal}
                onDiscountChange={setCouponDiscount}
              />

              <dl className="space-y-2.5 border-b border-slate-100 pb-4 text-sm">
                <div className="flex items-center justify-between text-slate-600">
                  <dt>Gifts Subtotal</dt>
                  <dd className="font-semibold text-navy-900">₹{itemsSubtotal}</dd>
                </div>
                <div className="flex items-center justify-between text-slate-600">
                  <dt>Premium Gift Wrapping</dt>
                  <dd className="font-semibold text-navy-900">
                    {giftWrapTotal > 0 ? `₹${giftWrapTotal}` : '₹0'}
                  </dd>
                </div>
                {couponDiscount > 0 ? (
                  <div className="flex items-center justify-between text-emerald-700">
                    <dt>Coupon Savings</dt>
                    <dd className="font-bold">-₹{couponDiscount}</dd>
                  </div>
                ) : null}
                <div className="flex items-center justify-between text-slate-600">
                  <dt>Delivery Charge</dt>
                  <dd className="font-semibold text-emerald-700">
                    {shippingFee === 0 ? 'FREE' : `₹${shippingFee}`}
                  </dd>
                </div>
              </dl>

              <div className="flex items-baseline justify-between">
                <div>
                  <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                    Estimated Total
                  </div>
                  <div className="text-[11px] text-slate-500">
                    {couponDiscount > 0
                      ? `Includes ₹${couponDiscount} savings`
                      : shippingFee === 0
                        ? 'Inclusive of gift wrap & free delivery'
                        : 'Inclusive of gift wrap & shipping'}
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-2xl font-bold text-navy-900">₹{finalEstimate}</div>
                  {couponDiscount > 0 ? (
                    <div className="text-xs text-slate-400 line-through">
                      ₹{subtotal + shippingFee}
                    </div>
                  ) : null}
                </div>
              </div>

              {!user ? (
                <div className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs font-medium text-amber-900">
                  Sign in or register on the next step so we can attach WhatsApp &amp; SMS order tracking to your account.
                </div>
              ) : null}

              {hasStockIssue ? (
                <div className="w-full cursor-not-allowed rounded-xl bg-slate-200 py-3 text-center text-sm font-bold text-slate-500">
                  Fix Stock Issues to Checkout
                </div>
              ) : (
                <Link
                  href={user ? '/checkout' : '/login?next=%2Fcheckout'}
                  className="block w-full rounded-xl bg-navy-900 py-3.5 text-center text-sm font-bold text-gold-400 ring-1 ring-gold-500/50 transition hover:bg-navy-800"
                >
                  {user ? 'Proceed to Checkout →' : 'Sign In / Register to Checkout →'}
                </Link>
              )}
            </aside>
          </div>
        </div>
      )}
    </main>
  );
}
