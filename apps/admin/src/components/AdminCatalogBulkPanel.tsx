'use client';

import { useState } from 'react';
import { apiFetch, apiFetchBlob } from '../lib/api';
import { useAdminAuthStore } from '../stores/auth-store';

export interface BulkCategoryItem {
  id: string;
  name: string;
  slug: string;
  parentId: string | null;
}

export interface BulkGstSlabItem {
  id: string;
  name: string;
  hsnCode: string;
  ratePercent: string;
}

interface BulkDraftRow {
  key: string;
  name: string;
  categoryId: string;
  color: string;
  size: string;
  purchasePrice: string;
  mrp: string;
  sellingPrice: string;
  discountPrice: string;
  openingStock: string;
  isCustomizable: boolean;
}

interface AdminCatalogBulkPanelProps {
  categories: BulkCategoryItem[];
  gstSlabs: BulkGstSlabItem[];
  disabled: boolean;
  onSuccess: (msg: string) => Promise<void>;
  onError: (msg: string) => void;
}

const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000/api/v1';

function createEmptyRow(defaultCategoryId: string): BulkDraftRow {
  return {
    key: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    name: '',
    categoryId: defaultCategoryId,
    color: '',
    size: '',
    purchasePrice: '200',
    mrp: '499',
    sellingPrice: '399',
    discountPrice: '',
    openingStock: '10',
    isCustomizable: false,
  };
}

/** Multi-row manual bulk entry + CSV/Excel import/export workspace. */
export function AdminCatalogBulkPanel({
  categories,
  gstSlabs,
  disabled,
  onSuccess,
  onError,
}: AdminCatalogBulkPanelProps) {
  const mainCategories = categories.filter((c) => !c.parentId && c.slug !== 'test');
  const [defaultMainId, setDefaultMainId] = useState('');
  const resolvedMainId = defaultMainId || mainCategories[0]?.id || '';
  const subCategoriesForMain = categories.filter((c) => c.parentId === resolvedMainId);
  const [defaultSubId, setDefaultSubId] = useState('');
  const effectiveDefaultCatId = defaultSubId || resolvedMainId || categories[0]?.id || '';

  const [defaultGstId, setDefaultGstId] = useState(gstSlabs[0]?.id ?? '');
  const [rows, setRows] = useState<BulkDraftRow[]>(() => [
    createEmptyRow(effectiveDefaultCatId),
    createEmptyRow(effectiveDefaultCatId),
    createEmptyRow(effectiveDefaultCatId),
  ]);
  const [savingBulk, setSavingBulk] = useState(false);

  const [uploadingFile, setUploadingFile] = useState(false);
  const [importResult, setImportResult] = useState<{
    totalRows: number;
    successRows: number;
    failedRows: number;
    errors: Array<{ row: number; message: string }>;
  } | null>(null);

  function updateRow(key: string, patch: Partial<BulkDraftRow>) {
    setRows((prev) => prev.map((r) => (r.key === key ? { ...r, ...patch } : r)));
  }

  function applyDefaultCategoryToAll(targetCatId: string) {
    if (!targetCatId) return;
    setRows((prev) => prev.map((r) => ({ ...r, categoryId: targetCatId })));
  }

  async function handleSaveBulkRows(e: React.FormEvent) {
    e.preventDefault();
    onError('');
    const filled = rows.filter((r) => r.name.trim().length > 0);
    if (filled.length === 0) {
      onError('Enter at least one product name in the bulk table.');
      return;
    }

    const activeBranchId = useAdminAuthStore.getState().activeBranchId;
    const gstId = defaultGstId || gstSlabs[0]?.id;
    if (!gstId) {
      onError('No GST slab loaded. Please refresh.');
      return;
    }

    setSavingBulk(true);
    try {
      const payload = {
        items: filled.map((r) => ({
          name: r.name.trim(),
          categoryId: r.categoryId || effectiveDefaultCatId,
          gstSlabId: gstId,
          ...(activeBranchId && activeBranchId !== 'ALL'
            ? { openingStockBranchId: activeBranchId }
            : {}),
          isCustomizable: r.isCustomizable,
          variants: [
            {
              variantName: [r.color, r.size].filter(Boolean).join(' / ') || 'Standard',
              color: r.color.trim() || undefined,
              size: r.size.trim() || undefined,
              purchasePrice: Number(r.purchasePrice || 0),
              mrp: Number(r.mrp || 0),
              sellingPrice: Number(r.sellingPrice || 0),
              discountPrice:
                r.discountPrice.trim() && Number(r.discountPrice) > 0
                  ? Number(r.discountPrice)
                  : null,
              openingStock: Math.max(0, Number(r.openingStock || 0)),
            },
          ],
        })),
      };

      const res = await apiFetch<{
        totalRows: number;
        createdCount: number;
        failedCount: number;
        errors: Array<{ row: number; name: string; message: string }>;
      }>('/catalog/products/bulk', {
        method: 'POST',
        body: JSON.stringify(payload),
      });

      if (!res.success || !res.data) {
        onError(res.error?.message ?? 'Bulk creation failed');
        return;
      }

      if (res.data.failedCount > 0) {
        onError(
          `Created ${res.data.createdCount} items; ${res.data.failedCount} failed: ${res.data.errors.map((err: { row: number; name: string; message: string }) => `Row ${err.row} (${err.name}): ${err.message}`).join('; ')}`,
        );
      }

      if (res.data.createdCount > 0) {
        setRows([
          createEmptyRow(effectiveDefaultCatId),
          createEmptyRow(effectiveDefaultCatId),
          createEmptyRow(effectiveDefaultCatId),
        ]);
        await onSuccess(
          `Created ${res.data.createdCount} products with SKUs, barcodes, and opening stock!`,
        );
      }
    } finally {
      setSavingBulk(false);
    }
  }

  async function handleDownloadCsv(endpoint: string, filename: string) {
    const res = await apiFetchBlob(endpoint);
    if (!res.ok) {
      onError(res.message);
      return;
    }
    const url = URL.createObjectURL(res.blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  async function handleFileUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    const ext = file.name.toLowerCase().endsWith('.xlsx') ? 'xlsx' : 'csv';
    const contentType =
      ext === 'xlsx'
        ? 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
        : 'text/csv';

    setUploadingFile(true);
    setImportResult(null);
    onError('');

    try {
      const state = useAdminAuthStore.getState();
      const buffer = await file.arrayBuffer();
      const res = await fetch(`${API_BASE}/catalog/import?format=${ext}`, {
        method: 'POST',
        headers: {
          'Content-Type': contentType,
          ...(state.accessToken ? { Authorization: `Bearer ${state.accessToken}` } : {}),
        },
        body: buffer,
        credentials: 'include',
      });
      const json = (await res.json()) as {
        success: boolean;
        data?: {
          totalRows: number;
          successRows: number;
          failedRows: number;
          errors: Array<{ row: number; message: string }>;
        };
        error?: { message: string };
      };
      if (!json.success || !json.data) {
        onError(json.error?.message ?? 'CSV/Excel import failed');
        return;
      }
      setImportResult(json.data);
      if (json.data.successRows > 0) {
        await onSuccess(
          `Imported ${json.data.successRows} of ${json.data.totalRows} rows from ${file.name}!`,
        );
      }
    } catch {
      onError('Network error while uploading spreadsheet.');
    } finally {
      setUploadingFile(false);
    }
  }

  return (
    <div className="mt-6 space-y-6">
      {/* Quick Multi-Row Bulk Entry Grid */}
      <form
        onSubmit={handleSaveBulkRows}
        className="rounded-xl bg-white p-6 shadow-sm ring-1 ring-slate-200"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              Quick Multi-Item Bulk Entry (No Excel Required)
            </h2>
            <p className="text-xs text-slate-500">
              Add many products in one batch with Main Category, Subcategory, GST, and Opening Stock.
              Items go live on Storefront &amp; POS immediately.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() =>
                setRows((prev) => [
                  ...prev,
                  createEmptyRow(effectiveDefaultCatId),
                  createEmptyRow(effectiveDefaultCatId),
                  createEmptyRow(effectiveDefaultCatId),
                ])
              }
              className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-navy-900 hover:bg-slate-50"
            >
              + Add 3 Rows
            </button>
            <button
              type="submit"
              disabled={disabled || savingBulk}
              className="rounded-lg bg-navy-900 px-4 py-1.5 text-xs font-bold text-gold-400 hover:bg-navy-800 disabled:opacity-50"
            >
              {savingBulk ? 'Saving Batch...' : `Save All Items (${rows.filter((r) => r.name.trim()).length})`}
            </button>
          </div>
        </div>

        {/* Shared Batch Defaults */}
        <div className="mt-4 grid gap-3 rounded-xl bg-slate-50 p-3 sm:grid-cols-4">
          <div>
            <label className="mb-1 block text-[11px] font-semibold text-slate-600">
              Default Main Category
            </label>
            <select
              value={resolvedMainId}
              onChange={(e) => {
                const nextMain = e.target.value;
                setDefaultMainId(nextMain);
                const firstSub = categories.find((c) => c.parentId === nextMain)?.id ?? '';
                setDefaultSubId(firstSub);
                applyDefaultCategoryToAll(firstSub || nextMain);
              }}
              className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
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
              Default Subcategory
            </label>
            <select
              value={defaultSubId}
              onChange={(e) => {
                setDefaultSubId(e.target.value);
                applyDefaultCategoryToAll(e.target.value || resolvedMainId);
              }}
              className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
            >
              <option value="">Direct under {mainCategories.find((c) => c.id === resolvedMainId)?.name ?? 'Main'}</option>
              {subCategoriesForMain.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-[11px] font-semibold text-slate-600">
              Batch GST Slab
            </label>
            <select
              value={defaultGstId || gstSlabs[0]?.id || ''}
              onChange={(e) => setDefaultGstId(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
            >
              {gstSlabs.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} (HSN {s.hsnCode})
                </option>
              ))}
            </select>
          </div>
          <div className="flex items-end">
            <button
              type="button"
              onClick={() => applyDefaultCategoryToAll(effectiveDefaultCatId)}
              className="w-full rounded-lg border border-gold-500/60 bg-gold-50 px-3 py-1.5 text-xs font-semibold text-navy-900 hover:bg-gold-100"
            >
              Apply Category to All Rows
            </button>
          </div>
        </div>

        {/* Editable Rows */}
        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[820px] text-left text-xs">
            <thead className="border-b border-slate-200 text-[11px] uppercase text-slate-500">
              <tr>
                <th className="py-2 pr-2">Product Name *</th>
                <th className="py-2 pr-2">Category / Subcategory</th>
                <th className="py-2 pr-2">Color</th>
                <th className="py-2 pr-2">Size</th>
                <th className="py-2 pr-2">Buy ₹</th>
                <th className="py-2 pr-2">MRP ₹</th>
                <th className="py-2 pr-2">Sell ₹</th>
                <th className="py-2 pr-2">Offer ₹</th>
                <th className="py-2 pr-2">Stock</th>
                <th className="py-2 pr-2 text-center">Custom</th>
                <th className="py-2" />
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rows.map((r) => (
                <tr key={r.key}>
                  <td className="py-2 pr-2">
                    <input
                      type="text"
                      placeholder="e.g. Velvet Rose Box"
                      value={r.name}
                      onChange={(e) => updateRow(r.key, { name: e.target.value })}
                      className="w-full rounded border border-slate-300 px-2 py-1.5 text-xs"
                    />
                  </td>
                  <td className="py-2 pr-2">
                    <select
                      value={r.categoryId || effectiveDefaultCatId}
                      onChange={(e) => updateRow(r.key, { categoryId: e.target.value })}
                      className="max-w-[180px] rounded border border-slate-300 px-2 py-1.5 text-xs"
                    >
                      {categories
                        .filter((c) => c.slug !== 'test')
                        .map((c) => {
                          const parent = c.parentId
                            ? categories.find((p) => p.id === c.parentId)
                            : null;
                          return (
                            <option key={c.id} value={c.id}>
                              {parent ? `${parent.name} › ${c.name}` : c.name}
                            </option>
                          );
                        })}
                    </select>
                  </td>
                  <td className="py-2 pr-2">
                    <input
                      type="text"
                      placeholder="Gold"
                      value={r.color}
                      onChange={(e) => updateRow(r.key, { color: e.target.value })}
                      className="w-20 rounded border border-slate-300 px-2 py-1.5 text-xs"
                    />
                  </td>
                  <td className="py-2 pr-2">
                    <input
                      type="text"
                      placeholder="Med"
                      value={r.size}
                      onChange={(e) => updateRow(r.key, { size: e.target.value })}
                      className="w-20 rounded border border-slate-300 px-2 py-1.5 text-xs"
                    />
                  </td>
                  <td className="py-2 pr-2">
                    <input
                      type="number"
                      min="0"
                      value={r.purchasePrice}
                      onChange={(e) => updateRow(r.key, { purchasePrice: e.target.value })}
                      className="w-20 rounded border border-slate-300 px-2 py-1.5 text-xs"
                    />
                  </td>
                  <td className="py-2 pr-2">
                    <input
                      type="number"
                      min="0"
                      value={r.mrp}
                      onChange={(e) => updateRow(r.key, { mrp: e.target.value })}
                      className="w-20 rounded border border-slate-300 px-2 py-1.5 text-xs"
                    />
                  </td>
                  <td className="py-2 pr-2">
                    <input
                      type="number"
                      min="1"
                      value={r.sellingPrice}
                      onChange={(e) => updateRow(r.key, { sellingPrice: e.target.value })}
                      className="w-20 rounded border border-slate-300 px-2 py-1.5 text-xs"
                    />
                  </td>
                  <td className="py-2 pr-2">
                    <input
                      type="number"
                      min="0"
                      placeholder="Opt"
                      value={r.discountPrice}
                      onChange={(e) => updateRow(r.key, { discountPrice: e.target.value })}
                      className="w-20 rounded border border-slate-300 px-2 py-1.5 text-xs"
                    />
                  </td>
                  <td className="py-2 pr-2">
                    <input
                      type="number"
                      min="0"
                      value={r.openingStock}
                      onChange={(e) => updateRow(r.key, { openingStock: e.target.value })}
                      className="w-16 rounded border border-slate-300 px-2 py-1.5 text-xs font-semibold"
                    />
                  </td>
                  <td className="py-2 pr-2 text-center">
                    <input
                      type="checkbox"
                      checked={r.isCustomizable}
                      onChange={(e) => updateRow(r.key, { isCustomizable: e.target.checked })}
                    />
                  </td>
                  <td className="py-2">
                    {rows.length > 1 ? (
                      <button
                        type="button"
                        onClick={() => setRows((prev) => prev.filter((item) => item.key !== r.key))}
                        className="text-rose-600 hover:underline"
                      >
                        ✕
                      </button>
                    ) : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </form>

      {/* Excel / CSV Bulk Upload & Export */}
      <div className="rounded-xl bg-white p-6 shadow-sm ring-1 ring-slate-200">
        <h2 className="text-base font-bold text-slate-900">
          Excel (.xlsx) &amp; CSV Bulk Import / Export
        </h2>
        <p className="mt-1 text-xs text-slate-500">
          Supports <span className="font-mono">name, category, subcategory, color, size, gstRate, purchasePrice, mrp, sellingPrice, discountPrice, openingStock, isCustomizable, imageUrl</span>.
        </p>

        <div className="mt-4 flex flex-wrap items-center gap-3">
          <button
            type="button"
            disabled={disabled}
            onClick={() => void handleDownloadCsv('/catalog/import-template', 'giftsolutiononline-import-template.csv')}
            className="rounded-lg border border-slate-300 px-3.5 py-2 text-xs font-semibold text-navy-900 hover:bg-slate-50 disabled:opacity-50"
          >
            Download Sample CSV Template
          </button>
          <button
            type="button"
            disabled={disabled}
            onClick={() => void handleDownloadCsv('/catalog/export', 'giftsolutiononline-catalog.csv')}
            className="rounded-lg border border-slate-300 px-3.5 py-2 text-xs font-semibold text-navy-900 hover:bg-slate-50 disabled:opacity-50"
          >
            Export Current Catalog CSV
          </button>
          <label className="cursor-pointer rounded-lg bg-gold-500 px-4 py-2 text-xs font-bold text-navy-950 hover:bg-gold-400">
            {uploadingFile ? 'Uploading...' : 'Upload .CSV or .XLSX File'}
            <input
              type="file"
              accept=".csv,.xlsx"
              disabled={disabled || uploadingFile}
              onChange={(e) => void handleFileUpload(e)}
              className="hidden"
            />
          </label>
        </div>

        {importResult ? (
          <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs">
            <div className="font-bold text-navy-900">
              Import Summary: {importResult.successRows} succeeded, {importResult.failedRows} failed (out of {importResult.totalRows})
            </div>
            {importResult.errors.length > 0 ? (
              <ul className="mt-2 list-disc pl-5 text-rose-700">
                {importResult.errors.slice(0, 10).map((err) => (
                  <li key={`${err.row}-${err.message}`}>
                    Row {err.row}: {err.message}
                  </li>
                ))}
              </ul>
            ) : null}
          </div>
        ) : null}
      </div>
    </div>
  );
}
