'use client';

import { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { StatusBadge } from '@gso/ui';
import {
  CategoryHoverDropdown,
  type HoverCategoryItem,
} from '../../components/CategoryHoverDropdown';
import { StorefrontNavbar } from '../../components/StorefrontNavbar';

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
    sellingPrice: string;
    discountPrice: string | null;
    mrp: string;
    inventoryBalances?: Array<{ availableQty: string }>;
  }>;
}

/** Calculates total available stock across all variants and branches for a product. */
function getProductAvailableQty(product: ShopProduct): number {
  return product.variants.reduce(
    (sum, variant) =>
      sum +
      (variant.inventoryBalances ?? []).reduce((s, b) => s + Number(b.availableQty), 0),
    0,
  );
}

function ShopContent() {
  const searchParams = useSearchParams();
  const initialCategoryId = searchParams.get('categoryId') ?? '';
  const initialSearch = searchParams.get('search') ?? '';
  const [products, setProducts] = useState<ShopProduct[]>([]);
  const [categories, setCategories] = useState<HoverCategoryItem[]>([]);
  const [search, setSearch] = useState(initialSearch);
  const [categoryId, setCategoryId] = useState(initialCategoryId);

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
    const params = new URLSearchParams();
    params.set('status', 'ACTIVE');
    if (search) params.set('search', search);
    if (categoryId) params.set('categoryId', categoryId);
    fetch(`${API_BASE}/catalog/products?${params.toString()}`)
      .then((r) => r.json())
      .then((j: { success: boolean; data?: ShopProduct[] }) => {
        if (j.success && j.data) setProducts(j.data);
      })
      .catch(() => undefined);
  }, [search, categoryId]);

  return (
    <>
      <StorefrontNavbar subtitle="Shop Gifts" />
      <main className="mx-auto max-w-6xl px-4 py-6">

      <div className="mt-6 flex flex-wrap gap-3">
        <input
          type="search"
          placeholder="Search birthday gifts, teddy bears, hampers..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="w-full rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm sm:flex-1"
        />
        <CategoryHoverDropdown
          categories={categories}
          value={categoryId}
          onChange={setCategoryId}
        />
      </div>

      {products.length === 0 ? (
        <div className="mt-8 rounded-2xl bg-white p-10 text-center text-sm text-slate-500 ring-1 ring-slate-200">
          No active products match your filters yet.
        </div>
      ) : (
        <div className="mt-6 grid grid-cols-1 gap-5 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
          {[...products]
            .sort((a, b) => {
              const aStocked = getProductAvailableQty(a) > 0 ? 1 : 0;
              const bStocked = getProductAvailableQty(b) > 0 ? 1 : 0;
              return bStocked - aStocked;
            })
            .map((p) => {
              const v = p.variants[0];
              const price = v?.discountPrice ?? v?.sellingPrice ?? '0';
              const availableQty = getProductAvailableQty(p);
            return (
              <Link
                key={p.id}
                href={`/product/${p.slug}`}
                className="group rounded-2xl bg-white p-4 shadow-sm ring-1 ring-navy-100 transition hover:ring-gold-500"
              >
                <div className="flex h-44 items-center justify-center rounded-xl bg-navy-50 text-xs text-navy-700 overflow-hidden">
                  {p.images[0]?.url ? (
                    <img src={p.images[0].url} alt={p.name} className="h-full w-full object-cover" />
                  ) : (
                    'Gift Image'
                  )}
                </div>
                <div className="mt-3">
                  <div className="text-xs text-slate-500">{p.category.name}</div>
                  <h2 className="mt-0.5 font-semibold text-navy-900 group-hover:text-gold-600">
                    {p.name}
                  </h2>
                  <div className="mt-2 flex flex-wrap items-center justify-between gap-1">
                    <span className="text-base font-bold text-navy-900">₹{price}</span>
                    <div className="flex items-center gap-1">
                      <StatusBadge
                        label={availableQty > 0 ? 'In Stock' : 'Out of Stock'}
                        tone={availableQty > 0 ? 'success' : 'danger'}
                      />
                      {p.isCustomizable ? <StatusBadge label="Customisable" tone="brand" /> : null}
                    </div>
                  </div>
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
    <Suspense fallback={<main className="mx-auto max-w-6xl px-4 py-8 text-sm text-slate-500">Loading gift shop...</main>}>
      <ShopContent />
    </Suspense>
  );
}
