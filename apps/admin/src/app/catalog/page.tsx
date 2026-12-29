'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { BrandLogo } from '@gso/ui';
import { PaginationBar } from '../../components/PaginationBar';
import {
  AdminCatalogBulkPanel,
  type BulkGstSlabItem,
} from '../../components/AdminCatalogBulkPanel';
import {
  AdminCategoryManager,
  type ManagedCategoryItem,
} from '../../components/AdminCategoryManager';
import { AdminProductEditModal } from '../../components/AdminProductEditModal';
import {
  BarcodePrintModal,
  type PrintableVariantItem,
} from '../../components/BarcodePrintModal';
import { QuickAddProductPanel } from '../../components/QuickAddProductPanel';
import {
  ProductCatalogTable,
  type CatalogTableProductItem,
} from '../../components/catalog/ProductCatalogTable';
import { ProductCreateDrawer } from '../../components/catalog/ProductCreateDrawer';
import { apiFetch, apiFetchBlob } from '../../lib/api';
import { useAdminAuthStore } from '../../stores/auth-store';

type ProductItem = CatalogTableProductItem;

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
  const [createDrawerOpen, setCreateDrawerOpen] = useState(false);
  const [creatingProduct, setCreatingProduct] = useState(false);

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

    setCreatingProduct(true);
    try {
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
      setCreateDrawerOpen(false);
      setMessage(
        stockQty > 0
          ? `Product created with SKU, EAN-13 barcode & ${stockQty} opening stock (live on Storefront & POS)!`
          : 'Product created with auto-generated SKU & EAN-13 barcode.',
      );
      await loadCatalog();
    } finally {
      setCreatingProduct(false);
    }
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

  const hasActiveFilters = Boolean(search.trim() || filterMainCatId || filterSubCatId);
  const visibleCategoryCount = categories.filter((c) => c.slug !== 'test').length;

  function resetFilters() {
    setSearch('');
    setFilterMainCatId('');
    setFilterSubCatId('');
    setPage(1);
  }

  return (
    <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:py-8">
      <header className="flex flex-col gap-4 border-b border-slate-200 pb-5 lg:flex-row lg:items-center lg:justify-between">
        <BrandLogo subtitle="Product, Bulk Import & Category Catalog" />
        <nav
          aria-label="Catalog sections"
          className="flex flex-wrap items-center justify-between gap-2.5 lg:justify-end"
        >
          <div className="flex flex-wrap items-center gap-1 rounded-xl border border-slate-200 bg-slate-100/90 p-1">
            {(['quick', 'products', 'bulk', 'categories'] as const).map((t) => {
              const labels: Record<CatalogTab, string> = {
                quick: 'Quick Add & Print',
                products: 'Products & Add Item',
                bulk: 'Bulk Add & Excel/CSV',
                categories: `Categories (${visibleCategoryCount})`,
              };
              const isActive = tab === t;
              return (
                <button
                  key={t}
                  type="button"
                  onClick={() => setTab(t)}
                  className={`rounded-lg px-3.5 py-2 text-xs font-semibold transition ${
                    isActive
                      ? 'bg-navy-900 text-gold-400 shadow-sm'
                      : 'text-slate-600 hover:bg-white/80 hover:text-navy-900'
                  }`}
                >
                  {labels[t]}
                </button>
              );
            })}
          </div>

          <Link
            href="/"
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-navy-900 shadow-sm transition hover:border-slate-300 hover:bg-slate-50"
          >
            <span>←</span>
            <span>Dashboard</span>
          </Link>
        </nav>
      </header>

      {error ? (
        <div className="mt-4 flex items-center justify-between gap-3 rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          <span>{error}</span>
          <button
            type="button"
            onClick={() => setError(null)}
            className="text-xs font-semibold text-rose-600 hover:text-rose-800"
          >
            Dismiss
          </button>
        </div>
      ) : null}
      {message ? (
        <div className="mt-4 flex items-center justify-between gap-3 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700">
          <span>{message}</span>
          <button
            type="button"
            onClick={() => setMessage(null)}
            className="text-xs font-semibold text-emerald-700 hover:text-emerald-900"
          >
            Dismiss
          </button>
        </div>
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
        <section className="mt-6 overflow-hidden rounded-xl bg-white shadow-sm ring-1 ring-slate-200">
          {/* Catalog Header Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-4 sm:px-5">
            <div>
              <div className="flex items-center gap-2.5">
                <h1 className="text-base font-bold text-navy-900 sm:text-lg">Products</h1>
                <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold tabular-nums text-slate-700 ring-1 ring-slate-200">
                  {totalProducts}
                </span>
              </div>
              <p className="mt-0.5 text-xs text-slate-500">
                {!user
                  ? 'Sign in to create, edit, restock, or print barcode labels.'
                  : 'Full catalog inventory, pricing, SKUs, and barcode label printing.'}
              </p>
            </div>

            <button
              type="button"
              onClick={() => setCreateDrawerOpen(true)}
              className="inline-flex items-center gap-2 rounded-lg bg-navy-900 px-4 py-2 text-xs font-bold text-gold-400 shadow-sm ring-1 ring-gold-500/40 transition hover:bg-navy-800"
            >
              <svg className="h-4 w-4" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
                <path d="M10 3a1 1 0 011 1v5h5a1 1 0 110 2h-5v5a1 1 0 11-2 0v-5H4a1 1 0 110-2h5V4a1 1 0 011-1z" />
              </svg>
              <span>Add Product</span>
            </button>
          </div>

          {/* Search, Category Filters & Label Toolbar */}
          <div className="flex flex-col gap-3 border-y border-slate-200 bg-slate-50/70 px-4 py-3 sm:px-5 lg:flex-row lg:items-center lg:justify-between">
            <div className="grid flex-1 gap-2 sm:grid-cols-3 lg:max-w-3xl">
              <div className="relative">
                <svg
                  className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400"
                  viewBox="0 0 20 20"
                  fill="currentColor"
                  aria-hidden="true"
                >
                  <path
                    fillRule="evenodd"
                    d="M8 4a4 4 0 100 8 4 4 0 000-8zM2 8a6 6 0 1110.89 3.476l4.817 4.817a1 1 0 01-1.414 1.414l-4.816-4.816A6 6 0 012 8z"
                    clipRule="evenodd"
                  />
                </svg>
                <input
                  type="search"
                  placeholder="Search name, SKU, barcode..."
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value);
                    setPage(1);
                  }}
                  className="w-full rounded-lg border border-slate-300 bg-white py-1.5 pl-8 pr-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-navy-900 focus:outline-none"
                />
              </div>

              <select
                aria-label="Filter by main category"
                value={filterMainCatId}
                onChange={(e) => {
                  setFilterMainCatId(e.target.value);
                  setFilterSubCatId('');
                  setPage(1);
                }}
                className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-800 focus:border-navy-900 focus:outline-none"
              >
                <option value="">All Main Categories</option>
                {mainCategories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>

              <select
                aria-label="Filter by subcategory"
                value={filterSubCatId}
                disabled={!filterMainCatId || subCategoriesForFilter.length === 0}
                onChange={(e) => {
                  setFilterSubCatId(e.target.value);
                  setPage(1);
                }}
                className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-800 focus:border-navy-900 focus:outline-none disabled:bg-slate-100 disabled:text-slate-400"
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

            <div className="flex flex-wrap items-center justify-between gap-2 lg:justify-end">
              {hasActiveFilters ? (
                <button
                  type="button"
                  onClick={resetFilters}
                  className="text-xs font-semibold text-navy-700 hover:text-navy-900 hover:underline"
                >
                  Clear filters
                </button>
              ) : null}

              <div className="flex items-center gap-2">
                <label className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600">
                  <span>Copies:</span>
                  <select
                    aria-label="Label copies per variant"
                    value={labelCopies}
                    onChange={(e) => setLabelCopies(Number(e.target.value))}
                    className="rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs font-semibold text-navy-900 focus:border-navy-900 focus:outline-none"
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
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-navy-900 transition hover:border-slate-400 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <svg
                      className="h-3.5 w-3.5 text-slate-600"
                      viewBox="0 0 20 20"
                      fill="currentColor"
                      aria-hidden="true"
                    >
                      <path
                        fillRule="evenodd"
                        d="M5 4v3H4a2 2 0 00-2 2v3a2 2 0 002 2h1v2a2 2 0 002 2h6a2 2 0 002-2v-2h1a2 2 0 002-2V9a2 2 0 00-2-2h-1V4a2 2 0 00-2-2H7a2 2 0 00-2 2zm8 0H7v3h6V4zm0 8H7v4h6v-4z"
                        clipRule="evenodd"
                      />
                    </svg>
                    <span>{printingLabels ? 'Generating...' : 'Print All Labels'}</span>
                  </button>
                ) : null}
              </div>
            </div>
          </div>

          {/* Product Catalog Table */}
          <ProductCatalogTable
            products={products}
            userSignedIn={Boolean(user)}
            printingLabels={printingLabels}
            deletingId={deletingId}
            hasActiveFilters={hasActiveFilters}
            onEdit={(prod) => setEditingProduct(prod)}
            onPrintVariants={(variants) => setPrintVariantsModal(variants)}
            onDelete={handleDeleteProduct}
            onResetFilters={resetFilters}
            onOpenCreateDrawer={() => setCreateDrawerOpen(true)}
          />

          <div className="px-4 pb-4 sm:px-5">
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
        </section>
      ) : null}

      <ProductCreateDrawer
        open={createDrawerOpen}
        userSignedIn={Boolean(user)}
        name={name}
        mainCategoryId={mainCategoryId}
        subCategoryId={subCategoryId}
        gstSlabId={gstSlabId}
        purchasePrice={purchasePrice}
        mrp={mrp}
        sellingPrice={sellingPrice}
        discountPrice={discountPrice}
        openingStock={openingStock}
        color={color}
        size={size}
        imageUrl={imageUrl}
        uploadingPhoto={uploadingPhoto}
        isCustomizable={isCustomizable}
        submitting={creatingProduct}
        mainCategories={mainCategories}
        subCategories={subCategoriesForCreate}
        allCategories={categories}
        gstSlabs={gstSlabs}
        onClose={() => setCreateDrawerOpen(false)}
        onSubmit={handleCreateProduct}
        onChangeName={setName}
        onChangeMainCategory={(nextMainId, nextFirstSubId) => {
          setMainCategoryId(nextMainId);
          setSubCategoryId(nextFirstSubId);
        }}
        onChangeSubCategory={setSubCategoryId}
        onChangeGstSlab={setGstSlabId}
        onChangePurchasePrice={setPurchasePrice}
        onChangeMrp={setMrp}
        onChangeSellingPrice={setSellingPrice}
        onChangeDiscountPrice={setDiscountPrice}
        onChangeOpeningStock={setOpeningStock}
        onChangeColor={setColor}
        onChangeSize={setSize}
        onChangeImageUrl={setImageUrl}
        onChangeCustomizable={setIsCustomizable}
        onUploadPhoto={(e) => void handleProductPhotoUpload(e)}
      />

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
