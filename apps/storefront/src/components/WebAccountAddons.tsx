'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { INDIAN_STATES } from '@gso/shared';
import { customerApiFetch } from '../lib/api';
import { useCustomerAuthStore } from '../stores/customer-auth-store';
import {
  WebAddressLocationPicker,
  WebAddressTypeChips,
} from './WebAddressLocationPicker';

interface ProfileSummary {
  id: string;
  fullName: string;
  email: string | null;
  phone: string;
  loyaltyPoints: number;
  memberSince: string;
  counts: {
    orders: number;
    addresses: number;
    reviews: number;
    reminders: number;
    wishlistItems: number;
  };
}

interface AddressRow {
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

interface ReviewRow {
  id: string;
  productId: string;
  productName: string;
  productSlug: string;
  productImage: string | null;
  rating: number;
  title?: string | null;
  comment: string;
  isVerifiedPurchase: boolean;
  updatedAt: string;
}

interface PendingReviewProduct {
  id: string;
  name: string;
  slug: string;
  imageUrl: string | null;
}

export function WebAccountAddons() {
  const { user, accessToken, setSession } = useCustomerAuthStore();

  const [profile, setProfile] = useState<ProfileSummary | null>(null);
  const [addresses, setAddresses] = useState<AddressRow[]>([]);
  const [reviews, setReviews] = useState<ReviewRow[]>([]);
  const [pendingProducts, setPendingProducts] = useState<PendingReviewProduct[]>([]);

  // Add Address Form
  const [showAddAddr, setShowAddAddr] = useState(false);
  const [addrLabel, setAddrLabel] = useState('Home');
  const [addrName, setAddrName] = useState(user?.fullName ?? '');
  const [addrPhone, setAddrPhone] = useState(user?.phone?.replace(/^\+91/, '') ?? '');
  const [addrLine1, setAddrLine1] = useState('');
  const [addrLine2, setAddrLine2] = useState('');
  const [addrCity, setAddrCity] = useState('Nanded');
  const [addrStateCode, setAddrStateCode] = useState('27');
  const [addrPin, setAddrPin] = useState('431601');
  const [addrSaving, setAddrSaving] = useState(false);
  const [addrError, setAddrError] = useState<string | null>(null);

  // Review Form
  const [draftProduct, setDraftProduct] = useState<PendingReviewProduct | null>(null);
  const [revRating, setRevRating] = useState(5);
  const [revTitle, setRevTitle] = useState('');
  const [revComment, setRevComment] = useState('');
  const [revSaving, setRevSaving] = useState(false);
  const [revError, setRevError] = useState<string | null>(null);

  // Profile & Password Form
  const [editName, setEditName] = useState(user?.fullName ?? '');
  const [nameSaving, setNameSaving] = useState(false);
  const [nameMsg, setNameMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [pwSaving, setPwSaving] = useState(false);
  const [pwMsg, setPwMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const loadAll = useCallback(async () => {
    if (!accessToken) return;
    const [profRes, addrRes, revRes] = await Promise.all([
      customerApiFetch<ProfileSummary>('/storefront/profile'),
      customerApiFetch<AddressRow[]>('/storefront/addresses'),
      customerApiFetch<{ reviews: ReviewRow[]; pendingProducts: PendingReviewProduct[] }>(
        '/storefront/reviews',
      ),
    ]);
    if (profRes.success && profRes.data) {
      setProfile(profRes.data);
      setEditName(profRes.data.fullName);
    }
    if (addrRes.success && Array.isArray(addrRes.data)) {
      setAddresses(addrRes.data);
    }
    if (revRes.success && revRes.data) {
      setReviews(revRes.data.reviews);
      setPendingProducts(revRes.data.pendingProducts);
    }
  }, [accessToken]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  useEffect(() => {
    if (user) {
      setAddrName((p) => p || user.fullName);
      setAddrPhone((p) => p || user.phone?.replace(/^\+91/, '') || '');
    }
  }, [user]);

  async function handleSaveAddress(e: React.FormEvent) {
    e.preventDefault();
    setAddrError(null);
    const cleanPhone = addrPhone.replace(/\D/g, '').slice(-10);
    if (addrName.trim().length < 2 || addrLine1.trim().length < 3 || addrCity.trim().length < 2) {
      setAddrError('Enter recipient name, house/building no., and city.');
      return;
    }
    if (!/^[6-9]\d{9}$/.test(cleanPhone) || !/^[1-9]\d{5}$/.test(addrPin.trim())) {
      setAddrError('Enter a valid 10-digit mobile number and 6-digit pincode.');
      return;
    }
    const stObj = INDIAN_STATES.find((s) => s.code === addrStateCode);
    setAddrSaving(true);
    try {
      const res = await customerApiFetch('/storefront/addresses', {
        method: 'POST',
        body: JSON.stringify({
          label: addrLabel || 'Home',
          recipientName: addrName.trim(),
          phone: cleanPhone,
          line1: addrLine1.trim(),
          line2: addrLine2.trim() || undefined,
          city: addrCity.trim(),
          state: stObj?.name ?? 'Maharashtra',
          stateCode: addrStateCode,
          pincode: addrPin.trim(),
          isDefault: addresses.length === 0,
        }),
      });
      if (!res.success) {
        setAddrError(res.error?.message ?? 'Could not save address.');
        return;
      }
      setAddrLine1('');
      setAddrLine2('');
      setShowAddAddr(false);
      await loadAll();
    } finally {
      setAddrSaving(false);
    }
  }

  async function handleSetDefault(id: string) {
    await customerApiFetch(`/storefront/addresses/${id}/default`, { method: 'PATCH' });
    await loadAll();
  }

  async function handleDeleteAddr(id: string) {
    await customerApiFetch(`/storefront/addresses/${id}`, { method: 'DELETE' });
    await loadAll();
  }

  async function handleSubmitReview(e: React.FormEvent) {
    e.preventDefault();
    if (!draftProduct) return;
    setRevError(null);
    if (revComment.trim().length < 3) {
      setRevError('Please write at least a short review.');
      return;
    }
    setRevSaving(true);
    try {
      const res = await customerApiFetch('/storefront/reviews', {
        method: 'POST',
        body: JSON.stringify({
          productId: draftProduct.id,
          rating: revRating,
          title: revTitle.trim() || undefined,
          comment: revComment.trim(),
        }),
      });
      if (!res.success) {
        setRevError(res.error?.message ?? 'Could not post review.');
        return;
      }
      setDraftProduct(null);
      setRevTitle('');
      setRevComment('');
      setRevRating(5);
      await loadAll();
    } finally {
      setRevSaving(false);
    }
  }

  async function handleUpdateName(e: React.FormEvent) {
    e.preventDefault();
    setNameMsg(null);
    if (editName.trim().length < 2) {
      setNameMsg({ type: 'err', text: 'Full name must be at least 2 characters.' });
      return;
    }
    setNameSaving(true);
    try {
      const res = await customerApiFetch<{ fullName: string }>('/storefront/profile', {
        method: 'PATCH',
        body: JSON.stringify({ fullName: editName.trim() }),
      });
      if (!res.success || !res.data) {
        setNameMsg({ type: 'err', text: res.error?.message ?? 'Could not update name.' });
        return;
      }
      if (user && accessToken) {
        setSession(accessToken, { ...user, fullName: res.data.fullName });
      }
      setNameMsg({ type: 'ok', text: 'Profile name updated.' });
      await loadAll();
    } finally {
      setNameSaving(false);
    }
  }

  async function handleChangePassword(e: React.FormEvent) {
    e.preventDefault();
    setPwMsg(null);
    if (currentPassword.length < 8) {
      setPwMsg({ type: 'err', text: 'Enter your current password.' });
      return;
    }
    if (newPassword.length < 8 || !/[A-Z]/.test(newPassword) || !/[0-9]/.test(newPassword)) {
      setPwMsg({
        type: 'err',
        text: 'New password must be 8+ chars with 1 uppercase letter and 1 number.',
      });
      return;
    }
    if (newPassword !== confirmPassword) {
      setPwMsg({ type: 'err', text: 'Passwords do not match.' });
      return;
    }
    setPwSaving(true);
    try {
      const res = await customerApiFetch('/auth/change-password', {
        method: 'POST',
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      if (!res.success) {
        setPwMsg({ type: 'err', text: res.error?.message ?? 'Could not change password.' });
        return;
      }
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setPwMsg({ type: 'ok', text: 'Password updated successfully.' });
    } finally {
      setPwSaving(false);
    }
  }

  if (!user || !accessToken) return null;

  return (
    <div className="space-y-6">
      {/* Stats & Loyalty Summary Strip */}
      <section className="rounded-2xl bg-white p-5 ring-1 ring-slate-200">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
          <div className="rounded-xl bg-navy-50 p-3 text-center">
            <div className="text-lg font-extrabold text-navy-900">
              {profile?.counts.orders ?? 0}
            </div>
            <div className="text-[11px] font-semibold text-slate-600">Orders</div>
          </div>
          <div className="rounded-xl bg-navy-50 p-3 text-center">
            <div className="text-lg font-extrabold text-navy-900">
              {profile?.counts.addresses ?? addresses.length}
            </div>
            <div className="text-[11px] font-semibold text-slate-600">Saved Addresses</div>
          </div>
          <div className="rounded-xl bg-navy-50 p-3 text-center">
            <div className="text-lg font-extrabold text-navy-900">
              {profile?.counts.reviews ?? reviews.length}
            </div>
            <div className="text-[11px] font-semibold text-slate-600">Reviews</div>
          </div>
          <div className="rounded-xl bg-navy-50 p-3 text-center">
            <div className="text-lg font-extrabold text-navy-900">
              {profile?.counts.wishlistItems ?? 0}
            </div>
            <div className="text-[11px] font-semibold text-slate-600">Wishlist</div>
          </div>
          <div className="col-span-2 rounded-xl border border-gold-400 bg-gold-50 p-3 text-center sm:col-span-1">
            <div className="text-lg font-extrabold text-navy-900">
              {profile?.loyaltyPoints ?? 0}
            </div>
            <div className="text-[11px] font-bold text-gold-700">Loyalty Points</div>
          </div>
        </div>
        <p className="mt-2 text-[11px] text-slate-500">
          Earn 1 Loyalty Point for every ₹100 on confirmed orders.
          {profile?.memberSince
            ? ` · Member since ${new Date(profile.memberSince).toLocaleDateString()}`
            : ''}
        </p>
      </section>

      {/* Saved Delivery Addresses Manager */}
      <section className="rounded-2xl bg-white p-6 ring-1 ring-slate-200">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-slate-900">Saved Delivery Addresses</h2>
            <p className="text-xs text-slate-500">Manage home, office &amp; recipient addresses</p>
          </div>
          <button
            type="button"
            onClick={() => setShowAddAddr((v) => !v)}
            className="rounded-lg bg-navy-900 px-3.5 py-1.5 text-xs font-bold text-gold-400 hover:bg-navy-800"
          >
            {showAddAddr ? 'Cancel' : '+ Add New Address'}
          </button>
        </div>

        {showAddAddr ? (
          <form onSubmit={handleSaveAddress} className="mt-4 space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-4">
            <WebAddressTypeChips value={addrLabel} onChange={setAddrLabel} />
            <div className="grid gap-2 sm:grid-cols-2">
              <input
                type="text"
                placeholder="Recipient Full Name *"
                value={addrName}
                onChange={(e) => setAddrName(e.target.value)}
                className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
              />
              <input
                type="tel"
                maxLength={10}
                placeholder="10-digit Mobile *"
                value={addrPhone}
                onChange={(e) => setAddrPhone(e.target.value)}
                className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
              />
            </div>
            <WebAddressLocationPicker
              currentLine1={addrLine1}
              currentLine2={addrLine2}
              currentCity={addrCity}
              currentPincode={addrPin}
              onApplyAddress={(resolved) => {
                if (resolved.line1) setAddrLine1(resolved.line1);
                if (resolved.line2) setAddrLine2(resolved.line2);
                if (resolved.city) setAddrCity(resolved.city);
                if (resolved.pincode) setAddrPin(resolved.pincode);
                if (resolved.stateCode) setAddrStateCode(resolved.stateCode);
              }}
            />
            <input
              type="text"
              placeholder="House / Flat / Shop / Building No. *"
              value={addrLine1}
              onChange={(e) => setAddrLine1(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
            />
            <input
              type="text"
              placeholder="Street, Colony & Nearby Landmark (Optional)"
              value={addrLine2}
              onChange={(e) => setAddrLine2(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
            />
            <div className="grid gap-2 sm:grid-cols-3">
              <input
                type="text"
                placeholder="City *"
                value={addrCity}
                onChange={(e) => setAddrCity(e.target.value)}
                className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
              />
              <input
                type="text"
                maxLength={6}
                placeholder="Pincode *"
                value={addrPin}
                onChange={(e) => setAddrPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
                className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
              />
              <select
                value={addrStateCode}
                onChange={(e) => setAddrStateCode(e.target.value)}
                className="rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs"
              >
                {INDIAN_STATES.map((s) => (
                  <option key={s.code} value={s.code}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>
            {addrError ? <p className="text-xs font-semibold text-rose-700">{addrError}</p> : null}
            <button
              type="submit"
              disabled={addrSaving}
              className="rounded-lg bg-gold-500 px-4 py-2 text-xs font-extrabold text-navy-950 hover:bg-gold-400 disabled:opacity-60"
            >
              {addrSaving ? 'Saving...' : 'Save Delivery Address'}
            </button>
          </form>
        ) : null}

        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          {addresses.length === 0 ? (
            <p className="text-xs text-slate-500">
              No saved addresses yet. Add one above or place an order to save automatically.
            </p>
          ) : (
            addresses.map((addr) => (
              <div
                key={addr.id}
                className="flex flex-col justify-between rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-navy-900">
                      {addr.label} · {addr.recipientName}
                    </span>
                    {addr.isDefault ? (
                      <span className="rounded-full bg-gold-500 px-2 py-0.5 text-[10px] font-bold text-navy-950">
                        Default
                      </span>
                    ) : null}
                  </div>
                  <p className="mt-1 text-slate-600">
                    {addr.line1}
                    {addr.line2 ? `, ${addr.line2}` : ''}, {addr.city}, {addr.state} -{' '}
                    {addr.pincode}
                  </p>
                  <p className="mt-0.5 text-slate-500">Phone: {addr.phone}</p>
                </div>
                <div className="mt-3 flex gap-2">
                  {!addr.isDefault ? (
                    <button
                      type="button"
                      onClick={() => void handleSetDefault(addr.id)}
                      className="rounded border border-navy-900 px-2.5 py-1 text-[11px] font-semibold text-navy-900 hover:bg-navy-50"
                    >
                      Set Default
                    </button>
                  ) : null}
                  <button
                    type="button"
                    onClick={() => void handleDeleteAddr(addr.id)}
                    className="rounded border border-rose-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-rose-700 hover:bg-rose-50"
                  >
                    Delete
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </section>

      {/* Product Reviews & Pending Reviews */}
      <section className="rounded-2xl bg-white p-6 ring-1 ring-slate-200">
        <h2 className="text-base font-bold text-slate-900">My Product Reviews</h2>

        {draftProduct ? (
          <form onSubmit={handleSubmitReview} className="mt-3 space-y-2.5 rounded-xl border border-gold-400 bg-gold-50/50 p-4">
            <div className="text-xs font-bold text-navy-900">Reviewing: {draftProduct.name}</div>
            <div className="flex items-center gap-1.5">
              {[1, 2, 3, 4, 5].map((star) => (
                <button
                  key={star}
                  type="button"
                  onClick={() => setRevRating(star)}
                  className={`text-xl leading-none ${star <= revRating ? 'text-gold-500' : 'text-slate-300'}`}
                >
                  ★
                </button>
              ))}
            </div>
            <input
              type="text"
              placeholder="Headline (Optional)"
              value={revTitle}
              onChange={(e) => setRevTitle(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
            />
            <textarea
              rows={2}
              required
              placeholder="Share gift quality, wrapping & delivery experience..."
              value={revComment}
              onChange={(e) => setRevComment(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
            />
            {revError ? <p className="text-xs font-semibold text-rose-700">{revError}</p> : null}
            <div className="flex gap-2">
              <button
                type="submit"
                disabled={revSaving}
                className="rounded-lg bg-navy-900 px-4 py-1.5 text-xs font-bold text-gold-400"
              >
                {revSaving ? 'Submitting...' : 'Submit Review'}
              </button>
              <button
                type="button"
                onClick={() => setDraftProduct(null)}
                className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-600"
              >
                Cancel
              </button>
            </div>
          </form>
        ) : null}

        {pendingProducts.length > 0 ? (
          <div className="mt-3 space-y-2">
            <div className="text-xs font-semibold text-slate-600">
              Rate Your Purchased Gifts ({pendingProducts.length}):
            </div>
            <div className="flex flex-wrap gap-2">
              {pendingProducts.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setDraftProduct(p)}
                  className="rounded-full border border-gold-400 bg-gold-50 px-3 py-1 text-xs font-bold text-navy-900 hover:bg-gold-100"
                >
                  ★ Rate {p.name}
                </button>
              ))}
            </div>
          </div>
        ) : null}

        <div className="mt-4 divide-y divide-slate-100 text-xs">
          {reviews.length === 0 ? (
            <p className="text-slate-500">You have not posted any reviews yet.</p>
          ) : (
            reviews.map((r) => (
              <div key={r.id} className="flex flex-wrap items-start justify-between gap-2 py-2.5">
                <div>
                  <Link
                    href={`/product/${r.productSlug}`}
                    className="font-bold text-navy-900 hover:underline"
                  >
                    {r.productName}
                  </Link>
                  {r.title ? <div className="font-semibold text-slate-700">{r.title}</div> : null}
                  <p className="mt-0.5 text-slate-600">{r.comment}</p>
                </div>
                <div className="text-right">
                  <div className="font-extrabold text-gold-600">★ {r.rating}/5</div>
                  {r.isVerifiedPurchase ? (
                    <span className="text-[10px] font-bold text-emerald-700">Verified ✓</span>
                  ) : null}
                </div>
              </div>
            ))
          )}
        </div>
      </section>

      {/* Profile Update & Password Security */}
      <section className="grid gap-6 md:grid-cols-2">
        <form onSubmit={handleUpdateName} className="space-y-3 rounded-2xl bg-white p-6 ring-1 ring-slate-200">
          <h2 className="text-base font-bold text-slate-900">Edit Profile</h2>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">Full Name</label>
            <input
              type="text"
              required
              value={editName}
              onChange={(e) => setEditName(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
            />
          </div>
          <p className="text-[11px] text-slate-500">
            Registered email ({user.email}) &amp; mobile ({user.phone}) are locked for order security.
          </p>
          {nameMsg ? (
            <p
              className={`text-xs font-semibold ${
                nameMsg.type === 'ok' ? 'text-emerald-700' : 'text-rose-700'
              }`}
            >
              {nameMsg.text}
            </p>
          ) : null}
          <button
            type="submit"
            disabled={nameSaving}
            className="rounded-lg bg-navy-900 px-4 py-2 text-xs font-bold text-gold-400 hover:bg-navy-800 disabled:opacity-60"
          >
            {nameSaving ? 'Saving...' : 'Update Name'}
          </button>
        </form>

        <form onSubmit={handleChangePassword} className="space-y-2.5 rounded-2xl bg-white p-6 ring-1 ring-slate-200">
          <h2 className="text-base font-bold text-slate-900">Change Password</h2>
          <input
            type="password"
            placeholder="Current Password *"
            value={currentPassword}
            onChange={(e) => setCurrentPassword(e.target.value)}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
          />
          <input
            type="password"
            placeholder="New Password (8+ chars, 1 Uppercase, 1 Number) *"
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
          />
          <input
            type="password"
            placeholder="Confirm New Password *"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
          />
          {pwMsg ? (
            <p
              className={`text-xs font-semibold ${
                pwMsg.type === 'ok' ? 'text-emerald-700' : 'text-rose-700'
              }`}
            >
              {pwMsg.text}
            </p>
          ) : null}
          <button
            type="submit"
            disabled={pwSaving}
            className="rounded-lg bg-gold-500 px-4 py-2 text-xs font-extrabold text-navy-950 hover:bg-gold-400 disabled:opacity-60"
          >
            {pwSaving ? 'Updating...' : 'Update Password'}
          </button>
        </form>
      </section>
    </div>
  );
}
