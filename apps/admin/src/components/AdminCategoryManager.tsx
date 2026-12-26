'use client';

import { useState } from 'react';
import { apiFetch } from '../lib/api';

export interface ManagedCategoryItem {
  id: string;
  name: string;
  slug: string;
  parentId: string | null;
  description?: string | null;
  imageUrl?: string | null;
  _count?: { products: number; children: number };
}

interface AdminCategoryManagerProps {
  categories: ManagedCategoryItem[];
  disabled: boolean;
  onChanged: (msg: string) => Promise<void>;
  onError: (msg: string) => void;
}

const API_ORIGIN = (process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000/api/v1').replace(
  /\/api\/v1$/,
  '',
);

function resolveCategoryImageUrl(url: string | null | undefined): string | null {
  const trimmed = url?.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) return trimmed;
  return `${API_ORIGIN}${trimmed.startsWith('/') ? '' : '/'}${trimmed}`;
}

function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Failed to read image file'));
    reader.readAsDataURL(file);
  });
}

/** Hierarchical Main Category, Subcategory, and Occasion Collection manager. */
export function AdminCategoryManager({
  categories,
  disabled,
  onChanged,
  onError,
}: AdminCategoryManagerProps) {
  const [catName, setCatName] = useState('');
  const [catParentId, setCatParentId] = useState('');
  const [catImageUrl, setCatImageUrl] = useState('');
  const [uploadingNewImg, setUploadingNewImg] = useState(false);
  const [isOccasion, setIsOccasion] = useState(false);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingName, setEditingName] = useState('');

  const [imageModalCat, setImageModalCat] = useState<ManagedCategoryItem | null>(null);
  const [modalImageUrl, setModalImageUrl] = useState('');
  const [uploadingModalImg, setUploadingModalImg] = useState(false);
  const [savingImage, setSavingImage] = useState(false);
  const [brokenImgIds, setBrokenImgIds] = useState<Record<string, boolean>>({});

  const mainCategories = categories.filter(
    (c) => !c.parentId && c.description !== 'Occasion-Based Collection',
  );
  const occasionCollections = categories.filter(
    (c) => !c.parentId && c.description === 'Occasion-Based Collection',
  );

  async function uploadCategoryPhoto(file: File): Promise<string | null> {
    try {
      const dataUrl = await fileToDataUrl(file);
      const res = await apiFetch<{ url: string }>('/catalog/media/upload', {
        method: 'POST',
        body: JSON.stringify({ dataUrl, folder: 'categories' }),
      });
      if (!res.success || !res.data) {
        onError(res.error?.message ?? 'Category image upload failed');
        return null;
      }
      return res.data.url;
    } catch {
      onError('Unable to read or upload category photo');
      return null;
    }
  }

  async function handleNewCategoryPhoto(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploadingNewImg(true);
    onError('');
    try {
      const uploadedUrl = await uploadCategoryPhoto(file);
      if (uploadedUrl) setCatImageUrl(uploadedUrl);
    } finally {
      setUploadingNewImg(false);
    }
  }

  async function handleModalPhotoUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploadingModalImg(true);
    onError('');
    try {
      const uploadedUrl = await uploadCategoryPhoto(file);
      if (uploadedUrl) setModalImageUrl(uploadedUrl);
    } finally {
      setUploadingModalImg(false);
    }
  }

  function openImageEditor(cat: ManagedCategoryItem) {
    onError('');
    setImageModalCat(cat);
    setModalImageUrl(cat.imageUrl ?? '');
  }

  async function handleSaveCategoryImage(nextUrl: string | null) {
    if (!imageModalCat) return;
    setSavingImage(true);
    onError('');
    try {
      const cleaned = nextUrl?.trim() ? nextUrl.trim() : null;
      const res = await apiFetch(`/catalog/categories/${imageModalCat.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ imageUrl: cleaned }),
      });
      if (!res.success) {
        onError(res.error?.message ?? 'Failed to update category image');
        return;
      }
      setBrokenImgIds((prev) => {
        if (!prev[imageModalCat.id]) return prev;
        const copy = { ...prev };
        delete copy[imageModalCat.id];
        return copy;
      });
      const updatedName = imageModalCat.name;
      setImageModalCat(null);
      await onChanged(
        cleaned
          ? `Updated image for "${updatedName}". Synced to Storefront & Mobile App.`
          : `Removed custom image for "${updatedName}".`,
      );
    } finally {
      setSavingImage(false);
    }
  }

  async function handleCreateCategory(e: React.FormEvent) {
    e.preventDefault();
    onError('');
    const res = await apiFetch('/catalog/categories', {
      method: 'POST',
      body: JSON.stringify({
        name: catName.trim(),
        parentId: catParentId || null,
        ...(catImageUrl.trim() ? { imageUrl: catImageUrl.trim() } : {}),
        ...(!catParentId && isOccasion ? { description: 'Occasion-Based Collection' } : {}),
      }),
    });
    if (!res.success) {
      onError(res.error?.message ?? 'Failed to create category');
      return;
    }
    setCatName('');
    setCatParentId('');
    setCatImageUrl('');
    setIsOccasion(false);
    await onChanged('Category created and synced to Storefront & POS.');
  }

  async function handleRenameCategory(id: string) {
    if (!editingName.trim()) return;
    onError('');
    const res = await apiFetch(`/catalog/categories/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ name: editingName.trim() }),
    });
    if (!res.success) {
      onError(res.error?.message ?? 'Failed to rename category');
      return;
    }
    setEditingId(null);
    await onChanged('Category renamed.');
  }

  async function handleDeleteCategory(id: string, name: string) {
    onError('');
    const res = await apiFetch(`/catalog/categories/${id}`, { method: 'DELETE' });
    if (!res.success) {
      onError(res.error?.message ?? `Cannot delete "${name}"`);
      return;
    }
    await onChanged(`Removed unused category "${name}".`);
  }

  return (
    <div className="mt-6 grid gap-6 lg:grid-cols-3">
      <form
        onSubmit={handleCreateCategory}
        className="h-fit space-y-3 rounded-xl bg-white p-6 shadow-sm ring-1 ring-slate-200"
      >
        <h2 className="text-base font-bold text-slate-900">
          Add Category or Subcategory
        </h2>
        <p className="text-xs text-slate-500">
          Pick a parent department to create a subcategory under it, or leave as top-level for a new store department or occasion collection.
        </p>

        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-700">Parent Category</label>
          <select
            value={catParentId}
            onChange={(e) => setCatParentId(e.target.value)}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          >
            <option value="">Top-Level Category (New Department / Occasion)</option>
            {mainCategories.map((c) => (
              <option key={c.id} value={c.id}>
                Subcategory under: {c.name}
              </option>
            ))}
          </select>
        </div>

        {!catParentId ? (
          <label className="flex items-center gap-2 text-xs text-slate-700">
            <input
              type="checkbox"
              checked={isOccasion}
              onChange={(e) => setIsOccasion(e.target.checked)}
            />
            Mark as Occasion-Based Collection (e.g. Wedding, Corporate)
          </label>
        ) : null}

        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-700">Category Name</label>
          <input
            type="text"
            required
            placeholder={catParentId ? 'e.g. Custom Gold Plated Pens' : 'e.g. Silver Return Gifts'}
            value={catName}
            onChange={(e) => setCatName(e.target.value)}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
        </div>

        <div className="space-y-1.5">
          <label className="block text-xs font-semibold text-slate-700">
            Category Photo (Optional)
          </label>
          <div className="flex items-center gap-2">
            <label className="cursor-pointer rounded-lg border border-gold-500 bg-gold-50 px-3 py-1.5 text-xs font-semibold text-navy-900 hover:bg-gold-100">
              {uploadingNewImg ? 'Uploading...' : 'Upload Photo'}
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                className="hidden"
                disabled={uploadingNewImg}
                onChange={handleNewCategoryPhoto}
              />
            </label>
            {catImageUrl ? (
              <button
                type="button"
                onClick={() => setCatImageUrl('')}
                className="text-xs text-rose-600 hover:underline"
              >
                Clear
              </button>
            ) : null}
          </div>
          <input
            type="text"
            placeholder="Or paste https://... or /uploads/... image URL"
            value={catImageUrl}
            onChange={(e) => setCatImageUrl(e.target.value)}
            className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
          />
          {resolveCategoryImageUrl(catImageUrl) ? (
            <img
              src={resolveCategoryImageUrl(catImageUrl) ?? undefined}
              alt="Category preview"
              className="h-16 w-16 rounded-lg border border-slate-200 object-cover"
            />
          ) : null}
        </div>

        <button
          type="submit"
          disabled={disabled}
          className="w-full rounded-lg bg-navy-900 px-4 py-2 text-sm font-semibold text-gold-400 hover:bg-navy-800 disabled:opacity-50"
        >
          {catParentId ? 'Add Subcategory' : 'Add Top-Level Category'}
        </button>
      </form>

      <div className="space-y-4 lg:col-span-2">
        <div className="rounded-xl bg-white p-6 shadow-sm ring-1 ring-slate-200">
          <h2 className="text-base font-bold text-slate-900">
            Departments &amp; Subcategories ({mainCategories.length})
          </h2>
          <p className="mt-1 text-xs text-slate-500">
            Click &quot;Image&quot; on any department, subcategory, or occasion to upload or update its photo.
          </p>
          <div className="mt-4 space-y-4">
            {mainCategories.map((main) => {
              const subs = categories.filter((c) => c.parentId === main.id);
              const prodCount = main._count?.products ?? 0;
              const mainImgSrc = resolveCategoryImageUrl(main.imageUrl);
              return (
                <div key={main.id} className="rounded-xl border border-slate-200 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        onClick={() => openImageEditor(main)}
                        title={`Change image for ${main.name}`}
                        className="group relative h-12 w-12 shrink-0 overflow-hidden rounded-lg border border-slate-200 bg-slate-50"
                      >
                        {mainImgSrc && !brokenImgIds[main.id] ? (
                          <img
                            src={mainImgSrc}
                            alt={main.name}
                            onError={() =>
                              setBrokenImgIds((prev) => ({ ...prev, [main.id]: true }))
                            }
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <span className="flex h-full w-full items-center justify-center text-[10px] font-bold text-slate-400">
                            No Img
                          </span>
                        )}
                      </button>

                      {editingId === main.id ? (
                        <div className="flex items-center gap-2">
                          <input
                            type="text"
                            value={editingName}
                            onChange={(e) => setEditingName(e.target.value)}
                            className="rounded border border-slate-300 px-2.5 py-1 text-sm"
                          />
                          <button
                            type="button"
                            onClick={() => void handleRenameCategory(main.id)}
                            className="rounded bg-navy-900 px-2.5 py-1 text-xs font-semibold text-gold-400"
                          >
                            Save
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingId(null)}
                            className="text-xs text-slate-500 hover:underline"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <div>
                          <span className="font-bold text-navy-900">{main.name}</span>
                          <span className="ml-2 text-xs text-slate-500">
                            ({subs.length} subcategories · {prodCount} direct products)
                          </span>
                        </div>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => openImageEditor(main)}
                        className="rounded border border-navy-200 bg-navy-50 px-2.5 py-1 text-[11px] font-semibold text-navy-900 hover:bg-navy-100"
                      >
                        {mainImgSrc ? 'Change Image' : 'Add Image'}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setCatParentId(main.id);
                          window.scrollTo({ top: 0, behavior: 'smooth' });
                        }}
                        className="rounded border border-gold-400 bg-gold-50 px-2.5 py-1 text-[11px] font-semibold text-navy-900 hover:bg-gold-100"
                      >
                        + Subcategory
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingId(main.id);
                          setEditingName(main.name);
                        }}
                        className="rounded border border-slate-200 px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50"
                      >
                        Rename
                      </button>
                      {subs.length === 0 && prodCount === 0 ? (
                        <button
                          type="button"
                          onClick={() => void handleDeleteCategory(main.id, main.name)}
                          className="rounded border border-rose-200 px-2.5 py-1 text-[11px] font-medium text-rose-700 hover:bg-rose-50"
                        >
                          Delete
                        </button>
                      ) : null}
                    </div>
                  </div>

                  {subs.length > 0 ? (
                    <div className="mt-3 flex flex-wrap gap-2">
                      {subs.map((sub) => {
                        const subImgSrc = resolveCategoryImageUrl(sub.imageUrl);
                        return (
                          <span
                            key={sub.id}
                            className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs text-navy-900"
                          >
                            {subImgSrc && !brokenImgIds[sub.id] ? (
                              <img
                                src={subImgSrc}
                                alt={sub.name}
                                onError={() =>
                                  setBrokenImgIds((prev) => ({ ...prev, [sub.id]: true }))
                                }
                                className="h-5 w-5 rounded-full border border-slate-300 object-cover"
                              />
                            ) : null}
                            <span>{sub.name}</span>
                            {sub._count?.products ? (
                              <span className="rounded-full bg-gold-100 px-1.5 text-[10px] font-bold text-navy-900">
                                {sub._count.products}
                              </span>
                            ) : null}
                            <button
                              type="button"
                              title={`Upload/change image for ${sub.name}`}
                              onClick={() => openImageEditor(sub)}
                              className="rounded bg-white px-1.5 py-0.5 text-[10px] font-semibold text-navy-800 ring-1 ring-slate-200 hover:bg-gold-50"
                            >
                              {subImgSrc ? 'Img' : '+Img'}
                            </button>
                            {!sub._count?.products ? (
                              <button
                                type="button"
                                title="Remove empty subcategory"
                                onClick={() => void handleDeleteCategory(sub.id, sub.name)}
                                className="text-[10px] text-slate-400 hover:text-rose-600"
                              >
                                ✕
                              </button>
                            ) : null}
                          </span>
                        );
                      })}
                    </div>
                  ) : null}
                </div>
              );
            })}
          </div>
        </div>

        {occasionCollections.length > 0 ? (
          <div className="rounded-xl bg-white p-6 shadow-sm ring-1 ring-slate-200">
            <h2 className="text-base font-bold text-slate-900">
              Occasion-Based Collections ({occasionCollections.length})
            </h2>
            <div className="mt-3 flex flex-wrap gap-2">
              {occasionCollections.map((occ) => {
                const occImgSrc = resolveCategoryImageUrl(occ.imageUrl);
                return (
                  <span
                    key={occ.id}
                    className="inline-flex items-center gap-1.5 rounded-full border border-gold-400/50 bg-gold-50 px-3 py-1 text-xs font-medium text-navy-900"
                  >
                    {occImgSrc && !brokenImgIds[occ.id] ? (
                      <img
                        src={occImgSrc}
                        alt={occ.name}
                        onError={() =>
                          setBrokenImgIds((prev) => ({ ...prev, [occ.id]: true }))
                        }
                        className="h-5 w-5 rounded-full border border-gold-400 object-cover"
                      />
                    ) : null}
                    <span>{occ.name}</span>
                    {occ._count?.products ? (
                      <span className="text-[10px] font-bold text-gold-700">
                        ({occ._count.products})
                      </span>
                    ) : null}
                    <button
                      type="button"
                      title={`Upload/change image for ${occ.name}`}
                      onClick={() => openImageEditor(occ)}
                      className="rounded bg-white px-1.5 py-0.5 text-[10px] font-semibold text-navy-800 ring-1 ring-gold-300 hover:bg-gold-100"
                    >
                      {occImgSrc ? 'Img' : '+Img'}
                    </button>
                  </span>
                );
              })}
            </div>
          </div>
        ) : null}
      </div>

      {imageModalCat ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4">
          <div className="w-full max-w-md space-y-4 rounded-2xl bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-base font-bold text-navy-900">Category Image</h3>
                <p className="text-xs text-slate-500">{imageModalCat.name}</p>
              </div>
              <button
                type="button"
                onClick={() => setImageModalCat(null)}
                className="text-xs font-semibold text-slate-500 hover:text-slate-800"
              >
                Close
              </button>
            </div>

            <div className="flex items-center gap-4">
              <div className="flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-slate-200 bg-slate-50">
                {resolveCategoryImageUrl(modalImageUrl) ? (
                  <img
                    src={resolveCategoryImageUrl(modalImageUrl) ?? undefined}
                    alt={imageModalCat.name}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <span className="text-[11px] font-semibold text-slate-400">No Image</span>
                )}
              </div>
              <div className="space-y-2">
                <label className="inline-block cursor-pointer rounded-lg bg-gold-500 px-3.5 py-2 text-xs font-bold text-navy-950 hover:bg-gold-400">
                  {uploadingModalImg ? 'Uploading...' : 'Choose Photo'}
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    className="hidden"
                    disabled={uploadingModalImg || savingImage}
                    onChange={handleModalPhotoUpload}
                  />
                </label>
                <p className="text-[11px] text-slate-500">
                  Supports PNG, JPG, WebP (up to 4 MB) or direct URL below.
                </p>
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Image URL
              </label>
              <input
                type="text"
                placeholder="https://... or /uploads/categories/..."
                value={modalImageUrl}
                onChange={(e) => setModalImageUrl(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
              />
            </div>

            <div className="flex items-center justify-between gap-2 pt-2">
              {imageModalCat.imageUrl ? (
                <button
                  type="button"
                  disabled={savingImage}
                  onClick={() => void handleSaveCategoryImage(null)}
                  className="rounded-lg border border-rose-200 px-3 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-50 disabled:opacity-50"
                >
                  Remove Image
                </button>
              ) : (
                <span />
              )}
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setImageModalCat(null)}
                  className="rounded-lg border border-slate-200 px-3.5 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={savingImage || uploadingModalImg || !modalImageUrl.trim()}
                  onClick={() => void handleSaveCategoryImage(modalImageUrl)}
                  className="rounded-lg bg-navy-900 px-4 py-2 text-xs font-semibold text-gold-400 hover:bg-navy-800 disabled:opacity-50"
                >
                  {savingImage ? 'Saving...' : 'Save Image'}
                </button>
              </div>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
