'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { BrandLogo, StatusBadge } from '@gso/ui';
import { PaginationBar } from '../../components/PaginationBar';
import {
  AdminCatalogBulkPanel,
  type BulkGstSlabItem,
} from '../../components/AdminCatalogBulkPanel';
import {
  AdminCategoryManager,
  type ManagedCategoryItem,
} from '../../components/AdminCategoryManager';
import {
  AdminProductEditModal,
  type EditableProductItem,
} from '../../components/AdminProductEditModal';
import {
  BarcodePrintModal,
  type PrintableVariantItem,
} from '../../components/BarcodePrintModal';
import { QuickAddProductPanel } from '../../components/QuickAddProductPanel';
import { apiFetch, apiFetchBlob } from '../../lib/api';
import { useAdminAuthStore } from '../../stores/auth-store';

interface ProductItem extends EditableProductItem {
  category: {
    id: string;
    name: string;
    slug?: string;
    parentId?: string | null;
    parent?: { id: string; name: string; slug?: string } | null;
  };
  gstSlab: { id: string; name: string; ratePercent: string };
  images: Array<{ url: string }>;
  variants: Array<{
    id: string;
    sku: string;
    variantName: string;
    sellingPrice: string;
    purchasePrice: string;
    mrp?: string;
    discountPrice?: string | null;
    barcodes: Array<{ barcode: string }>;
    inventoryBalances?: Array<{ availableQty: string | number }>;
  }>;
}

type CatalogTab = 'quick' | 'products' | 'bulk' | 'categories';

function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Failed to read file'));
    reader.readAsDataURL(file);
  });
}

export default function AdminCatalogPage() {
  const user = useAdminAuthStore((s) => s.user);
  const labelIframeRef = useRef<HTMLIFrameElement>(null);

  const [tab, setTab] = useState<CatalogTab>('products');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [totalProducts, setTotalProducts] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [categories, setCategories] = useState<ManagedCategoryItem[]>([]);
  const [gstSlabs, setGstSlabs] = useState<BulkGstSlabItem[]>([]);
  const [products, setProducts] = useState<ProductItem[]>([]);

  // Catalog Filters
  const [search, setSearch] = useState('');
  const [filterMainCatId, setFilterMainCatId] = useState('');
  const [filterSubCatId, setFilterSubCatId] = useState('');

  // Feedback & Label Preview
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [labelCopies, setLabelCopies] = useState(3);
  const [labelPdfUrl, setLabelPdfUrl] = useState<string | null>(null);
  const [printingLabels, setPrintingLabels] = useState(false);
  const [printVariantsModal, setPrintVariantsModal] = useState<PrintableVariantItem[] | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [editingProduct, setEditingProduct] = useState<ProductItem | null>(null);

  // Create Product Form (with Main -> Subcategory & Opening Stock)
  const [name, setName] = useState('');
  const [mainCategoryId, setMainCategoryId] = useState('');
  const [subCategoryId, setSubCategoryId] = useState('');
  const [gstSlabId, setGstSlabId] = useState('');
  const [purchasePrice, setPurchasePrice] = useState('250');
  const [mrp, setMrp] = useState('599');
  const [sellingPrice, setSellingPrice] = useState('499');
  const [discountPrice, setDiscountPrice] = useState('');
  const [openingStock, setOpeningStock] = useState('10');
  const [color, setColor] = useState('');
  const [size, setSize] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [isCustomizable, setIsCustomizable] = useState(false);

  const mainCategories = categories.filter((c) => !c.parentId && c.slug !== 'test');
  const subCategoriesForCreate = categories.filter((c) => c.parentId === mainCategoryId);
  const subCategoriesForFilter = categories.filter((c) => c.parentId === filterMainCatId);

  async function loadCatalog() {
    setError(null);
    const activeCatFilter = filterSubCatId || filterMainCatId;
    const params = new URLSearchParams({
      page: String(page),
      limit: String(pageSize),
    });
    if (search.trim()) params.set('search', search.trim());
    if (activeCatFilter) params.set('categoryId', activeCatFilter);

    const [catRes, slabRes, prodRes] = await Promise.all([
      apiFetch<ManagedCategoryItem[]>('/catalog/categories'),
      apiFetch<BulkGstSlabItem[]>('/catalog/gst-slabs'),
      apiFetch<ProductItem[]>(`/catalog/products?${params.toString()}`),
    ]);

    if (catRes.success && catRes.data) {
      setCategories(catRes.data);
      const validMains = catRes.data.filter((c) => !c.parentId && c.slug !== 'test');
      if (!mainCategoryId && validMains[0]) {
        const defaultMain = validMains[0].id;
        setMainCategoryId(defaultMain);
        const firstSub = catRes.data.find((c) => c.parentId === defaultMain);
        if (firstSub) setSubCategoryId(firstSub.id);
      }
    }
    if (slabRes.success && slabRes.data) {
      setGstSlabs(slabRes.data);
      if (!gstSlabId && slabRes.data[0]) setGstSlabId(slabRes.data[0].id);
    }
    if (prodRes.success && prodRes.data) {
      setProducts(prodRes.data);
      setTotalProducts(prodRes.meta?.total ?? prodRes.data.length);
      setTotalPages(Math.max(1, prodRes.meta?.totalPages ?? 1));
    }
  }

  useEffect(() => {
    void loadCatalog();
  }, [search, filterMainCatId, filterSubCatId, page, pageSize]);

  async function handleProductPhotoUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploadingPhoto(true);
    setError(null);
    try {
      const dataUrl = await fileToDataUrl(file);
      const res = await apiFetch<{ url: string }>('/catalog/media/upload', {
        method: 'POST',
        body: JSON.stringify({ dataUrl, folder: 'products' }),
      });
      if (!res.success || !res.data) {
        setError(res.error?.message ?? 'Image upload failed');
        return;
      }
      setImageUrl(res.data.url);
    } catch {
      setError('Unable to read or upload product photo');
    } finally {
      setUploadingPhoto(false);
    }
  }

  async function handleCreateProduct(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setMessage(null);

    const effectiveCategoryId = subCategoryId || mainCategoryId;
    if (!effectiveCategoryId) {
      setError('Select a main category or subcategory.');
      return;
    }

    const activeBranchId = useAdminAuthStore.getState().activeBranchId;
    const stockQty = Math.max(0, Number(openingStock || 0));

    const res = await apiFetch('/catalog/products', {
      method: 'POST',
      body: JSON.stringify({
        name,
        categoryId: effectiveCategoryId,
        gstSlabId,
        ...(activeBranchId && activeBranchId !== 'ALL'
          ? { openingStockBranchId: activeBranchId }
          : {}),
        isCustomizable,
        ...(imageUrl.trim()
          ? { images: [{ url: imageUrl.trim(), isPrimary: true, sortOrder: 0 }] }
          : {}),
        variants: [
          {
            variantName: [color, size].filter(Boolean).join(' / ') || 'Standard',
            color: color || undefined,
            size: size || undefined,
            purchasePrice: Number(purchasePrice),
            mrp: Number(mrp),
            sellingPrice: Number(sellingPrice),
            discountPrice:
              discountPrice.trim() && Number(discountPrice) > 0 ? Number(discountPrice) : null,
            openingStock: stockQty,
          },
        ],
      }),
    });

    if (!res.success) {
      setError(res.error?.message ?? 'Failed to create product');
      return;
    }

    setName('');
    setColor('');
    setSize('');
    setImageUrl('');
    setDiscountPrice('');
    setMessage(
      stockQty > 0
        ? `Product created with SKU, EAN-13 barcode & ${stockQty} opening stock (live on Storefront & POS)!`
        : 'Product created with auto-generated SKU & EAN-13 barcode.',
    );
    await loadCatalog();
  }

  async function handleDownloadLabels(variantIds: string[]) {
    if (variantIds.length === 0) return;
    setError(null);
    setPrintingLabels(true);
    try {
      const result = await apiFetchBlob('/catalog/labels/pdf', {
        method: 'POST',
        body: JSON.stringify({ variantIds, copies: labelCopies }),
      });
      if (!result.ok) {
        setError(result.message);
        return;
      }
      if (labelPdfUrl) URL.revokeObjectURL(labelPdfUrl);
      setLabelPdfUrl(URL.createObjectURL(result.blob));
    } catch {
      setError('Failed to generate barcode labels PDF');
    } finally {
      setPrintingLabels(false);
    }
  }

  function closeLabelPreview() {
    if (labelPdfUrl) URL.revokeObjectURL(labelPdfUrl);
    setLabelPdfUrl(null);
  }

  async function handleDeleteProduct(product: ProductItem) {
    if (
      typeof window !== 'undefined' &&
      !window.confirm(
        `Delete "${product.name}"? It will be removed from Catalog, Storefront, Mobile App & POS immediately.`,
      )
    ) {
      return;
    }

    setError(null);
    setMessage(null);
    setDeletingId(product.id);
    try {
      const res = await apiFetch<{ deleted: boolean }>(`/catalog/products/${product.id}`, {
        method: 'DELETE',
      });
      if (!res.success) {
        setError(res.error?.message ?? 'Failed to delete product');
        return;
      }
      setMessage(`Deleted "${product.name}" from Catalog, Storefront & POS.`);
      await loadCatalog();
    } finally {
      setDeletingId(null);
    }
  }

  return (
    <main className="mx-auto max-w-6xl px-4 py-8">
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-5">
        <BrandLogo subtitle="Product, Bulk Import & Category Catalog" />
        <div className="flex flex-wrap items-center gap-2">
          {(['quick', 'products', 'bulk', 'categories'] as const).map((t) => {
            const labels: Record<CatalogTab, string> = {
              quick: 'Quick Add & Print',
              products: 'Products & Add Item',
              bulk: 'Bulk Add & Excel/CSV',
              categories: `Categories (${categories.filter((c) => c.slug !== 'test').length})`,
            };
            return (
              <button
                key={t}
                type="button"
                onClick={() => setTab(t)}
                className={`rounded-lg px-3.5 py-2 text-xs font-bold transition ${
                  tab === t
                    ? 'bg-navy-900 text-gold-400 shadow-sm'
                    : 'border border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                {labels[t]}
              </button>
            );
          })}
          <Link
            href="/"
            className="ml-2 text-sm font-medium text-navy-900 hover:text-gold-600 hover:underline"
          >
            ← Dashboard
          </Link>
        </div>
      </header>

      {error ? (
        <div className="mt-4 rounded-lg bg-rose-50 p-3 text-sm text-rose-700">{error}</div>
      ) : null}
      {message ? (
        <div className="mt-4 rounded-lg bg-emerald-50 p-3 text-sm text-emerald-700">{message}</div>
      ) : null}

      {tab === 'quick' ? (
        <QuickAddProductPanel
          categories={categories}
          gstSlabs={gstSlabs}
          disabled={!user}
          onCreated={loadCatalog}
        />
      ) : null}

      {tab === 'products' ? (
        <div className="mt-6 grid gap-6 lg:grid-cols-3">
          {/* Left: Single Product Form with Main -> Subcategory & Opening Stock */}
          <form
            onSubmit={handleCreateProduct}
            className="h-fit space-y-3 rounded-xl bg-white p-6 shadow-sm ring-1 ring-slate-200"
          >
            <h2 className="text-base font-bold text-slate-900">New Gift Product</h2>
            {!user ? (
              <p className="text-xs text-amber-700">Sign in to create or edit catalog items.</p>
            ) : null}

            <input
              type="text"
              required
              placeholder="Product Name (e.g. Velvet Rose Hamper)"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />

            <div>
              <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                1. Main Category (Department / Occasion)
              </label>
              <select
                value={mainCategoryId}
                onChange={(e) => {
                  const nextMain = e.target.value;
                  setMainCategoryId(nextMain);
                  const firstChild = categories.find((c) => c.parentId === nextMain);
                  setSubCategoryId(firstChild?.id ?? '');
                }}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              >
                {mainCategories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                2. Subcategory ({subCategoriesForCreate.length} available)
              </label>
              <select
                value={subCategoryId}
                onChange={(e) => setSubCategoryId(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              >
                <option value="">
                  Direct under {mainCategories.find((c) => c.id === mainCategoryId)?.name ?? 'Main'}
                </option>
                {subCategoriesForCreate.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-semibold text-slate-600">GST Slab</label>
              <select
                value={gstSlabId}
                onChange={(e) => setGstSlabId(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              >
                {gstSlabs.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} (HSN {s.hsnCode})
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                placeholder="Color"
                value={color}
                onChange={(e) => setColor(e.target.value)}
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
              <input
                type="text"
                placeholder="Size"
                value={size}
                onChange={(e) => setSize(e.target.value)}
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="mb-0.5 block text-[10px] font-semibold text-slate-500">Buy ₹</label>
                <input
                  type="number"
                  required
                  min="0"
                  value={purchasePrice}
                  onChange={(e) => setPurchasePrice(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-0.5 block text-[10px] font-semibold text-slate-500">MRP ₹</label>
                <input
                  type="number"
                  required
                  min="0"
                  value={mrp}
                  onChange={(e) => setMrp(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-0.5 block text-[10px] font-semibold text-slate-600">Sell ₹ *</label>
                <input
                  type="number"
                  required
                  min="1"
                  value={sellingPrice}
                  onChange={(e) => setSellingPrice(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-0.5 block text-[10px] font-semibold text-slate-500">Offer Price ₹</label>
                <input
                  type="number"
                  min="0"
                  placeholder="Optional"
                  value={discountPrice}
                  onChange={(e) => setDiscountPrice(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-sm"
                />
              </div>
            </div>

            <div>
              <label className="mb-0.5 block text-[11px] font-semibold text-slate-600">
                Opening Stock Qty (Immediate Storefront &amp; POS Stock)
              </label>
              <input
                type="number"
                min="0"
                value={openingStock}
                onChange={(e) => setOpeningStock(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold"
              />
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                Product Photo (Optional)
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  placeholder="Paste URL or upload →"
                  value={imageUrl}
                  onChange={(e) => setImageUrl(e.target.value)}
                  className="flex-1 rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                />
                <label className="cursor-pointer rounded-lg border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-navy-900 hover:bg-slate-100">
                  {uploadingPhoto ? '...' : 'Upload'}
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    disabled={!user || uploadingPhoto}
                    onChange={(e) => void handleProductPhotoUpload(e)}
                    className="hidden"
                  />
                </label>
              </div>
            </div>

            <label className="flex items-center gap-2 text-xs text-slate-700">
              <input
                type="checkbox"
                checked={isCustomizable}
                onChange={(e) => setIsCustomizable(e.target.checked)}
              />
              Supports Gift Personalisation (message / photo / custom name)
            </label>

            <button
              type="submit"
              disabled={!user}
              className="w-full rounded-lg bg-navy-900 px-4 py-2 text-sm font-semibold text-gold-400 ring-1 ring-gold-500/50 hover:bg-navy-800 disabled:opacity-50"
            >
              Create Product
            </button>
          </form>

          {/* Right: Filterable Catalog List */}
          <div className="rounded-xl bg-white p-6 shadow-sm ring-1 ring-slate-200 lg:col-span-2">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-base font-bold text-slate-900">Catalog ({totalProducts})</h2>
              <div className="flex flex-wrap items-center gap-2">
                <label className="flex items-center gap-1.5 text-xs text-slate-600">
                  Copies:
                  <select
                    value={labelCopies}
                    onChange={(e) => setLabelCopies(Number(e.target.value))}
                    className="rounded-lg border border-slate-300 px-2 py-1 text-xs"
                  >
                    {[1, 3, 6, 12, 24].map((n) => (
                      <option key={n} value={n}>
                        {n}
                      </option>
                    ))}
                  </select>
                </label>
                {products.length > 0 ? (
                  <button
                    type="button"
                    disabled={!user || printingLabels}
                    onClick={() =>
                      void handleDownloadLabels(products.flatMap((p) => p.variants.map((v) => v.id)))
                    }
                    className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                  >
                    {printingLabels ? 'Generating...' : 'Print All Labels'}
                  </button>
                ) : null}
              </div>
            </div>

            {/* Search + Main Category + Subcategory Filter Bar */}
            <div className="mb-4 grid gap-2 sm:grid-cols-3">
              <input
                type="search"
                placeholder="Search name, SKU, barcode..."
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
              />
              <select
                value={filterMainCatId}
                onChange={(e) => {
                  setFilterMainCatId(e.target.value);
                  setFilterSubCatId('');
                  setPage(1);
                }}
                className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
              >
                <option value="">All Main Categories</option>
                {mainCategories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
              <select
                value={filterSubCatId}
                disabled={!filterMainCatId || subCategoriesForFilter.length === 0}
                onChange={(e) => {
                  setFilterSubCatId(e.target.value);
                  setPage(1);
                }}
                className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs disabled:bg-slate-50 disabled:text-slate-400"
              >
                <option value="">
                  {filterMainCatId ? 'All Subcategories' : 'Pick main category first'}
                </option>
                {subCategoriesForFilter.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="divide-y divide-slate-100">
              {products.map((p) => {
                const availQty = p.variants.reduce(
                  (sum, v) =>
                    sum + (v.inventoryBalances ?? []).reduce((s, b) => s + Number(b.availableQty), 0),
                  0,
                );
                const catPath = p.category.parent
                  ? `${p.category.parent.name} › ${p.category.name}`
                  : p.category.name;
                return (
                  <div key={p.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                    <div className="flex items-start gap-3">
                      {p.images[0]?.url ? (
                        <img
                          src={p.images[0].url}
                          alt={p.name}
                          className="h-12 w-12 shrink-0 rounded-lg border border-slate-200 object-cover"
                        />
                      ) : (
                        <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-[10px] font-semibold text-slate-400">
                          No Photo
                        </div>
                      )}
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-semibold text-slate-900">{p.name}</span>
                          <StatusBadge
                            label={availQty > 0 ? `${availQty} in stock` : 'Out of stock'}
                            tone={availQty > 0 ? 'success' : 'danger'}
                          />
                          {p.isCustomizable ? <StatusBadge label="Personalised" tone="brand" /> : null}
                          {p.status !== 'ACTIVE' ? (
                            <StatusBadge label={p.status} tone="warning" />
                          ) : null}
                        </div>
                        <div className="text-xs text-slate-500">
                          {catPath} · {p.gstSlab.name}
                        </div>
                        {p.variants.map((v) => (
                          <div key={v.id} className="mt-1 text-xs text-slate-600">
                            SKU: <span className="font-mono">{v.sku}</span> · Barcode:{' '}
                            <span className="font-mono">{v.barcodes[0]?.barcode ?? '—'}</span> · Sell: ₹
                            {v.discountPrice ?? v.sellingPrice}
                          </div>
                        ))}
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      {availQty <= 0 && p.variants[0] ? (
                        <Link
                          href={`/inventory?variantId=${encodeURIComponent(p.variants[0].id)}`}
                          className="rounded border border-gold-400 bg-gold-50 px-2.5 py-1 text-xs font-semibold text-navy-900 hover:bg-gold-100"
                        >
                          Restock →
                        </Link>
                      ) : null}
                      <button
                        type="button"
                        disabled={!user}
                        onClick={() => setEditingProduct(p)}
                        className="rounded border border-slate-300 px-2.5 py-1 text-xs font-medium text-navy-900 hover:bg-slate-50 disabled:opacity-50"
                      >
                        Edit
                      </button>
                      {p.variants[0] ? (
                        <button
                          type="button"
                          disabled={!user || printingLabels}
                          onClick={() =>
                            setPrintVariantsModal(
                              p.variants.map((v) => ({
                                variantId: v.id,
                                productName: p.name,
                                variantName: v.variantName,
                                sku: v.sku,
                                barcode: v.barcodes[0]?.barcode ?? v.sku,
                                sellingPrice: Number(v.discountPrice ?? v.sellingPrice),
                                mrp: v.mrp ? Number(v.mrp) : undefined,
                                stockQty:
                                  v.inventoryBalances?.reduce(
                                    (s, b) => s + Number(b.availableQty),
                                    0,
                                  ) ?? 0,
                              })),
                            )
                          }
                          className="rounded border border-slate-300 px-2.5 py-1 text-xs font-medium hover:bg-slate-50 disabled:opacity-50"
                        >
                          Print / Reprint
                        </button>
                      ) : null}
                      <button
                        type="button"
                        disabled={!user || deletingId === p.id}
                        onClick={() => void handleDeleteProduct(p)}
                        className="rounded border border-rose-200 bg-rose-50 px-2.5 py-1 text-xs font-semibold text-rose-700 hover:bg-rose-100 disabled:opacity-50"
                      >
                        {deletingId === p.id ? 'Deleting...' : 'Delete'}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
            <PaginationBar
              page={page}
              pageSize={pageSize}
              total={totalProducts}
              totalPages={totalPages}
              itemLabel="products"
              pageSizeOptions={[10, 20, 50]}
              onPageChange={setPage}
              onPageSizeChange={(next) => {
                setPageSize(next);
                setPage(1);
              }}
            />
          </div>
        </div>
      ) : null}

      {tab === 'bulk' ? (
        <AdminCatalogBulkPanel
          categories={categories}
          gstSlabs={gstSlabs}
          disabled={!user}
          onSuccess={async (msg) => {
            setMessage(msg);
            await loadCatalog();
          }}
          onError={(msg) => setError(msg || null)}
        />
      ) : null}

      {tab === 'categories' ? (
        <AdminCategoryManager
          categories={categories}
          disabled={!user}
          onChanged={async (msg) => {
            setMessage(msg);
            await loadCatalog();
          }}
          onError={(msg) => setError(msg || null)}
        />
      ) : null}

      {editingProduct ? (
        <AdminProductEditModal
          product={editingProduct}
          categories={categories}
          onClose={() => setEditingProduct(null)}
          onSaved={async (msg) => {
            setMessage(msg);
            await loadCatalog();
          }}
          onError={(msg) => setError(msg || null)}
        />
      ) : null}

      {printVariantsModal ? (
        <BarcodePrintModal
          variants={printVariantsModal}
          defaultCopiesMode="ONE"
          onClose={() => setPrintVariantsModal(null)}
        />
      ) : null}

      {labelPdfUrl ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4">
          <div className="flex h-[85vh] w-full max-w-4xl flex-col rounded-2xl bg-white p-4 shadow-xl">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3">
              <h3 className="text-base font-bold text-slate-900">
                Barcode Labels Preview ({labelCopies} {labelCopies === 1 ? 'copy' : 'copies'} per variant)
              </h3>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => labelIframeRef.current?.contentWindow?.print()}
                  className="rounded-lg bg-navy-900 px-3.5 py-1.5 text-xs font-semibold text-gold-400 hover:bg-navy-800"
                >
                  Print Now
                </button>
                <a
                  href={labelPdfUrl}
                  download="barcode-labels.pdf"
                  className="rounded-lg border border-slate-300 px-3.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Download PDF
                </a>
                <button
                  type="button"
                  onClick={closeLabelPreview}
                  className="rounded-lg bg-slate-100 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-200"
                >
                  Close
                </button>
              </div>
            </div>
            <iframe
              ref={labelIframeRef}
              src={labelPdfUrl}
              title="Barcode Labels PDF Preview"
              className="h-full w-full rounded-lg border border-slate-200"
            />
          </div>
        </div>
      ) : null}
    </main>
  );
}
