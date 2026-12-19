'use client';

import { useState } from 'react';
import { apiFetch } from '../lib/api';

export interface ManagedCategoryItem {
  id: string;
  name: string;
  slug: string;
  parentId: string | null;
  description?: string | null;
  _count?: { products: number; children: number };
}

interface AdminCategoryManagerProps {
  categories: ManagedCategoryItem[];
  disabled: boolean;
  onChanged: (msg: string) => Promise<void>;
  onError: (msg: string) => void;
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
  const [isOccasion, setIsOccasion] = useState(false);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingName, setEditingName] = useState('');

  const mainCategories = categories.filter(
    (c) => !c.parentId && c.description !== 'Occasion-Based Collection',
  );
  const occasionCollections = categories.filter(
    (c) => !c.parentId && c.description === 'Occasion-Based Collection',
  );

  async function handleCreateCategory(e: React.FormEvent) {
    e.preventDefault();
    onError('');
    const res = await apiFetch('/catalog/categories', {
      method: 'POST',
      body: JSON.stringify({
        name: catName.trim(),
        parentId: catParentId || null,
        ...(!catParentId && isOccasion ? { description: 'Occasion-Based Collection' } : {}),
      }),
    });
    if (!res.success) {
      onError(res.error?.message ?? 'Failed to create category');
      return;
    }
    setCatName('');
    setCatParentId('');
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
          <div className="mt-4 space-y-4">
            {mainCategories.map((main) => {
              const subs = categories.filter((c) => c.parentId === main.id);
              const prodCount = main._count?.products ?? 0;
              return (
                <div key={main.id} className="rounded-xl border border-slate-200 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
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
                    <div className="flex items-center gap-2">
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
                      {subs.map((sub) => (
                        <span
                          key={sub.id}
                          className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-xs text-navy-900"
                        >
                          <span>{sub.name}</span>
                          {sub._count?.products ? (
                            <span className="rounded-full bg-gold-100 px-1.5 text-[10px] font-bold text-navy-900">
                              {sub._count.products}
                            </span>
                          ) : (
                            <button
                              type="button"
                              title="Remove empty subcategory"
                              onClick={() => void handleDeleteCategory(sub.id, sub.name)}
                              className="text-[10px] text-slate-400 hover:text-rose-600"
                            >
                              ✕
                            </button>
                          )}
                        </span>
                      ))}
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
              {occasionCollections.map((occ) => (
                <span
                  key={occ.id}
                  className="inline-flex items-center gap-1.5 rounded-full border border-gold-400/50 bg-gold-50 px-3 py-1 text-xs font-medium text-navy-900"
                >
                  {occ.name}
                  {occ._count?.products ? (
                    <span className="text-[10px] font-bold text-gold-700">({occ._count.products})</span>
                  ) : null}
                </span>
              ))}
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}
