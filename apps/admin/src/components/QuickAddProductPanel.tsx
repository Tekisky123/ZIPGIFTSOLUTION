'use client';

import { useEffect, useRef, useState } from 'react';
import { canViewPurchaseCost } from '@gso/shared';
import { apiFetch } from '../lib/api';
import { useAdminAuthStore } from '../stores/auth-store';
import type { ManagedCategoryItem } from './AdminCategoryManager';
import type { BulkGstSlabItem } from './AdminCatalogBulkPanel';
import { BarcodePrintModal, type PrintableVariantItem } from './BarcodePrintModal';

interface QuickVariantDraft {
  color: string;
  size: string;
  design: string;
  quantity: string;
  purchasePrice: string;
  sellingPrice: string;
  mrp: string;
}

interface DuplicateMatch {
  productId: string;
  variantId: string;
  productName: string;
  variantName: string;
  categoryName: string;
  color: string | null;
  size: string | null;
  sku: string;
  barcode: string;
  imageUrl: string | null;
  sellingPrice: number;
  mrp: number;
  purchasePrice?: number;
  availableQty: number;
  exactVariantMatch: boolean;
}

interface SuggestResult {
  source: 'gemini' | 'offline-smart';
  aiAvailable: boolean;
  suggestedName: string | null;
  suggestedMainCategoryId: string | null;
  suggestedSubCategoryId: string | null;
  visibleAttributes: {
    color: string | null;
    size: string | null;
    material: string | null;
  };
  note: string;
}

interface QuickAddProductPanelProps {
  categories: ManagedCategoryItem[];
  gstSlabs: BulkGstSlabItem[];
  disabled?: boolean;
  onCreated: () => Promise<void>;
}

function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Failed to read file'));
    reader.readAsDataURL(file);
  });
}

function createEmptyVariant(): QuickVariantDraft {
  return {
    color: '',
    size: '',
    design: '',
    quantity: '1',
    purchasePrice: '',
    sellingPrice: '',
    mrp: '',
  };
}

export function QuickAddProductPanel({
  categories,
  gstSlabs,
  disabled,
  onCreated,
}: QuickAddProductPanelProps) {
  const user = useAdminAuthStore((s) => s.user);
  const activeBranchId = useAdminAuthStore((s) => s.activeBranchId);
  const allowCost = canViewPurchaseCost(user?.permissions ?? [], user?.roles ?? []);
  const nameInputRef = useRef<HTMLInputElement>(null);

  const mainCategories = categories.filter((c) => !c.parentId && c.slug !== 'test');
  const [mainCategoryId, setMainCategoryId] = useState('');
  const [subCategoryId, setSubCategoryId] = useState('');
  const [gstSlabId, setGstSlabId] = useState('');

  const [name, setName] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [suggestNote, setSuggestNote] = useState<string | null>(null);
  const [hasVariants, setHasVariants] = useState(false);
  const [variants, setVariants] = useState<QuickVariantDraft[]>([createEmptyVariant()]);
  const [duplicates, setDuplicates] = useState<DuplicateMatch[]>([]);
  const [addStockQtyByVariant, setAddStockQtyByVariant] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [lastCreatedPrintItems, setLastCreatedPrintItems] = useState<PrintableVariantItem[]>([]);
  const [lastCreatedProduct, setLastCreatedProduct] = useState<{ id: string; name: string } | null>(
    null,
  );
  const [deletingLast, setDeletingLast] = useState(false);
  const [printModalItems, setPrintModalItems] = useState<PrintableVariantItem[] | null>(null);
  const [idempotencyKey, setIdempotencyKey] = useState(() =>
    typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : `qa-${Date.now()}`
  );

  useEffect(() => {
    if (!mainCategoryId && mainCategories[0]) {
      const mId = mainCategories[0].id;
      setMainCategoryId(mId);
      const firstSub = categories.find((c) => c.parentId === mId);
      if (firstSub) setSubCategoryId(firstSub.id);
    }
    if (!gstSlabId && gstSlabs[0]) {
      setGstSlabId(gstSlabs[0].id);
    }
  }, [categories, gstSlabs, gstSlabId, mainCategories, mainCategoryId]);

  const subCategories = categories.filter((c) => c.parentId === mainCategoryId);

  // Live duplicate check when product name or variant attributes change
  useEffect(() => {
    const clean = name.trim();
    if (clean.length < 2 || disabled) {
      setDuplicates([]);
      return;
    }
    const timer = setTimeout(() => {
      const params = new URLSearchParams({ name: clean });
      if (variants[0]?.color.trim()) params.set('color', variants[0].color.trim());
      if (variants[0]?.size.trim()) params.set('size', variants[0].size.trim());
      apiFetch<DuplicateMatch[]>(`/catalog/quick-duplicates?${params.toString()}`).then((res) => {
        if (res.success && res.data) {
          setDuplicates(res.data);
        }
      });
    }, 300);
    async function handleDeleteLastAdded() {
    if (!lastCreatedProduct) return;
    if (
      typeof window !== 'undefined' &&
      !window.confirm(
        `Delete mistakenly added "${lastCreatedProduct.name}"? It will be removed immediately from Catalog, Storefront & POS.`,
      )
    ) {
      return;
    }
    setDeletingLast(true);
    setError(null);
    setSuccessMsg(null);
    try {
      const res = await apiFetch<{ deleted: boolean }>(
        `/catalog/products/${lastCreatedProduct.id}`,
        { method: 'DELETE' },
      );
      if (!res.success) {
        setError(res.error?.message ?? 'Failed to delete product');
        return;
      }
      setSuccessMsg(`Deleted "${lastCreatedProduct.name}".`);
      setLastCreatedProduct(null);
      setLastCreatedPrintItems([]);
      await onCreated();
    } finally {
      setDeletingLast(false);
    }
  }

  return () => clearTimeout(timer);
  }, [name, variants, disabled]);

  async function handlePhotoSelected(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploadingPhoto(true);
    setError(null);
    setSuggestNote(null);
    try {
      const dataUrl = await fileToDataUrl(file);
      const [uploadRes, suggestRes] = await Promise.all([
        apiFetch<{ url: string }>('/catalog/media/upload', {
          method: 'POST',
          body: JSON.stringify({ dataUrl, folder: 'products' }),
        }),
        apiFetch<SuggestResult>('/catalog/quick-suggest', {
          method: 'POST',
          body: JSON.stringify({ fileName: file.name, dataUrl }),
        }),
      ]);

      if (!uploadRes.success || !uploadRes.data) {
        setError(uploadRes.error?.message ?? 'Image upload failed');
      } else {
        setImageUrl(uploadRes.data.url);
      }

      if (suggestRes.success && suggestRes.data) {
        const s = suggestRes.data;
        if (s.suggestedName && !name.trim()) setName(s.suggestedName);
        if (s.suggestedMainCategoryId) {
          setMainCategoryId(s.suggestedMainCategoryId);
          setSubCategoryId(s.suggestedSubCategoryId ?? '');
        }
        if (s.visibleAttributes.color || s.visibleAttributes.size) {
          setVariants((prev) =>
            prev.map((v, i) =>
              i === 0
                ? {
                    ...v,
                    color: v.color || s.visibleAttributes.color || '',
                    size: v.size || s.visibleAttributes.size || '',
                  }
                : v,
            ),
          );
        }
        setSuggestNote(s.note);
      }
    } catch {
      setError('Failed to upload or analyze product photo.');
    } finally {
      setUploadingPhoto(false);
    }
  }

  async function handleAddStockToExisting(dup: DuplicateMatch) {
    const qty = Number(addStockQtyByVariant[dup.variantId] || variants[0]?.quantity || '1');
    if (Number.isNaN(qty) || qty <= 0) {
      setError('Enter a received quantity greater than 0.');
      return;
    }
    setSaving(true);
    setError(null);
    setSuccessMsg(null);
    try {
      const rcvKey =
        typeof crypto !== 'undefined' && crypto.randomUUID
          ? crypto.randomUUID()
          : `rcv-${Date.now()}`;
      const res = await apiFetch<{ availableQty: number; referenceCode: string }>(
        '/inventory/receive',
        {
          method: 'POST',
          body: JSON.stringify({
            ...(activeBranchId && activeBranchId !== 'ALL' ? { branchId: activeBranchId } : {}),
            variantId: dup.variantId,
            quantity: qty,
            ...(allowCost && variants[0]?.purchasePrice
              ? { unitCost: Number(variants[0].purchasePrice) }
              : {}),
            idempotencyKey: rcvKey,
            notes: `Added stock via Quick Add duplicate check (${dup.sku})`,
          }),
        },
      );
      if (!res.success || !res.data) {
        setError(res.error?.message ?? 'Failed to add stock');
        return;
      }

      const printable: PrintableVariantItem = {
        variantId: dup.variantId,
        productName: dup.productName,
        variantName: dup.variantName,
        sku: dup.sku,
        barcode: dup.barcode,
        sellingPrice: dup.sellingPrice,
        mrp: dup.mrp,
        stockQty: qty,
      };
      setLastCreatedPrintItems([printable]);
      setSuccessMsg(
        `Added +${qty} pcs to ${dup.productName} (${dup.sku}). Total available: ${res.data.availableQty}.`,
      );
      setDuplicates([]);
      await onCreated();
    } finally {
      setSaving(false);
    }
  }

  async function handleSave(action: 'save' | 'print' | 'next', allowDuplicate = false) {
    setError(null);
    setSuccessMsg(null);

    const effectiveCategoryId = subCategoryId || mainCategoryId;
    if (!name.trim() || !effectiveCategoryId) {
      setError('Enter product name and choose a category.');
      return;
    }

    const preparedVariants = variants.map((v) => ({
      color: v.color.trim() || undefined,
      size: v.size.trim() || undefined,
      design: v.design.trim() || undefined,
      quantity: Math.max(0, Math.floor(Number(v.quantity || 0))),
      purchasePrice: allowCost ? Math.max(0, Number(v.purchasePrice || 0)) : 0,
      sellingPrice: Number(v.sellingPrice),
      mrp: v.mrp.trim() ? Number(v.mrp) : undefined,
    }));

    if (preparedVariants.some((v) => !v.sellingPrice || v.sellingPrice <= 0)) {
      setError('Enter a valid selling price (> ₹0) for each item.');
      return;
    }

    setSaving(true);
    try {
      const res = await apiFetch<{
        duplicateSkipped: boolean;
        product: {
          id: string;
          name: string;
          variants: Array<{
            id: string;
            sku: string;
            variantName: string;
            sellingPrice: string;
            mrp: string;
            barcodes: Array<{ barcode: string }>;
            inventoryBalances?: Array<{ availableQty: string | number }>;
          }>;
        };
      }>('/catalog/quick-add', {
        method: 'POST',
        body: JSON.stringify({
          name: name.trim(),
          categoryId: effectiveCategoryId,
          ...(gstSlabId ? { gstSlabId } : {}),
          ...(activeBranchId && activeBranchId !== 'ALL'
            ? { openingStockBranchId: activeBranchId }
            : {}),
          ...(imageUrl.trim() ? { imageUrl: imageUrl.trim() } : {}),
          allowDuplicate,
          idempotencyKey,
          variants: preparedVariants,
        }),
      });

      if (!res.success || !res.data) {
        setError(res.error?.message ?? 'Could not save product.');
        return;
      }

      const createdProduct = res.data.product;
      const printable: PrintableVariantItem[] = createdProduct.variants.map((v, idx) => ({
        variantId: v.id,
        productName: createdProduct.name,
        variantName: v.variantName,
        sku: v.sku,
        barcode: v.barcodes[0]?.barcode ?? v.sku,
        sellingPrice: Number(v.sellingPrice),
        mrp: Number(v.mrp),
        stockQty:
          preparedVariants[idx]?.quantity ??
          v.inventoryBalances?.reduce((s, b) => s + Number(b.availableQty), 0) ??
          1,
      }));

      setLastCreatedPrintItems(printable);
      setLastCreatedProduct({ id: createdProduct.id, name: createdProduct.name });
      setSuccessMsg(
        `Saved "${createdProduct.name}" · SKU: ${printable.map((p) => p.sku).join(', ')} (Code 128 ready in POS, Admin & Storefront)`,
      );

      if (action === 'print') {
        setPrintModalItems(printable);
      }

      // Reset form for rapid entry; keep selected Category & GST slab when using Save & Add Next
      setName('');
      setImageUrl('');
      setSuggestNote(null);
      setDuplicates([]);
      setHasVariants(false);
      setVariants([createEmptyVariant()]);
      setIdempotencyKey(
        typeof crypto !== 'undefined' && crypto.randomUUID
          ? crypto.randomUUID()
          : `qa-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`
      );

      await onCreated();
      if (action === 'next') {
        setTimeout(() => nameInputRef.current?.focus(), 50);
      }
    } finally {
      setSaving(false);
    }
  }

  async function handleDeleteLastAdded() {
    if (!lastCreatedProduct) return;
    if (
      typeof window !== 'undefined' &&
      !window.confirm(
        `Delete mistakenly added "${lastCreatedProduct.name}"? It will be removed immediately from Catalog, Storefront & POS.`,
      )
    ) {
      return;
    }
    setDeletingLast(true);
    setError(null);
    setSuccessMsg(null);
    try {
      const res = await apiFetch<{ deleted: boolean }>(
        `/catalog/products/${lastCreatedProduct.id}`,
        { method: 'DELETE' },
      );
      if (!res.success) {
        setError(res.error?.message ?? 'Failed to delete product');
        return;
      }
      setSuccessMsg(`Deleted "${lastCreatedProduct.name}".`);
      setLastCreatedProduct(null);
      setLastCreatedPrintItems([]);
      await onCreated();
    } finally {
      setDeletingLast(false);
    }
  }

  return (
    <div className="mt-6 space-y-5">
      <div className="rounded-2xl border border-gold-500/40 bg-white p-5 shadow-sm">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
          <div>
            <h2 className="text-base font-bold text-navy-900">
              Quick Add Product &amp; Barcode Generator
            </h2>
            <p className="text-xs text-slate-500">
              Snap photo, set stock &amp; price, auto-generate sequential <span className="font-mono font-semibold text-navy-900">GS-XXXXXX</span> SKU + Code 128 labels
            </p>
          </div>
          {lastCreatedPrintItems.length > 0 ? (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setPrintModalItems(lastCreatedPrintItems)}
                className="rounded-lg border border-gold-500 bg-gold-50 px-3 py-1.5 text-xs font-bold text-navy-900 hover:bg-gold-100"
              >
                Reprint Last ({lastCreatedPrintItems.map((i) => i.sku).join(', ')})
              </button>
              {lastCreatedProduct ? (
                <button
                  type="button"
                  disabled={deletingLast}
                  onClick={() => void handleDeleteLastAdded()}
                  className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-bold text-rose-700 hover:bg-rose-100 disabled:opacity-50"
                >
                  {deletingLast ? 'Deleting...' : 'Delete Last'}
                </button>
              ) : null}
            </div>
          ) : null}
        </div>

        {error ? (
          <div className="mb-3 rounded-lg bg-rose-50 p-3 text-xs font-medium text-rose-700">
            {error}
          </div>
        ) : null}
        {successMsg ? (
          <div className="mb-3 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs font-semibold text-emerald-800">
            {successMsg}
          </div>
        ) : null}

        <div className="grid gap-5 lg:grid-cols-12">
          {/* Left: Photo & AI/Smart Assist */}
          <div className="space-y-3 lg:col-span-4">
            <div className="flex h-48 flex-col items-center justify-center overflow-hidden rounded-xl border-2 border-dashed border-navy-200 bg-navy-50/40">
              {imageUrl ? (
                <img src={imageUrl} alt="Product preview" className="h-full w-full object-contain" />
              ) : (
                <div className="px-4 text-center text-xs text-slate-500">
                  Capture a photo with mobile camera or upload product image
                </div>
              )}
            </div>
            <div className="grid grid-cols-2 gap-2">
              <label className="cursor-pointer rounded-lg bg-navy-900 px-3 py-2 text-center text-xs font-bold text-gold-400 hover:bg-navy-800">
                {uploadingPhoto ? 'Uploading...' : 'Camera / Snap'}
                <input
                  type="file"
                  accept="image/*"
                  capture="environment"
                  disabled={disabled || uploadingPhoto}
                  onChange={(e) => void handlePhotoSelected(e)}
                  className="hidden"
                />
              </label>
              <label className="cursor-pointer rounded-lg border border-slate-300 bg-white px-3 py-2 text-center text-xs font-bold text-navy-900 hover:bg-slate-50">
                Upload Image
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  disabled={disabled || uploadingPhoto}
                  onChange={(e) => void handlePhotoSelected(e)}
                  className="hidden"
                />
              </label>
            </div>
            {suggestNote ? (
              <div className="rounded-lg border border-gold-400/50 bg-gold-50 p-2.5 text-[11px] text-navy-900">
                {suggestNote}
              </div>
            ) : null}
          </div>

          {/* Right: Core Quick Fields */}
          <div className="space-y-3 lg:col-span-8">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-bold text-navy-900">
                  Product Name *
                </label>
                <input
                  ref={nameInputRef}
                  type="text"
                  placeholder="e.g. Wooden Photo Frame 5×7"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-medium focus:border-gold-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">
                  Main Category *
                </label>
                <select
                  value={mainCategoryId}
                  onChange={(e) => {
                    const next = e.target.value;
                    setMainCategoryId(next);
                    const firstSub = categories.find((c) => c.parentId === next);
                    setSubCategoryId(firstSub?.id ?? '');
                  }}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-medium"
                >
                  {mainCategories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">
                  Subcategory
                </label>
                <select
                  value={subCategoryId}
                  onChange={(e) => setSubCategoryId(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-medium"
                >
                  <option value="">Direct in main category</option>
                  {subCategories.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Possible Duplicate Warning Banner */}
            {duplicates.length > 0 ? (
              <div className="rounded-xl border border-amber-300 bg-amber-50 p-3">
                <div className="mb-2 flex items-center justify-between gap-2 text-xs font-bold text-amber-900">
                  <span>Possible Duplicate Found — Add Stock Instead?</span>
                  <button
                    type="button"
                    onClick={() => void handleSave('save', true)}
                    className="rounded border border-amber-500 bg-white px-2 py-0.5 text-[11px] font-semibold text-amber-900 hover:bg-amber-100"
                  >
                    Create New SKU Anyway
                  </button>
                </div>
                <div className="space-y-1.5">
                  {duplicates.slice(0, 3).map((d) => (
                    <div
                      key={d.variantId}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-white px-2.5 py-2 text-xs ring-1 ring-amber-200"
                    >
                      <div>
                        <span className="font-bold text-navy-900">{d.productName}</span>
                        {d.variantName !== 'Standard' ? ` (${d.variantName})` : ''} ·{' '}
                        <span className="font-mono text-slate-600">{d.sku}</span> · Stock:{' '}
                        <strong>{d.availableQty}</strong> · Sell: ₹{d.sellingPrice}
                      </div>
                      <div className="flex items-center gap-1.5">
                        <input
                          type="number"
                          min={1}
                          placeholder={variants[0]?.quantity || '10'}
                          value={addStockQtyByVariant[d.variantId] ?? ''}
                          onChange={(e) =>
                            setAddStockQtyByVariant((prev) => ({
                              ...prev,
                              [d.variantId]: e.target.value,
                            }))
                          }
                          className="w-16 rounded border border-slate-300 px-2 py-1 text-right text-xs"
                        />
                        <button
                          type="button"
                          disabled={saving}
                          onClick={() => void handleAddStockToExisting(d)}
                          className="rounded-lg bg-navy-900 px-2.5 py-1 text-[11px] font-bold text-gold-400 hover:bg-navy-800"
                        >
                          + Add Stock
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ) : null}

            {/* Variants Mode Switch */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2">
              <label className="flex items-center gap-2 text-xs font-semibold text-navy-900">
                <input
                  type="checkbox"
                  checked={hasVariants}
                  onChange={(e) => {
                    const checked = e.target.checked;
                    setHasVariants(checked);
                    if (!checked) setVariants((prev) => [prev[0] ?? createEmptyVariant()]);
                  }}
                />
                Multiple sizes / colours / designs (separate GS-SKU per variant)
              </label>

              {hasVariants ? (
                <button
                  type="button"
                  onClick={() => setVariants((prev) => [...prev, createEmptyVariant()])}
                  className="rounded-lg border border-navy-900 px-2.5 py-1 text-xs font-bold text-navy-900 hover:bg-navy-50"
                >
                  + Add Variant Row
                </button>
              ) : null}
            </div>

            {/* Variant / Pricing Rows */}
            <div className="space-y-2.5">
              {variants.map((v, idx) => (
                <div
                  key={idx}
                  className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 space-y-2"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold uppercase tracking-wide text-slate-600">
                      {hasVariants ? `Variant #${idx + 1} (Separate SKU)` : 'Stock & Pricing (Same SKU for identical pieces)'}
                    </span>
                    {hasVariants && variants.length > 1 ? (
                      <button
                        type="button"
                        onClick={() => setVariants((prev) => prev.filter((_, i) => i !== idx))}
                        className="text-[11px] font-semibold text-rose-600 hover:underline"
                      >
                        Remove
                      </button>
                    ) : null}
                  </div>

                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                    <div>
                      <label className="mb-0.5 block text-[10px] font-semibold text-slate-600">
                        Qty Received *
                      </label>
                      <input
                        type="number"
                        min="0"
                        placeholder="e.g. 100"
                        value={v.quantity}
                        onChange={(e) =>
                          setVariants((prev) =>
                            prev.map((row, i) => (i === idx ? { ...row, quantity: e.target.value } : row)),
                          )
                        }
                        className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm font-bold"
                      />
                    </div>

                    {allowCost ? (
                      <div>
                        <label className="mb-0.5 block text-[10px] font-semibold text-slate-600">
                          Purchase ₹
                        </label>
                        <input
                          type="number"
                          min="0"
                          placeholder="e.g. 80"
                          value={v.purchasePrice}
                          onChange={(e) =>
                            setVariants((prev) =>
                              prev.map((row, i) =>
                                i === idx ? { ...row, purchasePrice: e.target.value } : row,
                              ),
                            )
                          }
                          className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm"
                        />
                      </div>
                    ) : null}

                    <div>
                      <label className="mb-0.5 block text-[10px] font-semibold text-slate-700">
                        Selling ₹ *
                      </label>
                      <input
                        type="number"
                        min="1"
                        placeholder="e.g. 199"
                        value={v.sellingPrice}
                        onChange={(e) =>
                          setVariants((prev) =>
                            prev.map((row, i) =>
                              i === idx ? { ...row, sellingPrice: e.target.value } : row,
                            ),
                          )
                        }
                        className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm font-bold text-navy-900"
                      />
                    </div>

                    <div>
                      <label className="mb-0.5 block text-[10px] font-semibold text-slate-500">
                        MRP ₹ (Optional)
                      </label>
                      <input
                        type="number"
                        min="0"
                        placeholder="Optional"
                        value={v.mrp}
                        onChange={(e) =>
                          setVariants((prev) =>
                            prev.map((row, i) => (i === idx ? { ...row, mrp: e.target.value } : row)),
                          )
                        }
                        className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-2">
                    <input
                      type="text"
                      placeholder="Size (e.g. 5×7)"
                      value={v.size}
                      onChange={(e) =>
                        setVariants((prev) =>
                          prev.map((row, i) => (i === idx ? { ...row, size: e.target.value } : row)),
                        )
                      }
                      className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                    />
                    <input
                      type="text"
                      placeholder="Colour (Optional)"
                      value={v.color}
                      onChange={(e) =>
                        setVariants((prev) =>
                          prev.map((row, i) => (i === idx ? { ...row, color: e.target.value } : row)),
                        )
                      }
                      className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                    />
                    <input
                      type="text"
                      placeholder="Design (Optional)"
                      value={v.design}
                      onChange={(e) =>
                        setVariants((prev) =>
                          prev.map((row, i) => (i === idx ? { ...row, design: e.target.value } : row)),
                        )
                      }
                      className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                    />
                  </div>
                </div>
              ))}
            </div>

            {/* Action Buttons */}
            <div className="flex flex-wrap items-center gap-2 pt-2">
              <button
                type="button"
                disabled={disabled || saving}
                onClick={() => void handleSave('print')}
                className="rounded-xl bg-gold-500 px-4 py-2.5 text-xs font-extrabold text-navy-950 shadow-sm hover:bg-gold-400 disabled:opacity-50"
              >
                {saving ? 'Saving...' : 'Save & Print Labels'}
              </button>
              <button
                type="button"
                disabled={disabled || saving}
                onClick={() => void handleSave('next')}
                className="rounded-xl bg-navy-900 px-4 py-2.5 text-xs font-bold text-gold-400 hover:bg-navy-800 disabled:opacity-50"
              >
                Save &amp; Add Next →
              </button>
              <button
                type="button"
                disabled={disabled || saving}
                onClick={() => void handleSave('save')}
                className="rounded-xl border border-navy-900 px-4 py-2.5 text-xs font-bold text-navy-900 hover:bg-navy-50 disabled:opacity-50"
              >
                Add Product
              </button>
            </div>
          </div>
        </div>
      </div>

      {printModalItems ? (
        <BarcodePrintModal
          variants={printModalItems}
          defaultCopiesMode="STOCK"
          onClose={() => setPrintModalItems(null)}
        />
      ) : null}
    </div>
  );
}
