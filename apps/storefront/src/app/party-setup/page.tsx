'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { StatusBadge } from '@gso/ui';
import { StorefrontNavbar } from '../../components/StorefrontNavbar';
import { useCartStore } from '../../stores/cart-store';

const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000/api/v1';

interface CatalogProduct {
  id: string;
  name: string;
  slug: string;
  category: { id: string; name: string };
  variants: Array<{
    id: string;
    variantName: string;
    sellingPrice: string;
    discountPrice: string | null;
    inventoryBalances?: Array<{ availableQty: string | number }>;
  }>;
}

const DECOR_SETUP_TIERS = [
  {
    id: 'basic',
    name: 'Basic Balloon & Banner Room Setup',
    feeNote: 'Setup charges vary (~₹499 onwards based on room size)',
  },
  {
    id: 'standard',
    name: 'Birthday / Anniversary Backdrop + Light Arch Setup',
    feeNote: 'Setup charges vary (~₹999 onwards based on theme)',
  },
  {
    id: 'grand',
    name: 'Full Hall / Opening Ceremony Event Decoration',
    feeNote: 'Custom event quote confirmed by our Nanded decor team',
  },
] as const;

function getLocalIsoDate(offsetDays = 0): string {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function formatArrivalWindow(eventTime: string): string {
  const [hhStr, mmStr] = eventTime.split(':');
  const hh = Number(hhStr);
  const mm = Number(mmStr);
  if (Number.isNaN(hh) || Number.isNaN(mm)) return '3–4 hours before event';
  const fmt = (hour24: number) => {
    const hNorm = ((hour24 % 24) + 24) % 24;
    const ampm = hNorm >= 12 ? 'PM' : 'AM';
    const h12 = hNorm % 12 || 12;
    return `${h12}:${String(mm).padStart(2, '0')} ${ampm}`;
  };
  return `${fmt(hh - 4)} – ${fmt(hh - 3)} (3–4 hrs prior)`;
}

export default function PartySetupPage() {
  const router = useRouter();
  const { addItem, setOrderNotes, setPreferredScheduledDate } = useCartStore();

  const todayIso = getLocalIsoDate(0);
  const tomorrowIso = getLocalIsoDate(1);

  const [products, setProducts] = useState<CatalogProduct[]>([]);
  const [loading, setLoading] = useState(true);
  const [eventType, setEventType] = useState('Birthday Party');
  const [setupTier, setSetupTier] = useState<string>(DECOR_SETUP_TIERS[0].id);
  const [eventDate, setEventDate] = useState(tomorrowIso);
  const [eventTime, setEventTime] = useState('17:00');
  const [eventVenue, setEventVenue] = useState('Nanded City');
  const [decorNotes, setDecorNotes] = useState('');
  const [selectedDecorIds, setSelectedDecorIds] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch(`${API_BASE}/catalog/products?status=ACTIVE&limit=40`)
      .then((r) => r.json())
      .then((j: { success: boolean; data?: CatalogProduct[] }) => {
        if (j.success && j.data) setProducts(j.data);
      })
      .catch(() => undefined)
      .finally(() => setLoading(false));
  }, []);

  const stockedProducts = products.filter((p) => {
    const v = p.variants[0];
    if (!v) return false;
    const avail = v.inventoryBalances?.reduce((s, b) => s + Number(b.availableQty), 0) ?? 0;
    return avail > 0;
  });

  function toggleDecorVariant(variantId: string) {
    setError(null);
    setSelectedDecorIds((prev) =>
      prev.includes(variantId) ? prev.filter((id) => id !== variantId) : [...prev, variantId],
    );
  }

  const chosenDecor = stockedProducts.filter(
    (p) => p.variants[0] && selectedDecorIds.includes(p.variants[0].id),
  );
  const itemsSubtotal = chosenDecor.reduce((sum, p) => {
    const v = p.variants[0]!;
    return sum + Number(v.discountPrice ?? v.sellingPrice);
  }, 0);

  const arrivalWindow = formatArrivalWindow(eventTime);
  const tierObj = DECOR_SETUP_TIERS.find((t) => t.id === setupTier) ?? DECOR_SETUP_TIERS[0];

  function handleBookSetup(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (eventVenue.trim().length < 3) {
      setError('Please enter your event venue / area in Nanded.');
      return;
    }

    if (chosenDecor.length === 0) {
      setError(
        'Please select at least 1 party/gift item to combine with your setup, or click "Confirm Setup Quote on WhatsApp" to book custom decoration only.',
      );
      return;
    }

    const note = `[3-4 Hr Party Decor Setup] Event: ${eventType} | Package: ${tierObj.name} | Event: ${eventDate} ${eventTime} (Arrive ${arrivalWindow}) | Venue: ${eventVenue.trim()}${
      decorNotes.trim() ? ` | Theme: ${decorNotes.trim()}` : ''
    }`;

    chosenDecor.forEach((prod, idx) => {
      const v = prod.variants[0]!;
      addItem({
        variantId: v.id,
        productName: prod.name,
        variantName: v.variantName,
        unitPrice: Number(v.discountPrice ?? v.sellingPrice),
        quantity: 1,
        giftMessage: idx === 0 ? `${eventType} Decor Setup (${eventDate} ${eventTime})` : undefined,
        giftWrapRequired: false,
      });
    });

    setOrderNotes(note.slice(0, 300));
    setPreferredScheduledDate(eventDate);
    router.push('/cart');
  }

  return (
    <>
      <StorefrontNavbar subtitle="Birthday & Event Decoration Setup" />
      <main className="mx-auto max-w-6xl px-4 py-6">
        <div className="rounded-2xl bg-navy-900 p-6 text-white ring-1 ring-gold-500/40">
        <span className="inline-block rounded-full bg-gold-500/20 px-3 py-1 text-xs font-bold uppercase tracking-wider text-gold-400">
          3–4 Hours Before Event · Nanded Venue Setup
        </span>
        <h1 className="mt-3 text-2xl font-extrabold sm:text-3xl">
          Birthday Party &amp; Small Event Decoration Service
        </h1>
        <p className="mt-2 max-w-2xl text-xs text-slate-200 sm:text-sm">
          Choose your decoration items and schedule our delivery boy 3–4 hours before your celebration — we bring balloons, light boards, arches &amp; backdrop curtains and install everything at your venue. Decoration setup charges vary by event.
        </p>
      </div>

      <form onSubmit={handleBookSetup} className="mt-8 grid gap-6 lg:grid-cols-5">
        {/* Left: Schedule & Setup Tier */}
        <section className="space-y-4 rounded-2xl bg-navy-900 p-6 text-white shadow-sm ring-1 ring-gold-500/40 lg:col-span-2">
          <h2 className="text-base font-bold text-gold-400">Step 1: Event Schedule &amp; Setup Tier</h2>

          {error ? (
            <div className="rounded-lg border border-rose-400 bg-rose-950/70 p-3 text-xs font-semibold text-rose-200">
              {error}
            </div>
          ) : null}

          <div>
            <label className="mb-1 block text-xs font-semibold text-gold-100">Event Type</label>
            <select
              value={eventType}
              onChange={(e) => setEventType(e.target.value)}
              className="w-full rounded-lg border border-gold-400/40 bg-white px-3 py-2 text-sm font-medium text-navy-900"
            >
              <option value="Birthday Party">Birthday Party</option>
              <option value="Kids Birthday Theme">Kids Birthday Theme</option>
              <option value="Anniversary / Couple Room Surprise">
                Anniversary / Couple Room Surprise
              </option>
              <option value="Baby Shower Celebration">Baby Shower Celebration</option>
              <option value="Opening Ceremony Event">Opening Ceremony Event</option>
              <option value="Small Home Function">Small Home Function</option>
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-gold-100">
              Venue / Area in Nanded
            </label>
            <input
              type="text"
              required
              placeholder="Area / Address (e.g. Vazirabad, Nanded)"
              value={eventVenue}
              onChange={(e) => setEventVenue(e.target.value)}
              className="w-full rounded-lg border border-gold-400/40 bg-white px-3 py-2 text-sm font-medium text-navy-900"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-semibold text-gold-100">Event Date</label>
              <input
                type="date"
                min={todayIso}
                required
                value={eventDate}
                onChange={(e) => setEventDate(e.target.value)}
                className="w-full rounded-lg border border-gold-400/40 bg-white px-3 py-2 text-sm font-medium text-navy-900"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-gold-100">
                Event Start Time
              </label>
              <input
                type="time"
                required
                value={eventTime}
                onChange={(e) => setEventTime(e.target.value)}
                className="w-full rounded-lg border border-gold-400/40 bg-white px-3 py-2 text-sm font-medium text-navy-900"
              />
            </div>
          </div>

          <div className="rounded-lg bg-navy-800 px-3 py-2 text-xs font-semibold text-gold-400">
            Team Setup Arrival: {arrivalWindow}
          </div>

          <div className="space-y-2">
            <label className="block text-xs font-semibold text-gold-100">
              Decoration Setup Package
            </label>
            {DECOR_SETUP_TIERS.map((tier) => (
              <label
                key={tier.id}
                className={`flex cursor-pointer items-start gap-2.5 rounded-xl border p-3 text-xs transition ${
                  setupTier === tier.id
                    ? 'border-gold-400 bg-navy-800 text-white'
                    : 'border-white/15 bg-navy-950/60 text-slate-300'
                }`}
              >
                <input
                  type="radio"
                  name="setupTier"
                  checked={setupTier === tier.id}
                  onChange={() => setSetupTier(tier.id)}
                  className="mt-0.5"
                />
                <span>
                  <strong className="block text-gold-400">{tier.name}</strong>
                  <span className="text-[11px] text-slate-200">{tier.feeNote}</span>
                </span>
              </label>
            ))}
          </div>

          <textarea
            rows={2}
            placeholder="Balloon colors, theme name, age/name banner details (Optional)..."
            value={decorNotes}
            onChange={(e) => setDecorNotes(e.target.value)}
            className="w-full rounded-lg border border-gold-400/40 bg-white px-3 py-2 text-xs text-navy-900"
          />
        </section>

        {/* Right: Decoration & Gift Items Combo */}
        <section className="flex flex-col justify-between rounded-2xl bg-white p-6 shadow-sm ring-1 ring-navy-100 lg:col-span-3">
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-4">
              <div>
                <h2 className="text-base font-bold text-navy-900">
                  Step 2: Pick Items to Combine with Setup ({chosenDecor.length} selected)
                </h2>
                <p className="text-xs text-slate-500">
                  Select gifts or decor products our delivery boy should bring &amp; set up for your event.
                </p>
              </div>
              {selectedDecorIds.length > 0 ? (
                <button
                  type="button"
                  onClick={() => setSelectedDecorIds([])}
                  className="text-xs font-semibold text-rose-600 hover:underline"
                >
                  Clear All
                </button>
              ) : null}
            </div>

            <div className="mt-4 space-y-2.5">
              {loading ? (
                <p className="py-6 text-center text-sm text-slate-500">Loading available items...</p>
              ) : (
                stockedProducts.map((p) => {
                  const v = p.variants[0]!;
                  const checked = selectedDecorIds.includes(v.id);
                  const price = v.discountPrice ?? v.sellingPrice;
                  const avail =
                    v.inventoryBalances?.reduce((s, b) => s + Number(b.availableQty), 0) ?? 0;
                  return (
                    <label
                      key={`decor-${v.id}`}
                      className={`flex cursor-pointer items-center justify-between gap-3 rounded-xl border p-3.5 transition ${
                        checked
                          ? 'border-gold-500 bg-navy-900 text-white shadow-sm'
                          : 'border-slate-200 bg-white text-navy-900 hover:border-gold-400 hover:bg-gold-50'
                      }`}
                    >
                      <div className="flex items-center gap-3">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleDecorVariant(v.id)}
                        />
                        <div>
                          <div className="text-sm font-bold">{p.name}</div>
                          <div
                            className={`text-xs ${checked ? 'text-gold-100' : 'text-slate-500'}`}
                          >
                            {p.category.name} · {avail} in stock
                          </div>
                        </div>
                      </div>
                      <div className="text-right">
                        <div
                          className={`text-sm font-extrabold ${
                            checked ? 'text-gold-400' : 'text-navy-900'
                          }`}
                        >
                          ₹{price}
                        </div>
                        <StatusBadge
                          label={checked ? 'Selected' : 'Add'}
                          tone={checked ? 'brand' : 'neutral'}
                        />
                      </div>
                    </label>
                  );
                })
              )}
            </div>
          </div>

          <div className="mt-6 space-y-3 border-t border-slate-100 pt-4">
            <div className="flex items-center justify-between text-xs text-slate-600">
              <span>Selected Items Subtotal (setup charges vary &amp; confirmed by event):</span>
              <strong className="text-lg text-navy-900">₹{itemsSubtotal}</strong>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <a
                href={`https://wa.me/919999999999?text=${encodeURIComponent(
                  `Hi GiftSolutionOnline, I want ${eventType} decoration setup (${tierObj.name}) on ${eventDate} at ${eventTime} (Arrival: ${arrivalWindow}, Venue: ${eventVenue}). Please confirm setup charges.`,
                )}`}
                target="_blank"
                rel="noreferrer"
                className="rounded-xl bg-emerald-600 px-5 py-3 text-xs font-bold text-white hover:bg-emerald-700"
              >
                Confirm Setup Quote on WhatsApp
              </a>
              <button
                type="submit"
                className="rounded-xl bg-navy-900 px-6 py-3 text-sm font-bold text-gold-400 ring-1 ring-gold-500/50 hover:bg-navy-800"
              >
                Book Setup &amp; Add Items to Cart →
              </button>
            </div>
          </div>
        </section>
      </form>
      </main>
    </>
  );
}
