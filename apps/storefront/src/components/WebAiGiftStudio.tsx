'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { STOREFRONT_API_BASE } from '../lib/api';
import { useCartStore } from '../stores/cart-store';

interface AiGiftRecommendation {
  rank: number;
  productId: string;
  variantId: string;
  slug: string;
  name: string;
  variantName: string;
  sku: string;
  categoryName: string;
  imageUrl: string | null;
  price: number;
  mrp: number;
  discountPercent: number;
  availableQty: number;
  isCustomizable: boolean;
  withinBudget: boolean;
  matchPercent: number;
  matchReasons: string[];
}

interface GiftFinderResponse {
  summary: string;
  totalInStockChecked: number;
  exactBudgetCount: number;
  recommendations: AiGiftRecommendation[];
}

interface ComboBuilderItem {
  productId: string;
  variantId: string;
  slug: string;
  name: string;
  variantName: string;
  sku: string;
  categoryId: string;
  categoryName: string;
  imageUrl: string | null;
  price: number;
  mrp: number;
  discountPercent: number;
  availableQty: number;
  isCustomizable: boolean;
  relevanceScore: number;
  fitReason: string;
}

interface ComboBuilderResponse {
  budget: number;
  totalPrice: number;
  remainingBudget: number;
  variationCount: number;
  lowestAvailablePrice: number | null;
  summary: string;
  comboItems: ComboBuilderItem[];
  catalogAddOns: ComboBuilderItem[];
}

const RECIPIENTS = [
  'Mother',
  'Father',
  'Wife',
  'Husband',
  'Friend',
  'Child',
  'Girlfriend',
  'Boyfriend',
  'Couple',
  'Colleague / Doctor',
] as const;

const OCCASIONS = [
  'Birthday',
  'Anniversary',
  'Wedding',
  'Festival',
  'Thank You',
  'Baby Shower',
  'Housewarming',
  'Corporate',
] as const;

const BUDGET_PRESETS = [
  { id: 'any', label: 'Any Budget', min: '', max: '' },
  { id: 'u500', label: '₹200 – ₹500', min: '200', max: '500' },
  { id: '500to1000', label: '₹500 – ₹1,000', min: '500', max: '1000' },
  { id: '1kto2500', label: '₹1,000 – ₹2,500', min: '1000', max: '2500' },
  { id: '2500plus', label: '₹2,500+', min: '2500', max: '' },
] as const;

const STYLE_TAGS = ['Romantic', 'Luxury', 'Personalised', 'Handmade', 'Home Decor', 'Cute'] as const;
const COMBO_BUDGETS = [1000, 1500, 2500, 3500, 5000] as const;

export function WebAiGiftStudio({
  initialOpen = false,
  defaultTool = 'finder',
}: {
  initialOpen?: boolean;
  defaultTool?: 'finder' | 'combo';
}) {
  const addItem = useCartStore((s) => s.addItem);
  const setOrderNotes = useCartStore((s) => s.setOrderNotes);

  const [expanded, setExpanded] = useState(initialOpen);
  const [tool, setTool] = useState<'finder' | 'combo'>(defaultTool);

  // Gift Finder State
  const [fRecipient, setFRecipient] = useState<string>('Mother');
  const [fOccasion, setFOccasion] = useState<string>('Birthday');
  const [fMin, setFMin] = useState('');
  const [fMax, setFMax] = useState('');
  const [fTags, setFTags] = useState<string[]>([]);
  const [fPrefs, setFPrefs] = useState('');
  const [fLoading, setFLoading] = useState(false);
  const [fError, setFError] = useState<string | null>(null);
  const [fData, setFData] = useState<GiftFinderResponse | null>(null);
  const [addedIds, setAddedIds] = useState<Record<string, boolean>>({});

  // Combo Builder State
  const [cRecipient, setCRecipient] = useState<string>('Wife');
  const [cOccasion, setCOccasion] = useState<string>('Birthday');
  const [cBudget, setCBudget] = useState('2500');
  const [cSeed, setCSeed] = useState(0);
  const [cLoading, setCLoading] = useState(false);
  const [cError, setCError] = useState<string | null>(null);
  const [cMeta, setCMeta] = useState<ComboBuilderResponse | null>(null);
  const [comboItems, setComboItems] = useState<ComboBuilderItem[]>([]);
  const [comboAddOns, setComboAddOns] = useState<ComboBuilderItem[]>([]);
  const [comboAddedToCart, setComboAddedToCart] = useState(false);

  const parsedComboBudget = Math.max(0, Number(cBudget) || 0);
  const comboTotal = useMemo(
    () => comboItems.reduce((sum, it) => sum + it.price, 0),
    [comboItems],
  );
  const comboRemaining = Math.max(0, parsedComboBudget - comboTotal);
  const eligibleAddOns = useMemo(() => {
    const picked = new Set(comboItems.map((c) => c.variantId));
    return comboAddOns.filter((a) => !picked.has(a.variantId) && a.price <= comboRemaining);
  }, [comboAddOns, comboItems, comboRemaining]);

  async function runGiftFinder(e: React.FormEvent) {
    e.preventDefault();
    setFError(null);
    const minVal = fMin.trim() ? Number(fMin) : undefined;
    const maxVal = fMax.trim() ? Number(fMax) : undefined;
    if (minVal !== undefined && maxVal !== undefined && maxVal < minVal) {
      setFError('Maximum budget must be greater than or equal to minimum budget.');
      return;
    }
    setFLoading(true);
    try {
      const res = await fetch(`${STOREFRONT_API_BASE}/storefront/gift-finder`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          recipient: fRecipient,
          occasion: fOccasion,
          minBudget: minVal,
          maxBudget: maxVal,
          preferences: fPrefs.trim() || undefined,
          styleTags: fTags,
        }),
      });
      const json = (await res.json()) as {
        success: boolean;
        data?: GiftFinderResponse;
        error?: { message?: string };
      };
      if (!json.success || !json.data) {
        setFError(json.error?.message ?? 'Could not fetch AI gift recommendations.');
        return;
      }
      setFData(json.data);
    } catch {
      setFError('Unable to reach AI Gift Finder right now.');
    } finally {
      setFLoading(false);
    }
  }

  async function runComboBuilder(nextSeed: number) {
    setCError(null);
    setComboAddedToCart(false);
    const budgetNum = Number(cBudget);
    if (!Number.isFinite(budgetNum) || budgetNum <= 0) {
      setCError('Please enter a valid total gift budget (greater than ₹0).');
      return;
    }
    setCLoading(true);
    try {
      const res = await fetch(`${STOREFRONT_API_BASE}/storefront/combo-builder`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          recipient: cRecipient,
          occasion: cOccasion,
          budget: budgetNum,
          variationSeed: nextSeed,
        }),
      });
      const json = (await res.json()) as {
        success: boolean;
        data?: ComboBuilderResponse;
        error?: { message?: string };
      };
      if (!json.success || !json.data) {
        setCError(json.error?.message ?? 'Could not curate gift hamper combo.');
        return;
      }
      setCMeta(json.data);
      setComboItems(json.data.comboItems);
      setComboAddOns(json.data.catalogAddOns);
      setCSeed(nextSeed);
    } catch {
      setCError('Unable to reach AI Combo Builder right now.');
    } finally {
      setCLoading(false);
    }
  }

  function handleAddSingleGift(item: AiGiftRecommendation) {
    addItem({
      variantId: item.variantId,
      productName: item.name,
      variantName: item.variantName,
      unitPrice: item.price,
      quantity: 1,
      giftWrapRequired: false,
      customPhotoUrl: item.imageUrl ?? undefined,
    });
    setAddedIds((prev) => ({ ...prev, [item.variantId]: true }));
  }

  function handleAddCompleteHamper() {
    if (comboItems.length === 0) return;
    if (comboTotal > parsedComboBudget) {
      setCError(`Combo total ₹${comboTotal} exceeds your ₹${parsedComboBudget} budget.`);
      return;
    }
    comboItems.forEach((it, idx) => {
      addItem({
        variantId: it.variantId,
        productName: it.name,
        variantName: it.variantName,
        unitPrice: it.price,
        quantity: 1,
        giftWrapRequired: false,
        customPhotoUrl: it.imageUrl ?? undefined,
        giftMessage: idx === 0 ? `${cOccasion} Hamper for ${cRecipient}` : undefined,
      });
    });
    setOrderNotes(`AI Gift Hamper (${cOccasion} · For ${cRecipient} · Budget ₹${parsedComboBudget})`);
    setComboAddedToCart(true);
  }

  return (
    <section className="mt-8 overflow-hidden rounded-3xl border border-gold-500/50 bg-white shadow-sm">
      <button
        type="button"
        onClick={() => setExpanded((v) => !v)}
        className="flex w-full items-center justify-between gap-4 bg-navy-900 px-5 py-4 text-left text-white transition hover:bg-navy-800 sm:px-6"
      >
        <div className="flex items-center gap-3.5">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gold-500 text-lg text-navy-950 shadow">
            ✨
          </div>
          <div>
            <div className="text-[11px] font-extrabold uppercase tracking-wider text-gold-400">
              AI Gift Studio · Live In-Stock Matching
            </div>
            <h2 className="text-base font-extrabold text-white sm:text-lg">
              Find the Perfect Gift with AI or Build Your Own Gift Hamper ✨
            </h2>
          </div>
        </div>
        <span className="shrink-0 rounded-full bg-gold-500 px-3.5 py-1.5 text-xs font-extrabold text-navy-950">
          {expanded ? 'Close ✕' : 'Open AI ▾'}
        </span>
      </button>

      {expanded ? (
        <div className="space-y-5 p-5 sm:p-6">
          <div className="flex flex-wrap gap-2 border-b border-slate-100 pb-4">
            <button
              type="button"
              onClick={() => setTool('finder')}
              className={`rounded-xl px-4 py-2 text-xs font-extrabold transition ${
                tool === 'finder'
                  ? 'bg-navy-900 text-gold-400 ring-1 ring-gold-500/50'
                  : 'bg-slate-100 text-navy-900 hover:bg-slate-200'
              }`}
            >
              ✨ Find the Perfect Gift (Top 5 Matches)
            </button>
            <button
              type="button"
              onClick={() => setTool('combo')}
              className={`rounded-xl px-4 py-2 text-xs font-extrabold transition ${
                tool === 'combo'
                  ? 'bg-navy-900 text-gold-400 ring-1 ring-gold-500/50'
                  : 'bg-slate-100 text-navy-900 hover:bg-slate-200'
              }`}
            >
              🎁 Build Your Own Gift Hamper (Zero Budget Overrun)
            </button>
          </div>

          {tool === 'finder' ? (
            <form onSubmit={runGiftFinder} className="space-y-4">
              <div className="grid gap-4 md:grid-cols-2">
                <div>
                  <div className="mb-1.5 text-xs font-bold text-navy-900">1. Who is the gift for?</div>
                  <div className="flex flex-wrap gap-1.5">
                    {RECIPIENTS.map((r) => (
                      <button
                        key={r}
                        type="button"
                        onClick={() => setFRecipient(r)}
                        className={`rounded-full border px-3 py-1 text-xs font-semibold transition ${
                          fRecipient === r
                            ? 'border-gold-500 bg-navy-900 text-gold-400'
                            : 'border-slate-200 bg-slate-50 text-navy-900 hover:bg-gold-50'
                        }`}
                      >
                        {r}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <div className="mb-1.5 text-xs font-bold text-navy-900">2. What is the occasion?</div>
                  <div className="flex flex-wrap gap-1.5">
                    {OCCASIONS.map((o) => (
                      <button
                        key={o}
                        type="button"
                        onClick={() => setFOccasion(o)}
                        className={`rounded-full border px-3 py-1 text-xs font-semibold transition ${
                          fOccasion === o
                            ? 'border-gold-500 bg-navy-900 text-gold-400'
                            : 'border-slate-200 bg-slate-50 text-navy-900 hover:bg-gold-50'
                        }`}
                      >
                        {o}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="grid gap-4 md:grid-cols-2">
                <div className="space-y-2">
                  <div className="text-xs font-bold text-navy-900">3. Budget Range (Min ₹ – Max ₹)</div>
                  <div className="flex flex-wrap gap-1.5">
                    {BUDGET_PRESETS.map((p) => {
                      const active = fMin === p.min && fMax === p.max;
                      return (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => {
                            setFMin(p.min);
                            setFMax(p.max);
                          }}
                          className={`rounded-full border px-2.5 py-1 text-xs font-semibold ${
                            active
                              ? 'border-gold-500 bg-gold-500 text-navy-950'
                              : 'border-gold-400/50 bg-white text-navy-900'
                          }`}
                        >
                          {p.label}
                        </button>
                      );
                    })}
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="number"
                      min={0}
                      placeholder="Min ₹ (0)"
                      value={fMin}
                      onChange={(e) => setFMin(e.target.value)}
                      className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
                    />
                    <input
                      type="number"
                      min={0}
                      placeholder="Max ₹ (Any)"
                      value={fMax}
                      onChange={(e) => setFMax(e.target.value)}
                      className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
                    />
                  </div>
                </div>

                <div className="space-y-2">
                  <div className="text-xs font-bold text-navy-900">4. Gift Preferences (Optional)</div>
                  <div className="flex flex-wrap gap-1.5">
                    {STYLE_TAGS.map((tag) => {
                      const active = fTags.includes(tag);
                      return (
                        <button
                          key={tag}
                          type="button"
                          onClick={() =>
                            setFTags((prev) =>
                              prev.includes(tag) ? prev.filter((x) => x !== tag) : [...prev, tag],
                            )
                          }
                          className={`rounded-full border px-2.5 py-1 text-xs font-semibold ${
                            active
                              ? 'border-gold-500 bg-navy-900 text-gold-400'
                              : 'border-slate-200 bg-slate-50 text-navy-900'
                          }`}
                        >
                          {tag}
                        </button>
                      );
                    })}
                  </div>
                  <input
                    type="text"
                    placeholder="e.g. perfume, rose gold watch, photo frame..."
                    value={fPrefs}
                    onChange={(e) => setFPrefs(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
                  />
                </div>
              </div>

              {fError ? (
                <div className="rounded-lg bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700">
                  {fError}
                </div>
              ) : null}

              <button
                type="submit"
                disabled={fLoading}
                className="rounded-xl bg-gold-500 px-6 py-2.5 text-xs font-extrabold text-navy-950 shadow hover:bg-gold-400 disabled:opacity-60"
              >
                {fLoading ? 'Matching In-Stock Gifts...' : '✨ Find Best 5 Gifts →'}
              </button>

              {fData ? (
                <div className="space-y-3 border-t border-slate-100 pt-4">
                  <div className="text-xs font-bold text-navy-900">{fData.summary}</div>
                  {fData.recommendations.length === 0 ? (
                    <p className="text-xs text-slate-500">
                      No in-stock products matched right now. Try broadening your budget.
                    </p>
                  ) : (
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
                      {fData.recommendations.map((item) => (
                        <div
                          key={item.variantId}
                          className="flex flex-col justify-between rounded-2xl border border-navy-100 bg-white p-3 shadow-sm"
                        >
                          <div>
                            <Link
                              href={`/product/${item.slug}`}
                              className="relative block h-32 overflow-hidden rounded-xl bg-navy-50"
                            >
                              {item.imageUrl ? (
                                <img
                                  src={item.imageUrl}
                                  alt={item.name}
                                  className="h-full w-full object-cover"
                                />
                              ) : (
                                <div className="flex h-full items-center justify-center text-xs text-slate-400">
                                  Gift
                                </div>
                              )}
                              <span className="absolute left-2 top-2 rounded-full bg-navy-900/90 px-2 py-0.5 text-[10px] font-bold text-gold-400">
                                #{item.rank} · {item.matchPercent}% Match
                              </span>
                            </Link>
                            <div className="mt-2 text-[11px] font-semibold text-slate-500">
                              {item.categoryName} · {item.availableQty} left
                            </div>
                            <Link
                              href={`/product/${item.slug}`}
                              className="mt-0.5 line-clamp-2 block text-xs font-bold text-navy-900 hover:text-gold-600"
                            >
                              {item.name}
                            </Link>
                            {item.matchReasons[0] ? (
                              <div className="mt-1 text-[10px] text-emerald-700">
                                ✓ {item.matchReasons[0]}
                              </div>
                            ) : null}
                          </div>

                          <div className="mt-2.5 space-y-2 border-t border-slate-100 pt-2">
                            <div className="flex items-baseline gap-1.5">
                              <span className="text-sm font-extrabold text-navy-900">₹{item.price}</span>
                              {item.mrp > item.price ? (
                                <span className="text-[11px] text-slate-400 line-through">
                                  ₹{item.mrp}
                                </span>
                              ) : null}
                            </div>
                            {addedIds[item.variantId] ? (
                              <Link
                                href="/cart"
                                className="block w-full rounded-lg bg-emerald-700 py-1.5 text-center text-[11px] font-bold text-white"
                              >
                                Added ✓ View Cart →
                              </Link>
                            ) : (
                              <button
                                type="button"
                                onClick={() => handleAddSingleGift(item)}
                                className="w-full rounded-lg bg-navy-900 py-1.5 text-[11px] font-bold text-gold-400 hover:bg-navy-800"
                              >
                                + Add to Cart
                              </button>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ) : null}
            </form>
          ) : (
            <div className="space-y-4">
              <div className="grid gap-4 md:grid-cols-2">
                <div>
                  <div className="mb-1.5 text-xs font-bold text-navy-900">1. Recipient</div>
                  <div className="flex flex-wrap gap-1.5">
                    {RECIPIENTS.map((r) => (
                      <button
                        key={r}
                        type="button"
                        onClick={() => setCRecipient(r)}
                        className={`rounded-full border px-3 py-1 text-xs font-semibold ${
                          cRecipient === r
                            ? 'border-gold-500 bg-navy-900 text-gold-400'
                            : 'border-slate-200 bg-slate-50 text-navy-900 hover:bg-gold-50'
                        }`}
                      >
                        {r}
                      </button>
                    ))}
                  </div>
                </div>
                <div>
                  <div className="mb-1.5 text-xs font-bold text-navy-900">2. Occasion</div>
                  <div className="flex flex-wrap gap-1.5">
                    {OCCASIONS.map((o) => (
                      <button
                        key={o}
                        type="button"
                        onClick={() => setCOccasion(o)}
                        className={`rounded-full border px-3 py-1 text-xs font-semibold ${
                          cOccasion === o
                            ? 'border-gold-500 bg-navy-900 text-gold-400'
                            : 'border-slate-200 bg-slate-50 text-navy-900 hover:bg-gold-50'
                        }`}
                      >
                        {o}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="space-y-2">
                <div className="text-xs font-bold text-navy-900">
                  3. Total Hamper Budget (Guaranteed Never Exceeded)
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {COMBO_BUDGETS.map((amt) => (
                    <button
                      key={amt}
                      type="button"
                      onClick={() => setCBudget(String(amt))}
                      className={`rounded-full border px-3 py-1 text-xs font-semibold ${
                        cBudget === String(amt)
                          ? 'border-gold-500 bg-gold-500 text-navy-950'
                          : 'border-gold-400/50 bg-white text-navy-900'
                      }`}
                    >
                      ₹{amt}
                    </button>
                  ))}
                  <input
                    type="number"
                    min={100}
                    value={cBudget}
                    onChange={(e) => setCBudget(e.target.value)}
                    placeholder="Custom ₹"
                    className="w-32 rounded-lg border border-slate-300 px-3 py-1 text-xs"
                  />
                </div>
              </div>

              {cError ? (
                <div className="rounded-lg bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700">
                  {cError}
                </div>
              ) : null}

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={cLoading}
                  onClick={() => void runComboBuilder(0)}
                  className="rounded-xl bg-gold-500 px-5 py-2.5 text-xs font-extrabold text-navy-950 shadow hover:bg-gold-400 disabled:opacity-60"
                >
                  {cLoading ? 'Curating Hamper...' : '✨ Build My Hamper →'}
                </button>
                {cMeta ? (
                  <button
                    type="button"
                    disabled={cLoading}
                    onClick={() => void runComboBuilder(cSeed + 1)}
                    className="rounded-xl border border-navy-900 bg-white px-4 py-2.5 text-xs font-bold text-navy-900 hover:bg-slate-50"
                  >
                    🎲 Surprise Me (Try Another)
                  </button>
                ) : null}
              </div>

              {cMeta ? (
                <div className="space-y-4 border-t border-slate-100 pt-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-navy-50 px-4 py-2.5 text-xs">
                    <span className="font-bold text-navy-900">{cMeta.summary}</span>
                    <span className="font-extrabold text-emerald-700">
                      Total: ₹{comboTotal} / ₹{parsedComboBudget} (Saved ₹{comboRemaining})
                    </span>
                  </div>

                  {comboItems.length === 0 ? (
                    <p className="text-xs text-slate-500">
                      No in-stock combination fits ₹{parsedComboBudget}. Increase budget or tap Surprise Me.
                    </p>
                  ) : (
                    <>
                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                        {comboItems.map((it) => (
                          <div
                            key={it.variantId}
                            className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white p-2.5"
                          >
                            <div className="h-14 w-14 shrink-0 overflow-hidden rounded-lg bg-navy-50">
                              {it.imageUrl ? (
                                <img
                                  src={it.imageUrl}
                                  alt={it.name}
                                  className="h-full w-full object-cover"
                                />
                              ) : null}
                            </div>
                            <div className="min-w-0 flex-1">
                              <Link
                                href={`/product/${it.slug}`}
                                className="line-clamp-1 text-xs font-bold text-navy-900 hover:underline"
                              >
                                {it.name}
                              </Link>
                              <div className="text-[11px] font-extrabold text-gold-700">₹{it.price}</div>
                              <div className="truncate text-[10px] text-slate-500">{it.fitReason}</div>
                            </div>
                            <button
                              type="button"
                              onClick={() =>
                                setComboItems((prev) =>
                                  prev.filter((row) => row.variantId !== it.variantId),
                                )
                              }
                              className="rounded-lg bg-rose-50 px-2 py-1 text-[10px] font-bold text-rose-700 hover:bg-rose-100"
                            >
                              Remove
                            </button>
                          </div>
                        ))}
                      </div>

                      {eligibleAddOns.length > 0 ? (
                        <div className="space-y-1.5">
                          <div className="text-[11px] font-bold text-slate-600">
                            Add More Within Remaining ₹{comboRemaining} Budget:
                          </div>
                          <div className="flex flex-wrap gap-2">
                            {eligibleAddOns.slice(0, 6).map((addon) => (
                              <button
                                key={addon.variantId}
                                type="button"
                                onClick={() => setComboItems((prev) => [...prev, addon])}
                                className="rounded-full border border-gold-400 bg-gold-50 px-3 py-1 text-xs font-semibold text-navy-900 hover:bg-gold-100"
                              >
                                + {addon.name} (₹{addon.price})
                              </button>
                            ))}
                          </div>
                        </div>
                      ) : null}

                      <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                        <button
                          type="button"
                          onClick={handleAddCompleteHamper}
                          className="rounded-xl bg-navy-900 px-6 py-2.5 text-xs font-extrabold text-gold-400 hover:bg-navy-800"
                        >
                          Add Complete Hamper ({comboItems.length} items · ₹{comboTotal}) to Cart →
                        </button>
                        {comboAddedToCart ? (
                          <Link
                            href="/cart"
                            className="text-xs font-extrabold text-emerald-700 underline"
                          >
                            Hamper added! Go to Cart →
                          </Link>
                        ) : null}
                      </div>
                    </>
                  )}
                </div>
              ) : null}
            </div>
          )}
        </div>
      ) : null}
    </section>
  );
}
