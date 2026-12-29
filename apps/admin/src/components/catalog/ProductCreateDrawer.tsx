'use client';

import { useEffect, useState } from 'react';
import type { BulkGstSlabItem } from '../AdminCatalogBulkPanel';
import type { ManagedCategoryItem } from '../AdminCategoryManager';

const API_ORIGIN = (
  process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000/api/v1'
).replace(/\/api\/v1\/?$/, '');

export function resolveCatalogMediaUrl(url: string | undefined | null): string | null {
  const trimmed = url?.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith('/uploads/')) {
    return `${API_ORIGIN}${trimmed}`;
  }
  return trimmed;
}

export interface ProductCreateDrawerProps {
  open: boolean;
  userSignedIn: boolean;
  name: string;
  mainCategoryId: string;
  subCategoryId: string;
  gstSlabId: string;
  purchasePrice: string;
  mrp: string;
  sellingPrice: string;
  discountPrice: string;
  openingStock: string;
  color: string;
  size: string;
  imageUrl: string;
  uploadingPhoto: boolean;
  isCustomizable: boolean;
  submitting?: boolean;
  mainCategories: ManagedCategoryItem[];
  subCategories: ManagedCategoryItem[];
  allCategories: ManagedCategoryItem[];
  gstSlabs: BulkGstSlabItem[];
  onClose: () => void;
  onSubmit: (e: React.FormEvent) => Promise<void>;
  onChangeName: (v: string) => void;
  onChangeMainCategory: (nextMainId: string, nextFirstSubId: string) => void;
  onChangeSubCategory: (v: string) => void;
  onChangeGstSlab: (v: string) => void;
  onChangePurchasePrice: (v: string) => void;
  onChangeMrp: (v: string) => void;
  onChangeSellingPrice: (v: string) => void;
  onChangeDiscountPrice: (v: string) => void;
  onChangeOpeningStock: (v: string) => void;
  onChangeColor: (v: string) => void;
  onChangeSize: (v: string) => void;
  onChangeImageUrl: (v: string) => void;
  onChangeCustomizable: (v: boolean) => void;
  onUploadPhoto: (e: React.ChangeEvent<HTMLInputElement>) => void;
}

/**
 * Slide-over right-side drawer housing the structured Gift Product creation form.
 */
export function ProductCreateDrawer({
  open,
  userSignedIn,
  name,
  mainCategoryId,
  subCategoryId,
  gstSlabId,
  purchasePrice,
  mrp,
  sellingPrice,
  discountPrice,
  openingStock,
  color,
  size,
  imageUrl,
  uploadingPhoto,
  isCustomizable,
  submitting = false,
  mainCategories,
  subCategories,
  allCategories,
  gstSlabs,
  onClose,
  onSubmit,
  onChangeName,
  onChangeMainCategory,
  onChangeSubCategory,
  onChangeGstSlab,
  onChangePurchasePrice,
  onChangeMrp,
  onChangeSellingPrice,
  onChangeDiscountPrice,
  onChangeOpeningStock,
  onChangeColor,
  onChangeSize,
  onChangeImageUrl,
  onChangeCustomizable,
  onUploadPhoto,
}: ProductCreateDrawerProps) {
  const [previewFailed, setPreviewFailed] = useState(false);

  useEffect(() => {
    setPreviewFailed(false);
  }, [imageUrl]);

  useEffect(() => {
    if (!open) return;
    function onKeyDown(ev: KeyboardEvent) {
      if (ev.key === 'Escape') {
        onClose();
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const resolvedPreview = resolveCatalogMediaUrl(imageUrl);
  const selectedMainName =
    mainCategories.find((c) => c.id === mainCategoryId)?.name ?? 'Main';

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-slate-900/50 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="create-product-drawer-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <form
        onSubmit={(e) => void onSubmit(e)}
        className="flex h-full w-full max-w-lg flex-col bg-white shadow-2xl ring-1 ring-slate-200"
      >
        {/* Sticky Drawer Header */}
        <div className="flex items-start justify-between gap-3 border-b border-slate-200 bg-navy-900 px-5 py-4 text-white">
          <div>
            <h2 id="create-product-drawer-title" className="text-base font-bold text-gold-400">
              New Gift Product
            </h2>
            <p className="mt-0.5 text-xs text-slate-300">
              Auto-generates unique SKU &amp; scannable EAN-13 barcode on save.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Add Product drawer"
            className="rounded-lg p-1.5 text-slate-300 transition hover:bg-navy-800 hover:text-white"
          >
            <svg className="h-5 w-5" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
              <path
                fillRule="evenodd"
                d="M4.293 4.293a1 1 0 011.414 0L10 8.586l4.293-4.293a1 1 0 111.414 1.414L11.414 10l4.293 4.293a1 1 0 01-1.414 1.414L10 11.414l-4.293 4.293a1 1 0 01-1.414-1.414L8.586 10 4.293 5.707a1 1 0 010-1.414z"
                clipRule="evenodd"
              />
            </svg>
          </button>
        </div>

        {/* Scrollable Grouped Fields */}
        <div className="flex-1 space-y-5 overflow-y-auto px-5 py-5">
          {!userSignedIn ? (
            <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-medium text-amber-800">
              Sign in to create or edit catalog items.
            </div>
          ) : null}

          {/* 1. Product Information */}
          <section className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/50 p-4">
            <h3 className="text-xs font-bold uppercase tracking-wider text-navy-900">
              Product Information
            </h3>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Product Name <span className="text-rose-600">*</span>
              </label>
              <input
                type="text"
                required
                placeholder="Product Name (e.g. Velvet Rose Hamper)"
                value={name}
                onChange={(e) => onChangeName(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-navy-900 focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">Color</label>
                <input
                  type="text"
                  placeholder="Color"
                  value={color}
                  onChange={(e) => onChangeColor(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-navy-900 focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">Size</label>
                <input
                  type="text"
                  placeholder="Size"
                  value={size}
                  onChange={(e) => onChangeSize(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-navy-900 focus:outline-none"
                />
              </div>
            </div>

            <label className="flex cursor-pointer items-center gap-2.5 rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-xs font-medium text-slate-700 hover:bg-slate-50">
              <input
                type="checkbox"
                checked={isCustomizable}
                onChange={(e) => onChangeCustomizable(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-navy-900 focus:ring-navy-900"
              />
              Supports Gift Personalisation (message / photo / custom name)
            </label>
          </section>

          {/* 2. Category */}
          <section className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/50 p-4">
            <h3 className="text-xs font-bold uppercase tracking-wider text-navy-900">
              Category
            </h3>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                1. Main Category (Department / Occasion)
              </label>
              <select
                value={mainCategoryId}
                onChange={(e) => {
                  const nextMain = e.target.value;
                  const firstChild = allCategories.find((c) => c.parentId === nextMain);
                  onChangeMainCategory(nextMain, firstChild?.id ?? '');
                }}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-navy-900 focus:outline-none"
              >
                {mainCategories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                2. Subcategory ({subCategories.length} available)
              </label>
              <select
                value={subCategoryId}
                onChange={(e) => onChangeSubCategory(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-navy-900 focus:outline-none"
              >
                <option value="">Direct under {selectedMainName}</option>
                {subCategories.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>
          </section>

          {/* 3. Pricing & Tax */}
          <section className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/50 p-4">
            <h3 className="text-xs font-bold uppercase tracking-wider text-navy-900">
              Pricing &amp; Tax
            </h3>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">GST Slab</label>
              <select
                value={gstSlabId}
                onChange={(e) => onChangeGstSlab(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-navy-900 focus:outline-none"
              >
                {gstSlabs.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} (HSN {s.hsnCode})
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">Buy ₹</label>
                <input
                  type="number"
                  required
                  min="0"
                  value={purchasePrice}
                  onChange={(e) => onChangePurchasePrice(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm tabular-nums text-slate-900 focus:border-navy-900 focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">MRP ₹</label>
                <input
                  type="number"
                  required
                  min="0"
                  value={mrp}
                  onChange={(e) => onChangeMrp(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm tabular-nums text-slate-900 focus:border-navy-900 focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-navy-900">
                  Sell ₹ <span className="text-rose-600">*</span>
                </label>
                <input
                  type="number"
                  required
                  min="1"
                  value={sellingPrice}
                  onChange={(e) => onChangeSellingPrice(e.target.value)}
                  className="w-full rounded-lg border border-navy-900/30 bg-white px-3 py-2 text-sm font-semibold tabular-nums text-navy-900 focus:border-navy-900 focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">
                  Offer Price ₹
                </label>
                <input
                  type="number"
                  min="0"
                  placeholder="Optional"
                  value={discountPrice}
                  onChange={(e) => onChangeDiscountPrice(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm tabular-nums text-slate-900 placeholder:text-slate-400 focus:border-navy-900 focus:outline-none"
                />
              </div>
            </div>
          </section>

          {/* 4. Inventory */}
          <section className="space-y-2 rounded-xl border border-slate-200 bg-slate-50/50 p-4">
            <h3 className="text-xs font-bold uppercase tracking-wider text-navy-900">
              Inventory
            </h3>
            <label className="block text-xs font-medium text-slate-700">
              Opening Stock Qty (Immediate Storefront &amp; POS Stock)
            </label>
            <input
              type="number"
              min="0"
              value={openingStock}
              onChange={(e) => onChangeOpeningStock(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-semibold tabular-nums text-slate-900 focus:border-navy-900 focus:outline-none"
            />
          </section>

          {/* 5. Product Images */}
          <section className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/50 p-4">
            <h3 className="text-xs font-bold uppercase tracking-wider text-navy-900">
              Product Images
            </h3>
            <label className="block text-xs font-medium text-slate-700">
              Product Photo (Optional)
            </label>
            <div className="flex items-center gap-3">
              <div className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-slate-200 bg-white">
                {resolvedPreview && !previewFailed ? (
                  <img
                    src={resolvedPreview}
                    alt="Product preview"
                    onError={() => setPreviewFailed(true)}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <svg
                    className="h-6 w-6 text-slate-300"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.5"
                    aria-hidden="true"
                  >
                    <rect x="3" y="3" width="18" height="18" rx="3" />
                    <circle cx="8.5" cy="8.5" r="1.5" />
                    <path d="M21 15l-5-5L5 21" />
                  </svg>
                )}
              </div>
              <div className="flex flex-1 gap-2">
                <input
                  type="text"
                  placeholder="Paste URL or upload →"
                  value={imageUrl}
                  onChange={(e) => onChangeImageUrl(e.target.value)}
                  className="min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-navy-900 focus:outline-none"
                />
                <label className="inline-flex cursor-pointer items-center justify-center rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-navy-900 transition hover:bg-slate-100">
                  {uploadingPhoto ? 'Uploading...' : 'Upload'}
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    disabled={!userSignedIn || uploadingPhoto}
                    onChange={onUploadPhoto}
                    className="hidden"
                  />
                </label>
              </div>
            </div>
          </section>
        </div>

        {/* Sticky Drawer Footer */}
        <div className="flex items-center justify-end gap-2.5 border-t border-slate-200 bg-slate-50 px-5 py-3.5">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-100"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={!userSignedIn || submitting}
            className="rounded-lg bg-navy-900 px-5 py-2 text-xs font-bold text-gold-400 shadow-sm ring-1 ring-gold-500/40 transition hover:bg-navy-800 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {submitting ? 'Creating...' : 'Create Product'}
          </button>
        </div>
      </form>
    </div>
  );
}
