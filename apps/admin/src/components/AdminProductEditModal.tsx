'use client';

import { useState } from 'react';
import { apiFetch } from '../lib/api';

export interface EditableCategoryItem {
  id: string;
  name: string;
  slug: string;
  parentId: string | null;
}

export interface EditableProductItem {
  id: string;
  name: string;
  status: string;
  isCustomizable: boolean;
  category: {
    id: string;
    name: string;
    parentId?: string | null;
    parent?: { id: string; name: string } | null;
  };
  gstSlab: { id: string; name: string };
  images?: Array<{ url: string }>;
  variants: Array<{
    id: string;
    sku: string;
    purchasePrice: string;
    mrp?: string;
    sellingPrice: string;
    discountPrice?: string | null;
  }>;
}

interface AdminProductEditModalProps {
  product: EditableProductItem;
  categories: EditableCategoryItem[];
  onClose: () => void;
  onSaved: (msg: string) => Promise<void>;
  onError: (msg: string) => void;
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Failed to read image file'));
    reader.readAsDataURL(file);
  });
}

/** Modal to edit a product's category/subcategory, status, photo, and variant pricing. */
export function AdminProductEditModal({
  product,
  categories,
  onClose,
  onSaved,
  onError,
}: AdminProductEditModalProps) {
  const initialMainId = product.category.parentId ?? product.category.id;
  const initialSubId = product.category.parentId ? product.category.id : '';

  const [name, setName] = useState(product.name);
  const [mainCatId, setMainCatId] = useState(initialMainId);
  const [subCatId, setSubCatId] = useState(initialSubId);
  const [status, setStatus] = useState(product.status);
  const [isCustomizable, setIsCustomizable] = useState(product.isCustomizable);
  const [imageUrl, setImageUrl] = useState(product.images?.[0]?.url ?? '');
  const [uploadingPhoto, setUploadingPhoto] = useState(false);

  const primaryVar = product.variants[0];
  const [purchasePrice, setPurchasePrice] = useState(primaryVar?.purchasePrice ?? '0');
  const [mrp, setMrp] = useState(primaryVar?.mrp ?? primaryVar?.sellingPrice ?? '0');
  const [sellingPrice, setSellingPrice] = useState(primaryVar?.sellingPrice ?? '0');
  const [discountPrice, setDiscountPrice] = useState(primaryVar?.discountPrice ?? '');
  const [saving, setSaving] = useState(false);

  const mainCategories = categories.filter((c) => !c.parentId && c.slug !== 'test');
  const subCategories = categories.filter((c) => c.parentId === mainCatId);

  async function handlePhotoUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploadingPhoto(true);
    onError('');
    try {
      const dataUrl = await readFileAsDataUrl(file);
      const res = await apiFetch<{ url: string }>('/catalog/media/upload', {
        method: 'POST',
        body: JSON.stringify({ dataUrl, folder: 'products' }),
      });
      if (!res.success || !res.data) {
        onError(res.error?.message ?? 'Photo upload failed');
        return;
      }
      setImageUrl(res.data.url);
    } catch {
      onError('Could not upload product image');
    } finally {
      setUploadingPhoto(false);
    }
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    onError('');
    try {
      const targetCatId = subCatId || mainCatId;
      const prodRes = await apiFetch(`/catalog/products/${product.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          name: name.trim(),
          categoryId: targetCatId,
          status,
          isCustomizable,
          ...(imageUrl.trim()
            ? { images: [{ url: imageUrl.trim(), isPrimary: true, sortOrder: 0 }] }
            : {}),
        }),
      });
      if (!prodRes.success) {
        onError(prodRes.error?.message ?? 'Failed to update product');
        return;
      }

      if (primaryVar) {
        const varRes = await apiFetch(`/catalog/variants/${primaryVar.id}`, {
          method: 'PATCH',
          body: JSON.stringify({
            purchasePrice: Number(purchasePrice),
            mrp: Number(mrp),
            sellingPrice: Number(sellingPrice),
            discountPrice:
              discountPrice.trim() && Number(discountPrice) > 0 ? Number(discountPrice) : null,
            priceChangeReason: 'Edited in Admin Catalog',
          }),
        });
        if (!varRes.success) {
          onError(varRes.error?.message ?? 'Product saved, but pricing update failed');
          return;
        }
      }

      await onSaved(`Updated "${name.trim()}"`);
      onClose();
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4">
      <form
        onSubmit={handleSave}
        className="max-h-[90vh] w-full max-w-lg space-y-3 overflow-y-auto rounded-2xl bg-white p-6 shadow-xl"
      >
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <h3 className="text-base font-bold text-navy-900">Edit Product</h3>
          <button type="button" onClick={onClose} className="text-sm font-semibold text-slate-500">
            Close
          </button>
        </div>

        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-700">Product Name</label>
          <input
            type="text"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
        </div>

        <div className="grid grid-cols-2 gap-2">
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">Main Category</label>
            <select
              value={mainCatId}
              onChange={(e) => {
                setMainCatId(e.target.value);
                setSubCatId('');
              }}
              className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs"
            >
              {mainCategories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">Subcategory</label>
            <select
              value={subCatId}
              onChange={(e) => setSubCatId(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs"
            >
              <option value="">Direct under Main</option>
              {subCategories.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">Status</label>
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs"
            >
              <option value="ACTIVE">ACTIVE (Visible on Storefront &amp; POS)</option>
              <option value="DRAFT">DRAFT (Hidden from Customers)</option>
              <option value="ARCHIVED">ARCHIVED</option>
            </select>
          </div>
          <label className="mt-5 flex items-center gap-2 text-xs text-slate-700">
            <input
              type="checkbox"
              checked={isCustomizable}
              onChange={(e) => setIsCustomizable(e.target.checked)}
            />
            Customisable Gift
          </label>
        </div>

        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-700">
            Product Image (Upload or URL)
          </label>
          <div className="flex gap-2">
            <input
              type="text"
              placeholder="Image URL or upload file →"
              value={imageUrl}
              onChange={(e) => setImageUrl(e.target.value)}
              className="flex-1 rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
            />
            <label className="cursor-pointer rounded-lg border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-navy-900 hover:bg-slate-100">
              {uploadingPhoto ? 'Uploading...' : 'Upload'}
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={(e) => void handlePhotoUpload(e)}
                className="hidden"
              />
            </label>
          </div>
        </div>

        {primaryVar ? (
          <div className="grid grid-cols-4 gap-2">
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-slate-600">Buy ₹</label>
              <input
                type="number"
                min="0"
                value={purchasePrice}
                onChange={(e) => setPurchasePrice(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-2 py-1.5 text-xs"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-slate-600">MRP ₹</label>
              <input
                type="number"
                min="0"
                value={mrp}
                onChange={(e) => setMrp(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-2 py-1.5 text-xs"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-slate-600">Sell ₹</label>
              <input
                type="number"
                min="1"
                value={sellingPrice}
                onChange={(e) => setSellingPrice(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-2 py-1.5 text-xs"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-slate-600">Offer ₹</label>
              <input
                type="number"
                min="0"
                placeholder="Optional"
                value={discountPrice}
                onChange={(e) => setDiscountPrice(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-2 py-1.5 text-xs"
              />
            </div>
          </div>
        ) : null}

        <div className="flex justify-end gap-2 border-t border-slate-100 pt-3">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={saving}
            className="rounded-lg bg-navy-900 px-5 py-2 text-xs font-bold text-gold-400 hover:bg-navy-800 disabled:opacity-50"
          >
            {saving ? 'Saving...' : 'Save Changes'}
          </button>
        </div>
      </form>
    </div>
  );
}
