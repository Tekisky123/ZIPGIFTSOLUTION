'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { INDIAN_STATES } from '@gso/shared';
import { BrandLogo } from '@gso/ui';
import { onlineCheckoutSchema } from '@gso/validations';
import { CouponApplyBox } from '../../components/CouponApplyBox';
import {
  WebAddressLocationPicker,
  WebAddressTypeChips,
} from '../../components/WebAddressLocationPicker';
import {
  WebOrderBillCard,
  type WebBillOrderSummary,
} from '../../components/WebOrderBillCard';
import { customerApiFetch } from '../../lib/api';
import { useCartStore } from '../../stores/cart-store';
import { useCustomerAuthStore } from '../../stores/customer-auth-store';

const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000/api/v1';

type CheckoutField =
  | 'recipientName'
  | 'phone'
  | 'guestEmail'
  | 'line1'
  | 'city'
  | 'pincode'
  | 'scheduledDeliveryDate';

function mapCheckoutZodErrors(
  issues: ReadonlyArray<{ path: PropertyKey[]; message: string }>,
): Partial<Record<CheckoutField, string>> {
  const next: Partial<Record<CheckoutField, string>> = {};
  for (const issue of issues) {
    const [first, second] = issue.path;
    let field: CheckoutField | null = null;
    if (first === 'guestPhone' || (first === 'shippingAddress' && second === 'phone')) {
      field = 'phone';
    } else if (first === 'guestEmail') {
      field = 'guestEmail';
    } else if (first === 'scheduledDeliveryDate') {
      field = 'scheduledDeliveryDate';
    } else if (
      first === 'shippingAddress' &&
      (second === 'recipientName' || second === 'line1' || second === 'city' || second === 'pincode')
    ) {
      field = second;
    }
    if (field && !next[field]) {
      next[field] = issue.message;
    }
  }
  return next;
}

interface VariantStockInfo {
  variantId: string;
  availableQty: number;
  isAvailable: boolean;
}

interface SavedAddress {
  id: string;
  label: string;
  recipientName: string;
  phone: string;
  line1: string;
  line2?: string | null;
  city: string;
  state: string;
  stateCode: string;
  pincode: string;
  isDefault: boolean;
}

interface ConfirmedOrderSummary {
  orderNumber: string;
  status: string;
  grandTotal: string | number;
  trackingUrl: string;
  phone: string;
  paymentMode: 'ONLINE' | 'COD';
  upiUri?: string;
  notifications: Array<{ channel: string; status: string; messageText?: string | null }>;
  billOrder: WebBillOrderSummary;
}

export default function CheckoutPage() {
  const {
    items,
    orderNotes,
    preferredScheduledDate,
    appliedCouponCode,
    setOrderNotes,
    removeItem,
    clearCart,
  } = useCartStore();
  const { accessToken, user } = useCustomerAuthStore();
  const [couponDiscount, setCouponDiscount] = useState(0);
  const [validCouponCode, setValidCouponCode] = useState<string | null>(null);

  const [addressLabel, setAddressLabel] = useState('Home');
  const [recipientName, setRecipientName] = useState(user?.fullName ?? '');
  const [phone, setPhone] = useState(user?.phone ?? '');
  const [guestEmail, setGuestEmail] = useState(user?.email ?? '');
  const [line1, setLine1] = useState('');
  const [line2, setLine2] = useState('');
  const [pinnedCoords, setPinnedCoords] = useState<{ lat: number; lon: number } | null>(null);
  const [city, setCity] = useState('Nanded');
  const [stateCode, setStateCode] = useState('27');
  const [pincode, setPincode] = useState('431601');
  const [savedAddresses, setSavedAddresses] = useState<SavedAddress[]>([]);
  const [selectedAddressId, setSelectedAddressId] = useState<string>('new');
  const [paymentMode, setPaymentMode] = useState<'ONLINE' | 'COD'>('ONLINE');
  const [scheduledDeliveryDate, setScheduledDeliveryDate] = useState(preferredScheduledDate ?? '');
  const [notes, setNotes] = useState('');
  const [confirmedOrder, setConfirmedOrder] = useState<ConfirmedOrderSummary | null>(null);
  const [stockMap, setStockMap] = useState<Record<string, VariantStockInfo>>({});
  const [fieldErrors, setFieldErrors] = useState<Partial<Record<CheckoutField, string>>>({});
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const variantIds = Array.from(new Set(items.map((i) => i.variantId)));
    if (variantIds.length === 0) {
      setStockMap({});
      return;
    }
    fetch(`${API_BASE}/storefront/availability`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ variantIds }),
    })
      .then((r) => r.json())
      .then((j: { success: boolean; data?: VariantStockInfo[] }) => {
        if (j.success && j.data) {
          setStockMap(Object.fromEntries(j.data.map((row) => [row.variantId, row])));
        }
      })
      .catch(() => undefined);
  }, [items]);

  const hasStockConflict = items.some((i) => {
    const stock = stockMap[i.variantId];
    return stock ? stock.availableQty < i.quantity : false;
  });

  const applySavedAddress = useCallback((addr: Partial<SavedAddress>) => {
    if (addr.label) setAddressLabel(addr.label);
    if (addr.recipientName) setRecipientName(addr.recipientName);
    if (addr.phone) setPhone(addr.phone.replace(/^\+91/, ''));
    if (addr.line1) setLine1(addr.line1);
    setLine2(addr.line2 ?? '');
    if (addr.city) setCity(addr.city);
    if (addr.stateCode) setStateCode(addr.stateCode);
    if (addr.pincode) setPincode(addr.pincode);
  }, []);

  useEffect(() => {
    if (user) {
      setRecipientName((prev) => prev || user.fullName || '');
      setPhone((prev) => prev || user.phone || '');
      setGuestEmail((prev) => prev || user.email || '');
    } else {
      setSavedAddresses([]);
      setSelectedAddressId('new');
    }
  }, [user]);

  useEffect(() => {
    let active = true;
    if (!user || !accessToken) return;
    customerApiFetch<SavedAddress[]>('/storefront/addresses')
      .then((res) => {
        if (!active || !res.success || !Array.isArray(res.data) || res.data.length === 0) return;
        setSavedAddresses(res.data);
        const preferred = res.data.find((a) => a.isDefault) ?? res.data[0]!;
        setSelectedAddressId(preferred.id);
        applySavedAddress(preferred);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [user, accessToken, applySavedAddress]);

  useEffect(() => {
    if (preferredScheduledDate && !scheduledDeliveryDate) {
      setScheduledDeliveryDate(preferredScheduledDate);
    }
  }, [preferredScheduledDate]);

  function buildCheckoutPayload(idempotencyKey: string) {
    const stateObj = INDIAN_STATES.find((s) => s.code === stateCode);
    const normalizedPhone = phone.replace(/\s+/g, '').trim();
    const combinedNotes = [
      notes.trim(),
      orderNotes.trim(),
      pinnedCoords
        ? `Map Pin: https://maps.google.com/?q=${pinnedCoords.lat.toFixed(5)},${pinnedCoords.lon.toFixed(5)}`
        : '',
    ]
      .filter(Boolean)
      .join(' | ');
    return {
      idempotencyKey,
      guestEmail: guestEmail.trim() || undefined,
      guestPhone: normalizedPhone,
      paymentMode,
      couponCode: validCouponCode || undefined,
      scheduledDeliveryDate: scheduledDeliveryDate || undefined,
      notes: combinedNotes.slice(0, 300) || undefined,
      shippingAddress: {
        label: addressLabel || 'Home',
        recipientName: recipientName.trim(),
        phone: normalizedPhone,
        line1: line1.trim(),
        line2: line2.trim() || undefined,
        city: city.trim(),
        state: stateObj?.name ?? 'Maharashtra',
        stateCode,
        pincode: pincode.trim(),
      },
      items: items.map((i) => ({
        variantId: i.variantId,
        quantity: i.quantity,
        giftMessage: i.giftMessage,
        customNameText: i.customNameText,
        customPhotoUrl: i.customPhotoUrl,
        giftWrapRequired: i.giftWrapRequired,
      })),
    };
  }

  function validateSingleField(field: CheckoutField) {
    const parsed = onlineCheckoutSchema.safeParse(buildCheckoutPayload('00000000-0000-4000-8000-000000000000'));
    if (parsed.success) {
      setFieldErrors((prev) => ({ ...prev, [field]: undefined }));
      return;
    }
    const mapped = mapCheckoutZodErrors(parsed.error.issues);
    setFieldErrors((prev) => ({ ...prev, [field]: mapped[field] }));
  }

  function clearFieldError(field: CheckoutField) {
    if (fieldErrors[field]) {
      setFieldErrors((prev) => ({ ...prev, [field]: undefined }));
    }
    if (error) {
      setError(null);
    }
  }

  async function handleCheckout(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (!user || !accessToken) {
      setError('Please sign in or register an account before placing your order.');
      return;
    }

    if (hasStockConflict) {
      setError('Please remove out-of-stock items or reduce quantities before placing your order.');
      return;
    }

    const payload = buildCheckoutPayload(crypto.randomUUID());
    const parsed = onlineCheckoutSchema.safeParse(payload);
    if (!parsed.success) {
      const mapped = mapCheckoutZodErrors(parsed.error.issues);
      setFieldErrors(mapped);
      const firstIssue = Object.values(mapped)[0] ?? parsed.error.issues[0]?.message;
      setError(
        firstIssue
          ? `Please fix the highlighted fields: ${firstIssue}`
          : 'Please enter valid delivery details before placing your order.',
      );
      return;
    }

    setFieldErrors({});
    setSubmitting(true);
    try {
      const json = await customerApiFetch<
        WebBillOrderSummary & {
          id?: string;
          orderNumber: string;
          status: string;
          grandTotal: string | number;
          trackingUrl?: string;
          notifications?: Array<{ channel: string; status: string; messageText?: string | null }>;
        }
      >('/storefront/checkout', {
        method: 'POST',
        body: JSON.stringify(parsed.data),
      });
      if (!json.success || !json.data) {
        const serverFields = json.error?.details?.fieldErrors;
        if (serverFields) {
          const nextFieldErrors: Partial<Record<CheckoutField, string>> = {};
          if (serverFields.guestPhone?.[0] || serverFields.shippingAddress?.[0]) {
            nextFieldErrors.phone =
              serverFields.guestPhone?.[0] ?? serverFields.shippingAddress?.[0];
          }
          if (serverFields.guestEmail?.[0]) {
            nextFieldErrors.guestEmail = serverFields.guestEmail[0];
          }
          setFieldErrors(nextFieldErrors);
          const detailMsg =
            Object.values(serverFields).flat()[0] ?? json.error?.details?.formErrors?.[0];
          setError(detailMsg ?? json.error?.message ?? 'Checkout failed');
        } else {
          setError(json.error?.message ?? 'Checkout failed');
        }
        return;
      }

      let upiUri: string | undefined;
      if (paymentMode === 'ONLINE' && json.data.id) {
        const payRes = await customerApiFetch<{ upiUri?: string }>('/payments/initiate', {
          method: 'POST',
          body: JSON.stringify({ orderId: json.data.id, gateway: 'UPI_DIRECT' }),
        });
        if (payRes.success && payRes.data?.upiUri) {
          upiUri = payRes.data.upiUri;
        }
      }

      clearCart();
      setConfirmedOrder({
        orderNumber: json.data.orderNumber,
        status: json.data.status,
        grandTotal: json.data.grandTotal,
        trackingUrl:
          json.data.trackingUrl ??
          `${window.location.origin}/track?order=${encodeURIComponent(json.data.orderNumber)}`,
        phone: parsed.data.guestPhone ?? parsed.data.shippingAddress.phone,
        paymentMode,
        upiUri,
        notifications: json.data.notifications ?? [],
        billOrder: {
          ...json.data,
          orderNumber: json.data.orderNumber,
          status: json.data.status,
          paymentMode,
          grandTotal: json.data.grandTotal,
          guestPhone: parsed.data.guestPhone ?? parsed.data.shippingAddress.phone,
          shippingAddress: json.data.shippingAddress ?? parsed.data.shippingAddress,
        },
      });
    } catch {
      setError('Unable to reach checkout service. Please try again.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="mx-auto max-w-4xl px-4 py-8">
      <header className="flex items-center justify-between border-b border-slate-200 pb-5">
        <BrandLogo subtitle={user ? 'Customer Checkout' : 'Sign In Required'} />
        <Link href="/cart" className="text-sm font-medium text-navy-900 hover:text-gold-600 hover:underline">
          ← Back to Cart
        </Link>
      </header>

      {confirmedOrder ? (
        <div className="mt-8 rounded-2xl bg-white p-8 shadow-sm ring-1 ring-emerald-200">
          <div className="text-center">
            <span className="inline-block rounded-full bg-emerald-100 px-3 py-1 text-xs font-bold uppercase tracking-wider text-emerald-800">
              {confirmedOrder.status}
            </span>
            <h1 className="mt-3 text-2xl font-bold text-navy-900">Order Placed Successfully!</h1>
            <p className="mt-2 text-sm text-slate-600">
              Order Number:{' '}
              <strong className="font-mono text-navy-900">{confirmedOrder.orderNumber}</strong> · Total:{' '}
              <strong>₹{confirmedOrder.grandTotal}</strong>
            </p>
          </div>

          <div className="mt-6 rounded-xl border border-gold-400/50 bg-gold-50/60 p-4 text-left">
            <div className="text-xs font-bold uppercase tracking-wide text-navy-900">
              WhatsApp &amp; SMS Confirmation Dispatched ({confirmedOrder.phone})
            </div>
            {confirmedOrder.notifications.length > 0 ? (
              <ul className="mt-2 space-y-2 text-xs text-slate-700">
                {confirmedOrder.notifications.map((n, idx) => (
                  <li key={idx} className="rounded-lg bg-white p-2.5 ring-1 ring-slate-200">
                    <div className="flex items-center justify-between font-semibold">
                      <span className="text-navy-900">{n.channel} Alert</span>
                      <span className="rounded bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
                        {n.status}
                      </span>
                    </div>
                    {n.messageText ? (
                      <p className="mt-1 text-slate-600">{n.messageText}</p>
                    ) : null}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-1 text-xs text-slate-600">
                Confirmation &amp; live status notifications are linked to {confirmedOrder.phone}.
              </p>
            )}
          </div>

          <div className="mt-6 flex flex-wrap justify-center gap-3">
            {confirmedOrder.upiUri ? (
              <a
                href={confirmedOrder.upiUri}
                className="rounded-xl bg-gold-500 px-5 py-2.5 text-sm font-extrabold text-navy-950 hover:bg-gold-400"
              >
                Pay ₹{confirmedOrder.grandTotal} via UPI App →
              </a>
            ) : null}
            <Link
              href={`/track?order=${encodeURIComponent(confirmedOrder.orderNumber)}`}
              className="rounded-xl bg-navy-900 px-5 py-2.5 text-sm font-bold text-gold-400 ring-1 ring-gold-500/50 hover:bg-navy-800"
            >
              Track Order Live
            </Link>
            <a
              href={`https://wa.me/${confirmedOrder.phone.replace(/[^\d]/g, '')}?text=${encodeURIComponent(
                `Order ${confirmedOrder.orderNumber} confirmed on GiftSolutionOnline! Track live: ${confirmedOrder.trackingUrl}`,
              )}`}
              target="_blank"
              rel="noreferrer"
              className="rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700"
            >
              Open in WhatsApp
            </a>
            <Link
              href="/account"
              className="rounded-xl border border-slate-300 bg-white px-5 py-2.5 text-sm font-semibold text-navy-900 hover:bg-slate-50"
            >
              My Account &amp; Orders
            </Link>
          </div>
          <div className="mt-6">
            <WebOrderBillCard
              order={confirmedOrder.billOrder}
              lookupPhone={confirmedOrder.phone}
            />
          </div>
          <div className="mt-5 flex flex-wrap justify-center gap-4 border-t border-slate-100 pt-4 text-xs text-slate-600">
            <Link href="/shipping-delivery" className="hover:text-navy-900 hover:underline">
              Shipping &amp; Delivery
            </Link>
            <Link href="/cancellation-policy" className="hover:text-navy-900 hover:underline">
              Cancellation Policy
            </Link>
            <Link href="/return-policy" className="hover:text-navy-900 hover:underline">
              Returns &amp; Refunds
            </Link>
            <Link href="/grievance-redressal" className="font-semibold text-navy-900 hover:underline">
              Need help? Submit Grievance
            </Link>
          </div>
        </div>
      ) : !user || !accessToken ? (
        <div className="mt-8 rounded-2xl bg-white p-8 text-center shadow-sm ring-1 ring-slate-200">
          <div className="mx-auto max-w-lg">
            <span className="inline-block rounded-full bg-gold-100 px-3 py-1 text-xs font-bold uppercase tracking-wider text-navy-900">
              Account Required
            </span>
            <h1 className="mt-3 text-2xl font-bold text-navy-900">
              Sign In or Register Before Placing Your Order
            </h1>
            <p className="mt-2 text-sm text-slate-600">
              Your cart ({items.length} {items.length === 1 ? 'item' : 'items'}) is safely saved. Please sign in or create an account so we can attach your order to your account and send instant WhatsApp &amp; SMS tracking updates.
            </p>
            <div className="mt-6 flex flex-wrap justify-center gap-3">
              <Link
                href="/login?next=%2Fcheckout"
                className="rounded-xl bg-navy-900 px-6 py-3 text-sm font-bold text-gold-400 ring-1 ring-gold-500/50 hover:bg-navy-800"
              >
                Sign In &amp; Continue Checkout
              </Link>
              <Link
                href="/register?next=%2Fcheckout"
                className="rounded-xl border border-navy-900 bg-white px-6 py-3 text-sm font-bold text-navy-900 hover:bg-gold-50"
              >
                Create New Account
              </Link>
            </div>
          </div>
        </div>
      ) : (
        <form onSubmit={handleCheckout} noValidate className="mt-6 grid gap-6 md:grid-cols-2">
          <div className="space-y-3 rounded-2xl bg-white p-6 ring-1 ring-slate-200">
            <h2 className="text-base font-bold text-slate-900">Delivery Details</h2>
            {savedAddresses.length > 0 ? (
              <div className="flex flex-wrap gap-2">
                {savedAddresses.map((addr) => {
                  const active = selectedAddressId === addr.id;
                  return (
                    <button
                      key={addr.id}
                      type="button"
                      onClick={() => {
                        setSelectedAddressId(addr.id);
                        applySavedAddress(addr);
                      }}
                      className={`rounded-xl border px-3 py-2 text-left text-xs transition ${
                        active
                          ? 'border-gold-500 bg-gold-50 ring-1 ring-gold-500'
                          : 'border-slate-200 bg-slate-50 hover:bg-slate-100'
                      }`}
                    >
                      <div className="font-bold text-navy-900">
                        {addr.label} {addr.isDefault ? '· Default' : ''}
                      </div>
                      <div className="max-w-[180px] truncate text-[11px] text-slate-600">
                        {addr.line1}
                        {addr.line2 ? `, ${addr.line2}` : ''}, {addr.city}
                      </div>
                    </button>
                  );
                })}
                <button
                  type="button"
                  onClick={() => {
                    setSelectedAddressId('new');
                    setLine1('');
                    setLine2('');
                    setPinnedCoords(null);
                  }}
                  className={`rounded-xl border px-3 py-2 text-left text-xs transition ${
                    selectedAddressId === 'new'
                      ? 'border-gold-500 bg-gold-50 ring-1 ring-gold-500'
                      : 'border-slate-200 bg-slate-50 hover:bg-slate-100'
                  }`}
                >
                  <div className="font-bold text-navy-900">+ New Address</div>
                  <div className="text-[11px] text-slate-600">Different location</div>
                </button>
              </div>
            ) : null}
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Save Address As
              </label>
              <WebAddressTypeChips value={addressLabel} onChange={setAddressLabel} />
            </div>
            {error ? (
              <div className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs font-medium text-rose-700">
                {error}
              </div>
            ) : null}
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Recipient Full Name *
              </label>
              <input
                type="text"
                required
                placeholder="e.g. Priya Sharma"
                value={recipientName}
                onChange={(e) => {
                  setRecipientName(e.target.value);
                  clearFieldError('recipientName');
                }}
                onBlur={() => validateSingleField('recipientName')}
                aria-invalid={Boolean(fieldErrors.recipientName)}
                className={`w-full rounded-lg border px-3 py-2 text-sm ${
                  fieldErrors.recipientName ? 'border-rose-400 bg-rose-50/40' : 'border-slate-300'
                }`}
              />
              {fieldErrors.recipientName ? (
                <p className="mt-1 text-xs font-medium text-rose-600">{fieldErrors.recipientName}</p>
              ) : null}
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                10-digit Indian Mobile Number *
              </label>
              <input
                type="tel"
                inputMode="tel"
                maxLength={13}
                required
                placeholder="e.g. 9876543210 or +919876543210"
                value={phone}
                onChange={(e) => {
                  setPhone(e.target.value);
                  clearFieldError('phone');
                }}
                onBlur={() => validateSingleField('phone')}
                aria-invalid={Boolean(fieldErrors.phone)}
                className={`w-full rounded-lg border px-3 py-2 text-sm ${
                  fieldErrors.phone ? 'border-rose-400 bg-rose-50/40' : 'border-slate-300'
                }`}
              />
              {fieldErrors.phone ? (
                <p className="mt-1 text-xs font-medium text-rose-600">{fieldErrors.phone}</p>
              ) : (
                <p className="mt-1 text-[11px] text-slate-500">
                  Enter 10 digits starting with 6-9 (optional +91 prefix).
                </p>
              )}
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Email (optional)
              </label>
              <input
                type="email"
                placeholder="Email for invoice & tracking"
                value={guestEmail}
                onChange={(e) => {
                  setGuestEmail(e.target.value);
                  clearFieldError('guestEmail');
                }}
                onBlur={() => validateSingleField('guestEmail')}
                aria-invalid={Boolean(fieldErrors.guestEmail)}
                className={`w-full rounded-lg border px-3 py-2 text-sm ${
                  fieldErrors.guestEmail ? 'border-rose-400 bg-rose-50/40' : 'border-slate-300'
                }`}
              />
              {fieldErrors.guestEmail ? (
                <p className="mt-1 text-xs font-medium text-rose-600">{fieldErrors.guestEmail}</p>
              ) : null}
            </div>
            <WebAddressLocationPicker
              currentLine1={line1}
              currentLine2={line2}
              currentCity={city}
              currentPincode={pincode}
              onApplyAddress={(resolved) => {
                if (resolved.line1) {
                  setLine1(resolved.line1);
                  clearFieldError('line1');
                }
                if (resolved.line2) setLine2(resolved.line2);
                if (resolved.city) {
                  setCity(resolved.city);
                  clearFieldError('city');
                }
                if (resolved.pincode) {
                  setPincode(resolved.pincode);
                  clearFieldError('pincode');
                }
                if (resolved.stateCode) setStateCode(resolved.stateCode);
                if (resolved.lat !== undefined && resolved.lon !== undefined) {
                  setPinnedCoords({ lat: resolved.lat, lon: resolved.lon });
                }
                setSelectedAddressId('new');
              }}
            />
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                House / Flat / Shop / Building No. *
              </label>
              <input
                type="text"
                required
                placeholder="e.g. Flat 204, Sai Residency"
                value={line1}
                onChange={(e) => {
                  setLine1(e.target.value);
                  clearFieldError('line1');
                }}
                onBlur={() => validateSingleField('line1')}
                aria-invalid={Boolean(fieldErrors.line1)}
                className={`w-full rounded-lg border px-3 py-2 text-sm ${
                  fieldErrors.line1 ? 'border-rose-400 bg-rose-50/40' : 'border-slate-300'
                }`}
              />
              {fieldErrors.line1 ? (
                <p className="mt-1 text-xs font-medium text-rose-600">{fieldErrors.line1}</p>
              ) : null}
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Street, Colony &amp; Nearby Landmark (Optional)
              </label>
              <input
                type="text"
                placeholder="e.g. Near Hanuman Mandir, Vazirabad"
                value={line2}
                onChange={(e) => setLine2(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">City *</label>
                <input
                  type="text"
                  required
                  placeholder="City"
                  value={city}
                  onChange={(e) => {
                    setCity(e.target.value);
                    clearFieldError('city');
                  }}
                  onBlur={() => validateSingleField('city')}
                  aria-invalid={Boolean(fieldErrors.city)}
                  className={`w-full rounded-lg border px-3 py-2 text-sm ${
                    fieldErrors.city ? 'border-rose-400 bg-rose-50/40' : 'border-slate-300'
                  }`}
                />
                {fieldErrors.city ? (
                  <p className="mt-1 text-xs font-medium text-rose-600">{fieldErrors.city}</p>
                ) : null}
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  6-digit Pincode *
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  required
                  placeholder="e.g. 431601"
                  value={pincode}
                  onChange={(e) => {
                    setPincode(e.target.value.replace(/\D/g, '').slice(0, 6));
                    clearFieldError('pincode');
                  }}
                  onBlur={() => validateSingleField('pincode')}
                  aria-invalid={Boolean(fieldErrors.pincode)}
                  className={`w-full rounded-lg border px-3 py-2 text-sm ${
                    fieldErrors.pincode ? 'border-rose-400 bg-rose-50/40' : 'border-slate-300'
                  }`}
                />
                {fieldErrors.pincode ? (
                  <p className="mt-1 text-xs font-medium text-rose-600">{fieldErrors.pincode}</p>
                ) : null}
              </div>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">State *</label>
              <select
                value={stateCode}
                onChange={(e) => setStateCode(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              >
                {INDIAN_STATES.map((s) => (
                  <option key={s.code} value={s.code}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600">
                Scheduled Delivery Date (Optional)
              </label>
              <input
                type="date"
                value={scheduledDeliveryDate}
                onChange={(e) => setScheduledDeliveryDate(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600">
                Delivery Instructions (Optional)
              </label>
              {orderNotes.trim() ? (
                <div className="mt-1.5 flex items-start justify-between gap-2 rounded-lg border border-gold-400/60 bg-gold-50 px-3 py-2 text-[11px] text-navy-900">
                  <span>
                    <strong>Attached Studio Note:</strong> {orderNotes.trim()}
                  </span>
                  <button
                    type="button"
                    onClick={() => setOrderNotes('')}
                    aria-label="Remove attached studio note"
                    className="shrink-0 font-bold text-slate-500 hover:text-rose-600"
                  >
                    ✕
                  </button>
                </div>
              ) : null}
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {[
                  'Call before arriving',
                  'Surprise gift (call me first)',
                  'Leave at security / gate',
                  'Evening delivery (5–8 PM)',
                ].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() =>
                      setNotes((prev) =>
                        prev.includes(preset)
                          ? prev
                          : prev.trim()
                            ? `${prev.trim()}, ${preset}`
                            : preset,
                      )
                    }
                    className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold transition ${
                      notes.includes(preset)
                        ? 'border-gold-500 bg-navy-900 text-gold-400'
                        : 'border-slate-200 bg-slate-50 text-navy-900 hover:bg-gold-50'
                    }`}
                  >
                    + {preset}
                  </button>
                ))}
              </div>
              <textarea
                rows={2}
                maxLength={300}
                placeholder="e.g. Gate code, floor, resin engraving, or event setup time..."
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div className="space-y-4 rounded-2xl bg-white p-6 ring-1 ring-slate-200">
            <h2 className="text-base font-bold text-slate-900">Order Items &amp; Live Stock</h2>
            <div className="divide-y divide-slate-100 text-xs">
              {items.map((item, idx) => {
                const stock = stockMap[item.variantId];
                const isShort = stock ? stock.availableQty < item.quantity : false;
                return (
                  <div key={`${item.variantId}-${idx}`} className="flex items-center justify-between gap-2 py-2">
                    <div>
                      <div className="font-semibold text-navy-900">
                        {item.productName} ({item.variantName}) × {item.quantity}
                      </div>
                      {stock ? (
                        <span
                          className={`inline-block rounded px-1.5 py-0.5 text-[10px] font-bold ${
                            isShort || stock.availableQty <= 0
                              ? 'bg-rose-100 text-rose-700'
                              : 'bg-emerald-100 text-emerald-800'
                          }`}
                        >
                          {stock.availableQty <= 0
                            ? 'Out of Stock (0 left)'
                            : isShort
                              ? `Only ${stock.availableQty} left`
                              : `In Stock (${stock.availableQty} left)`}
                        </span>
                      ) : null}
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-slate-700">
                        ₹{item.unitPrice * item.quantity}
                      </span>
                      {isShort ? (
                        <button
                          type="button"
                          onClick={() => removeItem(idx)}
                          className="rounded bg-rose-600 px-2 py-1 text-[11px] font-semibold text-white hover:bg-rose-700"
                        >
                          Remove
                        </button>
                      ) : null}
                    </div>
                  </div>
                );
              })}
            </div>
            {hasStockConflict ? (
              <div className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs font-medium text-rose-700">
                One or more items in your cart do not have enough stock. Click <strong>Remove</strong> above to proceed.
              </div>
            ) : null}

            {(() => {
              const itemsSub = items.reduce((sum, i) => sum + i.unitPrice * i.quantity, 0);
              const wrapSub = items.reduce(
                (sum, i) => sum + (i.giftWrapRequired ? 49 * i.quantity : 0),
                0,
              );
              const linesSub = itemsSub + wrapSub;
              const shipFee = items.length === 0 || linesSub >= 999 ? 0 : 79;
              const payable = Math.max(0, Number((linesSub + shipFee - couponDiscount).toFixed(2)));
              return (
                <>
                  <CouponApplyBox
                    itemsSubtotal={itemsSub}
                    giftWrapTotal={wrapSub}
                    onDiscountChange={setCouponDiscount}
                    onValidCouponChange={setValidCouponCode}
                  />
                  {couponDiscount > 0 && validCouponCode ? (
                    <div className="flex items-center justify-between rounded-lg bg-emerald-50 px-3 py-2 text-xs font-bold text-emerald-800">
                      <span>Offer {validCouponCode} Auto-Applied</span>
                      <span>-₹{couponDiscount}</span>
                    </div>
                  ) : null}
                  {items.length > 0 ? (
                    <div className="space-y-1 rounded-xl border border-slate-100 bg-slate-50 px-3 py-2.5 text-xs">
                      <div className="flex justify-between text-slate-600">
                        <span>Delivery ({linesSub >= 999 ? 'Free above ₹999' : 'Standard'})</span>
                        <span className="font-semibold text-navy-900">
                          {shipFee === 0 ? 'FREE' : `₹${shipFee}`}
                        </span>
                      </div>
                      <div className="flex justify-between text-sm font-extrabold text-navy-900">
                        <span>Total Payable</span>
                        <span>₹{payable}</span>
                      </div>
                    </div>
                  ) : null}
                </>
              );
            })()}

            <h2 className="border-t border-slate-100 pt-3 text-base font-bold text-slate-900">
              Payment Method
            </h2>
            <div className="space-y-2">
              <label className="flex items-center gap-2 rounded-lg border border-slate-200 p-3 text-sm">
                <input
                  type="radio"
                  checked={paymentMode === 'ONLINE'}
                  onChange={() => setPaymentMode('ONLINE')}
                />
                Online Payment (Razorpay / Cashfree / UPI)
              </label>
              <label className="flex items-center gap-2 rounded-lg border border-slate-200 p-3 text-sm">
                <input
                  type="radio"
                  checked={paymentMode === 'COD'}
                  onChange={() => setPaymentMode('COD')}
                />
                Cash on Delivery (COD)
              </label>
            </div>
            <p className="text-[11px] leading-relaxed text-slate-500">
              By placing this order, you confirm that you have reviewed our{' '}
              <Link href="/terms" className="font-semibold text-navy-900 underline">
                Terms &amp; Conditions
              </Link>
              ,{' '}
              <Link href="/shipping-delivery" className="font-semibold text-navy-900 underline">
                Shipping &amp; Delivery
              </Link>
              ,{' '}
              <Link href="/cancellation-policy" className="font-semibold text-navy-900 underline">
                Cancellation
              </Link>
              ,{' '}
              <Link href="/return-policy" className="font-semibold text-navy-900 underline">
                Returns &amp; Refunds
              </Link>
              , and{' '}
              <Link href="/privacy-policy" className="font-semibold text-navy-900 underline">
                Privacy Policy
              </Link>
              .
            </p>
            <button
              type="submit"
              disabled={items.length === 0 || submitting || hasStockConflict}
              className="w-full rounded-xl bg-navy-900 py-3 text-sm font-bold text-gold-400 ring-1 ring-gold-500/50 hover:bg-navy-800 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {submitting ? 'Placing Order...' : `Place Gift Order (${items.length} items)`}
            </button>
          </div>
        </form>
      )}
    </main>
  );
}
