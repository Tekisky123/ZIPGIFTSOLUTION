'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { BrandLogo, StatusBadge } from '@gso/ui';
import { WebAccountAddons } from '../../components/WebAccountAddons';
import { customerApiFetch } from '../../lib/api';
import { useCustomerAuthStore } from '../../stores/customer-auth-store';

const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000/api/v1';

interface CustomerOrder {
  id: string;
  orderNumber: string;
  status: string;
  grandTotal: string;
  createdAt: string;
}

interface ReminderRow {
  id: string;
  eventType: string;
  personName: string;
  eventDate: string;
  remindDaysBefore: number;
}

interface CustomQuoteSummary {
  id: string;
  quoteNumber: string;
  recipientType: string;
  status: string;
  approvedAmount: string | null;
  order?: { orderNumber: string } | null;
}

export default function CustomerAccountPage() {
  const { user, accessToken, clearSession } = useCustomerAuthStore();
  const [orders, setOrders] = useState<CustomerOrder[]>([]);
  const [reminders, setReminders] = useState<ReminderRow[]>([]);
  const [quotes, setQuotes] = useState<CustomQuoteSummary[]>([]);
  const [personName, setPersonName] = useState('');
  const [eventType, setEventType] = useState<'BIRTHDAY' | 'ANNIVERSARY'>('BIRTHDAY');
  const [eventDate, setEventDate] = useState('');
  const [savingReminder, setSavingReminder] = useState(false);
  const [reminderError, setReminderError] = useState<string | null>(null);

  async function loadAccountData() {
    if (!accessToken) return;
    const [ordRes, remRes, quoteRes] = await Promise.all([
      customerApiFetch<CustomerOrder[]>('/storefront/orders'),
      customerApiFetch<ReminderRow[]>('/storefront/reminders'),
      customerApiFetch<CustomQuoteSummary[]>('/storefront/custom-quotes'),
    ]);
    if (ordRes.success && ordRes.data) setOrders(ordRes.data);
    if (remRes.success && remRes.data) setReminders(remRes.data);
    if (quoteRes.success && quoteRes.data) setQuotes(quoteRes.data);
  }

  useEffect(() => {
    void loadAccountData();
  }, [accessToken]);

  async function handleAddReminder(e: React.FormEvent) {
    e.preventDefault();
    if (!accessToken || savingReminder) return;
    setReminderError(null);

    const trimmedName = personName.trim();
    if (trimmedName.length < 2 || !eventDate) {
      setReminderError('Please enter a name (2+ chars) and select a date.');
      return;
    }

    const isDuplicate = reminders.some(
      (r) =>
        r.eventType === eventType &&
        r.personName.trim().toLowerCase() === trimmedName.toLowerCase() &&
        new Date(r.eventDate).toISOString().slice(0, 10) === eventDate,
    );
    if (isDuplicate) {
      setReminderError(`Reminder for "${trimmedName}" on ${eventDate} is already saved.`);
      return;
    }

    setSavingReminder(true);
    try {
      const json = await customerApiFetch('/storefront/reminders', {
        method: 'POST',
        body: JSON.stringify({ eventType, personName: trimmedName, eventDate, remindDaysBefore: 3 }),
      });
      if (!json.success) {
        setReminderError(json.error?.message ?? 'Could not save reminder.');
        return;
      }
      setPersonName('');
      setEventDate('');
      await loadAccountData();
    } catch {
      setReminderError('Unable to reach server.');
    } finally {
      setSavingReminder(false);
    }
  }

  async function handleDeleteReminder(reminderId: string) {
    if (!accessToken) return;
    setReminderError(null);
    const json = await customerApiFetch(`/storefront/reminders/${reminderId}`, {
      method: 'DELETE',
    });
    if (!json.success) {
      setReminderError(json.error?.message ?? 'Could not remove reminder.');
      return;
    }
    await loadAccountData();
  }

  async function handleLogout() {
    if (accessToken) {
      await fetch(`${API_BASE}/auth/logout`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${accessToken}` },
        credentials: 'include',
      }).catch(() => undefined);
    }
    clearSession();
  }

  return (
    <main className="mx-auto max-w-5xl px-4 py-10">
      <header className="flex items-center justify-between border-b border-slate-200 pb-5">
        <BrandLogo subtitle="My Account" />
        <Link href="/shop" className="text-sm font-medium text-navy-900 hover:text-gold-600 hover:underline">
          ← Continue Shopping
        </Link>
      </header>

      {user ? (
        <div className="mt-8 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl bg-white p-6 shadow-sm ring-1 ring-slate-200">
            <div>
              <h1 className="text-xl font-bold text-slate-900">Welcome, {user.fullName}</h1>
              <p className="mt-1 text-sm text-slate-600">
                {user.email} · {user.phone}
              </p>
            </div>
            <button
              type="button"
              onClick={() => void handleLogout()}
              className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800"
            >
              Sign Out
            </button>
          </div>

          <div className="grid gap-6 md:grid-cols-2">
            <section className="rounded-2xl bg-white p-6 ring-1 ring-slate-200">
              <h2 className="text-base font-bold text-slate-900">Order History</h2>
              <div className="mt-4 divide-y divide-slate-100 text-sm">
                {orders.length === 0 ? (
                  <p className="text-slate-500">No orders placed yet.</p>
                ) : (
                  orders.map((o) => (
                    <div key={o.id} className="flex items-center justify-between py-2.5">
                      <div>
                        <div className="font-mono font-semibold">{o.orderNumber}</div>
                        <div className="text-xs text-slate-500">
                          {new Date(o.createdAt).toLocaleDateString()} · ₹{o.grandTotal}
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <StatusBadge label={o.status} tone="brand" />
                        <a
                          href={`${API_BASE}/storefront/track/${encodeURIComponent(o.orderNumber)}/invoice.pdf${user?.phone ? `?phone=${encodeURIComponent(user.phone.replace(/\D/g, '').slice(-10))}` : ''}`}
                          target="_blank"
                          rel="noreferrer"
                          className="text-xs font-semibold text-gold-700 hover:underline"
                        >
                          Bill PDF
                        </a>
                        <Link
                          href={`/track?order=${encodeURIComponent(o.orderNumber)}`}
                          className="text-xs font-semibold text-navy-900 hover:text-gold-600 hover:underline"
                        >
                          Track →
                        </Link>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </section>

            <section className="rounded-2xl bg-white p-6 ring-1 ring-slate-200">
              <h2 className="text-base font-bold text-slate-900">
                Birthday &amp; Anniversary Reminders
              </h2>
              <form onSubmit={handleAddReminder} className="mt-3 space-y-2">
                <div className="grid grid-cols-2 gap-2">
                  <select
                    value={eventType}
                    onChange={(e) => setEventType(e.target.value as 'BIRTHDAY' | 'ANNIVERSARY')}
                    className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                  >
                    <option value="BIRTHDAY">Birthday</option>
                    <option value="ANNIVERSARY">Anniversary</option>
                  </select>
                  <input
                    type="date"
                    required
                    value={eventDate}
                    onChange={(e) => setEventDate(e.target.value)}
                    className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                  />
                </div>
                <div className="flex gap-2">
                  <input
                    type="text"
                    required
                    placeholder="Person Name"
                    value={personName}
                    onChange={(e) => setPersonName(e.target.value)}
                    className="flex-1 rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                  />
                  <button
                    type="submit"
                    disabled={savingReminder}
                    className="rounded-lg bg-navy-900 px-3 py-1.5 text-xs font-semibold text-gold-400 disabled:opacity-50"
                  >
                    {savingReminder ? 'Saving...' : 'Save'}
                  </button>
                </div>
                {reminderError ? (
                  <p className="text-xs font-medium text-rose-600">{reminderError}</p>
                ) : null}
              </form>
              <ul className="mt-4 space-y-2 text-xs text-slate-700">
                {reminders.length === 0 ? (
                  <li className="text-slate-400">No reminders saved yet.</li>
                ) : (
                  reminders.map((r) => (
                    <li
                      key={r.id}
                      className="flex items-center justify-between gap-2 rounded bg-slate-50 px-3 py-2"
                    >
                      <span>
                        <strong>{r.eventType}</strong> · {r.personName}
                      </span>
                      <div className="flex items-center gap-3">
                        <span>{new Date(r.eventDate).toLocaleDateString()}</span>
                        <button
                          type="button"
                          onClick={() => void handleDeleteReminder(r.id)}
                          className="font-semibold text-rose-600 hover:underline"
                        >
                          Remove
                        </button>
                      </div>
                    </li>
                  ))
                )}
              </ul>
            </section>
          </div>

          <section className="rounded-2xl bg-white p-6 ring-1 ring-slate-200">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-bold text-slate-900">
                My Custom Reference Quote Estimates
              </h2>
              <Link
                href="/custom-hamper"
                className="text-xs font-semibold text-navy-900 hover:text-gold-600 hover:underline"
              >
                New Custom Quote / View Approved →
              </Link>
            </div>
            <div className="mt-3 divide-y divide-slate-100 text-sm">
              {quotes.length === 0 ? (
                <p className="text-xs text-slate-500">
                  No custom image/Instagram quote requests yet.
                </p>
              ) : (
                quotes.map((q) => (
                  <div key={q.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                    <div>
                      <span className="font-mono font-semibold text-navy-900">
                        {q.quoteNumber}
                      </span>{' '}
                      · <span className="text-xs text-slate-600">{q.recipientType}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      {q.approvedAmount ? (
                        <span className="text-xs font-bold text-emerald-700">
                          Approved: ₹{q.approvedAmount}
                        </span>
                      ) : null}
                      <StatusBadge label={q.status} tone="brand" />
                      <Link
                        href={
                          q.order
                            ? `/track?order=${encodeURIComponent(q.order.orderNumber)}`
                            : '/custom-hamper'
                        }
                        className="text-xs font-semibold text-navy-900 hover:text-gold-600 hover:underline"
                      >
                        {q.status === 'QUOTED_APPROVED'
                          ? 'Pay / Confirm →'
                          : q.order
                            ? 'Track →'
                            : 'View →'}
                      </Link>
                    </div>
                  </div>
                ))
              )}
            </div>
          </section>

          <WebAccountAddons />
        </div>
      ) : (
        <div className="mt-8 rounded-2xl bg-white p-6 text-sm text-slate-600 shadow-sm ring-1 ring-slate-200">
          You are browsing as a guest.{' '}
          <Link href="/login" className="font-semibold text-gold-600 hover:underline">
            Sign in
          </Link>{' '}
          or{' '}
          <Link href="/register" className="font-semibold text-gold-600 hover:underline">
            create an account
          </Link>
          .
        </div>
      )}
    </main>
  );
}
