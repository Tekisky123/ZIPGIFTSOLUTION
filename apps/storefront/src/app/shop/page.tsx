'use client';

import { Suspense, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import type { HoverCategoryItem } from '../../components/CategoryHoverDropdown';
import { StorefrontNavbar } from '../../components/StorefrontNavbar';
import { WebCategoryPicker } from '../../components/WebCategoryPicker';
import { useCartStore } from '../../stores/cart-store';

const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000/api/v1';

interface ShopProduct {
  id: string;
  name: string;
  slug: string;
  isCustomizable: boolean;
  category: { id: string; name: string };
  images: Array<{ url: string }>;
  variants: Array<{
    id: string;
    variantName?: string;
    sellingPrice: string;
    discountPrice: string | null;
    mrp: string;
    inventoryBalances?: Array<{ availableQty: string }>;
  }>;
}

function resolveShopMediaUrl(raw?: string | null): string | null {
  const trimmed = raw?.trim();
  if (!trimmed) return null;
  const apiOrigin = API_BASE.replace(/\/api\/v1$/, '');
  if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) {
    if (
      trimmed.startsWith('http://localhost:4000') ||
      trimmed.startsWith('http://127.0.0.1:4000')
    ) {
      return trimmed.replace(/^http:\/\/(?:localhost|127\.0\.0\.1):4000/, apiOrigin);
    }
    return trimmed;
  }
  return `${apiOrigin}${trimmed.startsWith('/') ? '' : '/'}${trimmed}`;
}

function getProductAvailableQty(product: ShopProduct): number {
  return product.variants.reduce(
    (sum, variant) =>
      sum +
      (variant.inventoryBalances ?? []).reduce((s, b) => s + Number(b.availableQty), 0),
    0,
  );
}

function ShopCardMedia({
  imageUrl,
  name,
  categoryName,
  discountPct,
  isCustomizable,
  availableQty,
}: {
  imageUrl: string | null;
  name: string;
  categoryName: string;
  discountPct: number;
  isCustomizable: boolean;
  availableQty: number;
}) {
  const [failed, setFailed] = useState(false);

  return (
    <div className="relative aspect-[4/3] w-full overflow-hidden bg-gradient-to-br from-navy-900 via-[#102648] to-[#1a3a6b]">
      {imageUrl && !failed ? (
        <img
          src={imageUrl}
          alt={name}
          onError={() => setFailed(true)}
          className="h-full w-full object-cover transition duration-500 group-hover:scale-105"
        />
      ) : (
        <div className="flex h-full w-full flex-col items-center justify-center p-4 text-center">
          <div className="flex h-11 w-11 items-center justify-center rounded-2xl border border-gold-400/50 bg-gold-500/15 text-xl shadow-inner">
            🎁
          </div>
          <span className="mt-2 line-clamp-1 text-xs font-extrabold tracking-wide text-gold-300">
            {categoryName}
          </span>
        </div>
      )}

      {/* Top Badges */}
      <div className="pointer-events-none absolute left-2.5 right-2.5 top-2.5 flex items-start justify-between gap-2">
        <div className="flex flex-col items-start gap-1">
          {discountPct > 0 ? (
            <span className="rounded-full bg-gold-500 px-2.5 py-0.5 text-[10px] font-black uppercase tracking-wide text-navy-950 shadow">
              {discountPct}% OFF
            </span>
          ) : null}
          {isCustomizable ? (
            <span className="rounded-full border border-gold-400/50 bg-navy-950/85 px-2.5 py-0.5 text-[10px] font-bold text-gold-300 backdrop-blur-sm">
              Personalised
            </span>
          ) : null}
        </div>
        <span
          className={`rounded-full px-2.5 py-0.5 text-[10px] font-extrabold shadow-sm backdrop-blur-sm ${
            availableQty > 0
              ? 'bg-emerald-50/95 text-emerald-800 ring-1 ring-emerald-300'
              : 'bg-rose-50/95 text-rose-700 ring-1 ring-rose-300'
          }`}
        >
          {availableQty > 0 ? `In Stock (${availableQty})` : 'Out of Stock'}
        </span>
      </div>
    </div>
  );
}

function ShopContent() {
  const searchParams = useSearchParams();
  const addItem = useCartStore((s) => s.addItem);

  const initialCategoryId = searchParams.get('categoryId') ?? '';
  const initialSearch = searchParams.get('search') ?? '';

  const [products, setProducts] = useState<ShopProduct[]>([]);
  const [categories, setCategories] = useState<HoverCategoryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState(initialSearch);
  const [categoryId, setCategoryId] = useState(initialCategoryId);
  const [priceFilter, setPriceFilter] = useState<'all' | 'u500' | '500to1k' | '1kplus'>('all');
  const [inStockOnly, setInStockOnly] = useState(false);
  const [customOnly, setCustomOnly] = useState(false);
  const [sortBy, setSortBy] = useState<'featured' | 'price-asc' | 'price-desc' | 'discount'>(
    'featured',
  );
  const [addedIds, setAddedIds] = useState<Record<string, boolean>>({});

  useEffect(() => {
    setCategoryId(initialCategoryId);
  }, [initialCategoryId]);

  useEffect(() => {
    setSearch(initialSearch);
  }, [initialSearch]);

  useEffect(() => {
    fetch(`${API_BASE}/catalog/categories`)
      .then((r) => r.json())
      .then((j: { success: boolean; data?: HoverCategoryItem[] }) => {
        if (j.success && j.data) setCategories(j.data);
      })
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    setLoading(true);
    const params = new URLSearchParams();
    params.set('status', 'ACTIVE');
    params.set('limit', '60');
    if (search) params.set('search', search);
    if (categoryId) params.set('categoryId', categoryId);
    fetch(`${API_BASE}/catalog/products?${params.toString()}`)
      .then((r) => r.json())
      .then((j: { success: boolean; data?: ShopProduct[] }) => {
        if (j.success && j.data) setProducts(j.data);
      })
      .catch(() => undefined)
      .finally(() => setLoading(false));
  }, [search, categoryId]);

  const visibleProducts = useMemo(() => {
    return [...products]
      .filter((p) => {
        const v = p.variants[0];
        const numPrice = Number(v?.discountPrice ?? v?.sellingPrice ?? 0);
        const avail = getProductAvailableQty(p);
        if (inStockOnly && avail <= 0) return false;
        if (customOnly && !p.isCustomizable) return false;
        if (priceFilter === 'u500' && numPrice >= 500) return false;
        if (priceFilter === '500to1k' && (numPrice < 500 || numPrice > 1000)) return false;
        if (priceFilter === '1kplus' && numPrice < 1000) return false;
        return true;
      })
      .sort((a, b) => {
        const va = a.variants[0];
        const vb = b.variants[0];
        const aPrice = Number(va?.discountPrice ?? va?.sellingPrice ?? 0);
        const bPrice = Number(vb?.discountPrice ?? vb?.sellingPrice ?? 0);
        if (sortBy === 'price-asc') return aPrice - bPrice;
        if (sortBy === 'price-desc') return bPrice - aPrice;
        if (sortBy === 'discount') {
          const aMrp = Number(va?.mrp ?? aPrice);
          const bMrp = Number(vb?.mrp ?? bPrice);
          const aDisc = aMrp > aPrice ? (aMrp - aPrice) / aMrp : 0;
          const bDisc = bMrp > bPrice ? (bMrp - bPrice) / bMrp : 0;
          return bDisc - aDisc;
        }
        const aStocked = getProductAvailableQty(a) > 0 ? 1 : 0;
        const bStocked = getProductAvailableQty(b) > 0 ? 1 : 0;
        return bStocked - aStocked;
      });
  }, [products, inStockOnly, customOnly, priceFilter, sortBy]);

  const hasActiveFilters =
    Boolean(search.trim()) ||
    Boolean(categoryId) ||
    priceFilter !== 'all' ||
    inStockOnly ||
    customOnly;

  function resetAllFilters() {
    setSearch('');
    setCategoryId('');
    setPriceFilter('all');
    setInStockOnly(false);
    setCustomOnly(false);
    setSortBy('featured');
  }

  function handleQuickAdd(product: ShopProduct, e: React.MouseEvent) {
    e.preventDefault();
    e.stopPropagation();
    const v = product.variants[0];
    if (!v) return;
    addItem({
      variantId: v.id,
      productName: product.name,
      variantName: v.variantName ?? 'Standard',
      unitPrice: Number(v.discountPrice ?? v.sellingPrice),
      quantity: 1,
      giftWrapRequired: false,
      customPhotoUrl: resolveShopMediaUrl(product.images[0]?.url) ?? undefined,
    });
    setAddedIds((prev) => ({ ...prev, [v.id]: true }));
    window.setTimeout(() => {
      setAddedIds((prev) => ({ ...prev, [v.id]: false }));
    }, 1800);
  }

  return (
    <>
      <StorefrontNavbar subtitle="Shop Gifts" />
      <main className="mx-auto max-w-6xl px-4 py-6 pb-24">
        {/* Clean Unified Category & Filter Card */}
        <section className="space-y-3 rounded-2xl border border-navy-100 bg-white p-4 shadow-sm">
          <div className="grid gap-3 md:grid-cols-12 md:items-start">
            <div className="md:col-span-6">
              <WebCategoryPicker
                categories={categories}
                value={categoryId}
                onChange={setCategoryId}
              />
            </div>
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center md:col-span-6">
              <input
                type="search"
                placeholder="Filter gifts by keyword (watch, teddy, frame...)"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="min-h-[54px] min-w-0 flex-1 rounded-xl border border-slate-300 bg-slate-50/70 px-3.5 py-2.5 text-xs text-navy-900 placeholder:text-slate-400 focus:border-gold-500 focus:bg-white focus:outline-none"
              />
              <select
                value={sortBy}
                onChange={(e) =>
                  setSortBy(e.target.value as 'featured' | 'price-asc' | 'price-desc' | 'discount')
                }
                aria-label="Sort gifts"
                className="min-h-[54px] rounded-xl border border-slate-300 bg-slate-50/70 px-3 py-2.5 text-xs font-bold text-navy-900 focus:border-gold-500 focus:outline-none"
              >
                <option value="featured">Sort: Featured</option>
                <option value="price-asc">Price: Low to High</option>
                <option value="price-desc">Price: High to Low</option>
                <option value="discount">Biggest Discount</option>
              </select>
            </div>
          </div>

          {/* Filter Pills + Results Count */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3 text-xs">
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { id: 'all', label: 'All Prices' },
                  { id: 'u500', label: 'Under ₹500' },
                  { id: '500to1k', label: '₹500–₹1,000' },
                  { id: '1kplus', label: '₹1,000+' },
                ] as const
              ).map((pf) => (
                <button
                  key={pf.id}
                  type="button"
                  onClick={() => setPriceFilter(pf.id)}
                  className={`rounded-full border px-3 py-1 font-bold transition ${
                    priceFilter === pf.id
                      ? 'border-gold-500 bg-navy-900 text-gold-400'
                      : 'border-slate-200 bg-slate-50 text-navy-900 hover:bg-gold-50'
                  }`}
                >
                  {pf.label}
                </button>
              ))}
              <button
                type="button"
                onClick={() => setInStockOnly((v) => !v)}
                className={`rounded-full border px-3 py-1 font-bold transition ${
                  inStockOnly
                    ? 'border-emerald-500 bg-emerald-50 text-emerald-800'
                    : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                }`}
              >
                {inStockOnly ? '✓ In Stock Only' : 'In Stock Only'}
              </button>
              <button
                type="button"
                onClick={() => setCustomOnly((v) => !v)}
                className={`rounded-full border px-3 py-1 font-bold transition ${
                  customOnly
                    ? 'border-gold-500 bg-gold-50 text-navy-900'
                    : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                }`}
              >
                {customOnly ? '✓ Customisable' : 'Customisable'}
              </button>
            </div>

            <div className="flex items-center gap-3 text-[11px] font-semibold text-slate-500">
              <span>
                {loading
                  ? 'Loading gifts...'
                  : `Showing ${visibleProducts.length} ${visibleProducts.length === 1 ? 'gift' : 'gifts'}`}
              </span>
              {hasActiveFilters ? (
                <button
                  type="button"
                  onClick={resetAllFilters}
                  className="font-bold text-rose-600 hover:underline"
                >
                  Clear All
                </button>
              ) : null}
            </div>
          </div>
        </section>

        {/* Product Grid */}
        {loading ? (
          <div className="mt-6 grid grid-cols-1 gap-5 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
            {Array.from({ length: 8 }).map((_, idx) => (
              <div
                key={idx}
                className="h-72 animate-pulse rounded-2xl border border-slate-200 bg-white p-4"
              >
                <div className="aspect-[4/3] w-full rounded-xl bg-slate-100" />
                <div className="mt-3 h-3 w-20 rounded bg-slate-100" />
                <div className="mt-2 h-4 w-3/4 rounded bg-slate-100" />
                <div className="mt-5 h-7 w-full rounded bg-slate-100" />
              </div>
            ))}
          </div>
        ) : visibleProducts.length === 0 ? (
          <div className="mt-8 rounded-3xl border border-gold-400/40 bg-white p-10 text-center shadow-sm">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-navy-900 text-2xl text-gold-400">
              🎁
            </div>
            <h2 className="mt-3 text-lg font-extrabold text-navy-900">
              No Gifts Matched These Filters
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              Try clearing your filters or build a personalised hamper with our custom studio.
            </p>
            <div className="mt-5 flex flex-wrap justify-center gap-3">
              {hasActiveFilters ? (
                <button
                  type="button"
                  onClick={resetAllFilters}
                  className="rounded-xl bg-navy-900 px-5 py-2.5 text-xs font-bold text-gold-400 hover:bg-navy-800"
                >
                  Reset All Filters
                </button>
              ) : null}
              <Link
                href="/custom-hamper"
                className="rounded-xl border border-gold-500 bg-gold-50 px-5 py-2.5 text-xs font-bold text-navy-900 hover:bg-gold-100"
              >
                Open Custom Hamper Studio →
              </Link>
            </div>
          </div>
        ) : (
          <div className="mt-6 grid grid-cols-1 gap-5 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
            {visibleProducts.map((p) => {
              const v = p.variants[0];
              const price = v?.discountPrice ?? v?.sellingPrice ?? '0';
              const priceNum = Number(price);
              const mrpNum = Number(v?.mrp ?? priceNum);
              const discountPct =
                mrpNum > priceNum && priceNum > 0
                  ? Math.round(((mrpNum - priceNum) / mrpNum) * 100)
                  : 0;
              const availableQty = getProductAvailableQty(p);
              const imageUrl = resolveShopMediaUrl(p.images[0]?.url);
              const isAdded = Boolean(v && addedIds[v.id]);

              return (
                <Link
                  key={p.id}
                  href={`/product/${p.slug}`}
                  className="group flex flex-col justify-between overflow-hidden rounded-2xl border border-navy-100 bg-white shadow-sm transition duration-200 hover:-translate-y-0.5 hover:border-gold-500 hover:shadow-md"
                >
                  <div>
                    <ShopCardMedia
                      imageUrl={imageUrl}
                      name={p.name}
                      categoryName={p.category.name}
                      discountPct={discountPct}
                      isCustomizable={p.isCustomizable}
                      availableQty={availableQty}
                    />
                    <div className="p-4 pb-2">
                      <div className="truncate text-[11px] font-bold uppercase tracking-wide text-gold-700">
                        {p.category.name}
                      </div>
                      <h2 className="mt-1 line-clamp-2 min-h-[2.5rem] text-sm font-extrabold leading-snug text-navy-900 group-hover:text-gold-700">
                        {p.name}
                      </h2>
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2 border-t border-slate-100 px-4 py-3">
                    <div className="flex items-baseline gap-1.5">
                      <span className="text-base font-black text-navy-900">₹{price}</span>
                      {mrpNum > priceNum ? (
                        <span className="text-xs text-slate-400 line-through">₹{v?.mrp}</span>
                      ) : null}
                    </div>
                    {availableQty > 0 && v ? (
                      <button
                        type="button"
                        onClick={(e) => handleQuickAdd(p, e)}
                        className={`rounded-xl px-3 py-1.5 text-xs font-extrabold transition ${
                          isAdded
                            ? 'bg-emerald-700 text-white'
                            : 'bg-navy-900 text-gold-400 hover:bg-navy-800'
                        }`}
                      >
                        {isAdded ? 'Added ✓' : '+ Add'}
                      </button>
                    ) : (
                      <span className="text-xs font-bold text-slate-400">View →</span>
                    )}
                  </div>
                </Link>
              );
            })}
          </div>
        )}
      </main>
    </>
  );
}

export default function ShopPage() {
  return (
    <Suspense
      fallback={
        <main className="mx-auto max-w-6xl px-4 py-8 text-sm text-slate-500">
          Loading gift shop...
        </main>
      }
    >
      <ShopContent />
    </Suspense>
  );
}
