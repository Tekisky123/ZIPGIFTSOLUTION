'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import type { EditableProductItem } from '../AdminProductEditModal';
import type { PrintableVariantItem } from '../BarcodePrintModal';
import { resolveCatalogMediaUrl } from './ProductCreateDrawer';

export interface CatalogTableProductItem extends EditableProductItem {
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

interface ProductCatalogTableProps {
  products: CatalogTableProductItem[];
  userSignedIn: boolean;
  printingLabels: boolean;
  deletingId: string | null;
  hasActiveFilters: boolean;
  onEdit: (product: CatalogTableProductItem) => void;
  onPrintVariants: (variants: PrintableVariantItem[]) => void;
  onDelete: (product: CatalogTableProductItem) => Promise<void>;
  onResetFilters: () => void;
  onOpenCreateDrawer: () => void;
}

function ProductThumbnail({ url, alt }: { url?: string; alt: string }) {
  const [failed, setFailed] = useState(false);
  const imgRef = useRef<HTMLImageElement>(null);
  const resolved = resolveCatalogMediaUrl(url);

  useEffect(() => {
    setFailed(false);
  }, [url]);

  useEffect(() => {
    if (imgRef.current && imgRef.current.complete && imgRef.current.naturalWidth === 0) {
      setFailed(true);
    }
  }, [resolved]);

  if (!resolved || failed) {
    return (
      <div
        className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-400"
        title="No product photo available"
      >
        <svg
          className="h-5 w-5"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.6"
          aria-hidden="true"
        >
          <path d="M20 12v8a2 2 0 01-2 2H6a2 2 0 01-2-2v-8" />
          <path d="M2 7h20v5H2z" />
          <path d="M12 22V7" />
          <path d="M12 7H7.5a2.5 2.5 0 010-5C11 2 12 7 12 7z" />
          <path d="M12 7h4.5a2.5 2.5 0 000-5C13 2 12 7 12 7z" />
        </svg>
      </div>
    );
  }

  return (
    <img
      ref={imgRef}
      src={resolved}
      alt={alt}
      loading="lazy"
      onError={() => setFailed(true)}
      className="h-11 w-11 shrink-0 rounded-lg border border-slate-200 bg-white object-cover"
    />
  );
}

function StockIndicator({ qty }: { qty: number }) {
  if (qty <= 0) {
    return (
      <div className="inline-flex flex-col items-start gap-0.5">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-rose-50 px-2.5 py-0.5 text-[11px] font-semibold text-rose-700 ring-1 ring-rose-200/80">
          <span className="h-1.5 w-1.5 rounded-full bg-rose-500" />
          Out of stock
        </span>
        <span className="pl-1 text-[11px] tabular-nums text-slate-500">0 units</span>
      </div>
    );
  }

  if (qty <= 5) {
    return (
      <div className="inline-flex flex-col items-start gap-0.5">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800 ring-1 ring-amber-200/80">
          <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
          Low stock
        </span>
        <span className="pl-1 text-[11px] font-semibold tabular-nums text-amber-900">
          {qty} {qty === 1 ? 'unit' : 'units'}
        </span>
      </div>
    );
  }

  return (
    <div className="inline-flex flex-col items-start gap-0.5">
      <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700 ring-1 ring-emerald-200/80">
        <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
        In stock
      </span>
      <span className="pl-1 text-[11px] font-semibold tabular-nums text-slate-700">
        {qty} units
      </span>
    </div>
  );
}

function RowActions({
  product,
  availQty,
  userSignedIn,
  printingLabels,
  deleting,
  onEdit,
  onPrintVariants,
  onDelete,
}: {
  product: CatalogTableProductItem;
  availQty: number;
  userSignedIn: boolean;
  printingLabels: boolean;
  deleting: boolean;
  onEdit: (product: CatalogTableProductItem) => void;
  onPrintVariants: (variants: PrintableVariantItem[]) => void;
  onDelete: (product: CatalogTableProductItem) => Promise<void>;
}) {
  const [menuPos, setMenuPos] = useState<{ top: number; right: number } | null>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!menuPos) return;
    function handleOutside(e: MouseEvent) {
      const target = e.target as Node;
      if (
        menuRef.current &&
        !menuRef.current.contains(target) &&
        triggerRef.current &&
        !triggerRef.current.contains(target)
      ) {
        setMenuPos(null);
      }
    }
    function handleClose() {
      setMenuPos(null);
    }
    function handleEsc(e: KeyboardEvent) {
      if (e.key === 'Escape') setMenuPos(null);
    }
    document.addEventListener('mousedown', handleOutside);
    window.addEventListener('keydown', handleEsc);
    window.addEventListener('scroll', handleClose, true);
    window.addEventListener('resize', handleClose);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('keydown', handleEsc);
      window.removeEventListener('scroll', handleClose, true);
      window.removeEventListener('resize', handleClose);
    };
  }, [menuPos]);

  function toggleMenu() {
    if (menuPos) {
      setMenuPos(null);
      return;
    }
    const rect = triggerRef.current?.getBoundingClientRect();
    if (!rect) return;
    const menuHeight = 46;
    const openUpward = rect.bottom + menuHeight + 12 > window.innerHeight;
    setMenuPos({
      top: openUpward ? Math.max(8, rect.top - menuHeight - 6) : rect.bottom + 6,
      right: Math.max(8, window.innerWidth - rect.right),
    });
  }

  const primaryVariant = product.variants[0];

  function openPrintModal() {
    onPrintVariants(
      product.variants.map((v) => ({
        variantId: v.id,
        productName: product.name,
        variantName: v.variantName,
        sku: v.sku,
        barcode: v.barcodes[0]?.barcode ?? v.sku,
        sellingPrice: Number(v.discountPrice ?? v.sellingPrice),
        mrp: v.mrp ? Number(v.mrp) : undefined,
        stockQty:
          v.inventoryBalances?.reduce((s, b) => s + Number(b.availableQty), 0) ?? 0,
      })),
    );
  }

  return (
    <div className="inline-flex items-center justify-end gap-1.5 whitespace-nowrap">
      {primaryVariant ? (
        <Link
          href={`/inventory?variantId=${encodeURIComponent(primaryVariant.id)}`}
          title={
            availQty <= 0
              ? 'Out of stock — open Inventory to restock'
              : 'Restock or adjust inventory'
          }
          className={`inline-flex items-center gap-1 rounded-md border px-2.5 py-1.5 text-xs font-semibold transition ${
            availQty <= 0
              ? 'border-gold-400 bg-gold-50 text-navy-900 hover:bg-gold-100'
              : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50'
          }`}
        >
          <svg
            className="h-3.5 w-3.5 shrink-0"
            viewBox="0 0 20 20"
            fill="currentColor"
            aria-hidden="true"
          >
            <path d="M10 3a1 1 0 011 1v5h5a1 1 0 110 2h-5v5a1 1 0 11-2 0v-5H4a1 1 0 110-2h5V4a1 1 0 011-1z" />
          </svg>
          <span>Restock</span>
        </Link>
      ) : null}

      <button
        type="button"
        disabled={!userSignedIn}
        onClick={() => onEdit(product)}
        title="Edit product details, category & pricing"
        className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-navy-900 transition hover:border-slate-300 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-45"
      >
        <svg
          className="h-3.5 w-3.5 shrink-0 text-slate-500"
          viewBox="0 0 20 20"
          fill="currentColor"
          aria-hidden="true"
        >
          <path d="M13.586 3.586a2 2 0 112.828 2.828l-.793.793-2.828-2.828.793-.793zM11.379 5.793L3 14.172V17h2.828l8.38-8.379-2.83-2.828z" />
        </svg>
        <span>Edit</span>
      </button>

      {primaryVariant ? (
        <button
          type="button"
          disabled={!userSignedIn || printingLabels}
          onClick={openPrintModal}
          title="Print or reprint barcode labels"
          className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 transition hover:border-slate-300 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-45"
        >
          <svg
            className="h-3.5 w-3.5 shrink-0 text-slate-500"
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
          <span>Print / Reprint</span>
        </button>
      ) : null}

      {/* Three-dot action menu anchored in viewport so table overflow never clips it */}
      <button
        ref={triggerRef}
        type="button"
        aria-label={`More actions for ${product.name}`}
        aria-expanded={Boolean(menuPos)}
        title="More actions"
        onClick={toggleMenu}
        className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-slate-200 bg-white text-slate-500 transition hover:border-slate-300 hover:bg-slate-50 hover:text-navy-900"
      >
        <svg className="h-4 w-4" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
          <path d="M10 6a1.5 1.5 0 110-3 1.5 1.5 0 010 3zm0 5.5a1.5 1.5 0 110-3 1.5 1.5 0 010 3zm0 5.5a1.5 1.5 0 110-3 1.5 1.5 0 010 3z" />
        </svg>
      </button>

      {menuPos ? (
        <div
          ref={menuRef}
          role="menu"
          style={{ top: menuPos.top, right: menuPos.right }}
          className="fixed z-50 w-44 rounded-lg border border-slate-200 bg-white py-1 shadow-xl ring-1 ring-slate-900/5"
        >
          <button
            type="button"
            role="menuitem"
            disabled={!userSignedIn || deleting}
            onClick={() => {
              setMenuPos(null);
              void onDelete(product);
            }}
            className="flex w-full items-center gap-2 px-3 py-2 text-left text-xs font-semibold text-rose-700 transition hover:bg-rose-50 disabled:cursor-not-allowed disabled:opacity-45"
          >
            <svg
              className="h-3.5 w-3.5 shrink-0"
              viewBox="0 0 20 20"
              fill="currentColor"
              aria-hidden="true"
            >
              <path
                fillRule="evenodd"
                d="M9 2a1 1 0 00-.894.553L7.382 4H4a1 1 0 000 2v10a2 2 0 002 2h8a2 2 0 002-2V6a1 1 0 100-2h-3.382l-.724-1.447A1 1 0 0011 2H9zM7 8a1 1 0 012 0v6a1 1 0 11-2 0V8zm5-1a1 1 0 00-1 1v6a1 1 0 102 0V8a1 1 0 00-1-1z"
                clipRule="evenodd"
              />
            </svg>
            <span>{deleting ? 'Deleting...' : 'Delete Product'}</span>
          </button>
        </div>
      ) : null}
    </div>
  );
}

function formatPrice(val: string | number | undefined | null): string {
  const num = Number(val ?? 0);
  if (!Number.isFinite(num)) return '0';
  return Number.isInteger(num) ? String(num) : num.toFixed(2);
}

/**
 * Compact, full-width enterprise product catalog table (with responsive mobile card list).
 */
export function ProductCatalogTable({
  products,
  userSignedIn,
  printingLabels,
  deletingId,
  hasActiveFilters,
  onEdit,
  onPrintVariants,
  onDelete,
  onResetFilters,
  onOpenCreateDrawer,
}: ProductCatalogTableProps) {
  if (products.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center px-6 py-14 text-center">
        <div className="flex h-12 w-12 items-center justify-center rounded-full bg-slate-100 text-slate-400">
          <svg
            className="h-6 w-6"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.6"
            aria-hidden="true"
          >
            <path d="M21 21l-4.35-4.35" />
            <circle cx="11" cy="11" r="7" />
          </svg>
        </div>
        <h3 className="mt-3 text-sm font-bold text-slate-900">
          {hasActiveFilters ? 'No matching products found' : 'No products in catalog yet'}
        </h3>
        <p className="mt-1 max-w-sm text-xs text-slate-500">
          {hasActiveFilters
            ? 'Try adjusting your search query or switching category filters.'
            : 'Click + Add Product to create your first item with auto-generated SKU and barcode.'}
        </p>
        {hasActiveFilters ? (
          <button
            type="button"
            onClick={onResetFilters}
            className="mt-4 rounded-lg border border-slate-300 bg-white px-3.5 py-1.5 text-xs font-semibold text-navy-900 hover:bg-slate-50"
          >
            Clear Filters
          </button>
        ) : (
          <button
            type="button"
            onClick={onOpenCreateDrawer}
            className="mt-4 rounded-lg bg-navy-900 px-4 py-2 text-xs font-bold text-gold-400 hover:bg-navy-800"
          >
            + Add Product
          </button>
        )}
      </div>
    );
  }

  return (
    <>
      {/* Desktop & Tablet Table */}
      <div className="hidden overflow-x-auto md:block">
        <table className="min-w-full divide-y divide-slate-200 text-left">
          <thead className="bg-slate-50/90 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
            <tr>
              <th scope="col" className="px-4 py-3 sm:px-5">
                Product
              </th>
              <th scope="col" className="px-3 py-3">
                Category &amp; Subcategory
              </th>
              <th scope="col" className="px-3 py-3">
                SKU &amp; Barcode
              </th>
              <th scope="col" className="px-3 py-3">
                MRP &amp; Selling Price
              </th>
              <th scope="col" className="px-3 py-3">
                Stock &amp; Status
              </th>
              <th scope="col" className="px-4 py-3 text-right sm:px-5">
                Actions
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 bg-white text-sm">
            {products.map((p) => {
              const availQty = p.variants.reduce(
                (sum, v) =>
                  sum + (v.inventoryBalances ?? []).reduce((s, b) => s + Number(b.availableQty), 0),
                0,
              );
              const mainCatName = p.category.parent?.name ?? p.category.name;
              const subCatName = p.category.parent ? p.category.name : null;
              const primaryVariant = p.variants[0];
              const effectiveSell = Number(
                primaryVariant?.discountPrice ?? primaryVariant?.sellingPrice ?? 0,
              );
              const mrpNum = Number(primaryVariant?.mrp ?? 0);

              return (
                <tr key={p.id} className="transition-colors hover:bg-slate-50/75">
                  {/* Product Image & Name */}
                  <td className="px-4 py-3 sm:px-5">
                    <div className="flex items-center gap-3">
                      <ProductThumbnail url={p.images[0]?.url} alt={p.name} />
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="truncate font-semibold text-navy-900">{p.name}</span>
                          {p.status !== 'ACTIVE' ? (
                            <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold uppercase text-amber-800">
                              {p.status}
                            </span>
                          ) : null}
                        </div>
                        <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500">
                          {p.isCustomizable ? (
                            <span className="rounded bg-gold-50 px-1.5 py-0.5 text-[10px] font-semibold text-gold-700 ring-1 ring-gold-200">
                              Personalised
                            </span>
                          ) : null}
                          {p.variants.length > 1 ? (
                            <span>{p.variants.length} variants</span>
                          ) : primaryVariant?.variantName &&
                            primaryVariant.variantName !== 'Standard' ? (
                            <span>{primaryVariant.variantName}</span>
                          ) : null}
                        </div>
                      </div>
                    </div>
                  </td>

                  {/* Category & Subcategory */}
                  <td className="px-3 py-3 align-middle">
                    <div className="text-xs font-semibold text-slate-800">{mainCatName}</div>
                    <div className="mt-0.5 text-xs text-slate-500">
                      {subCatName ?? 'Direct category'}
                    </div>
                  </td>

                  {/* SKU & Barcode */}
                  <td className="px-3 py-3 align-middle">
                    <div className="space-y-1">
                      {p.variants.map((v) => (
                        <div key={v.id} className="leading-tight">
                          <div className="font-mono text-xs font-semibold text-slate-800">
                            {v.sku}
                          </div>
                          <div className="font-mono text-[11px] text-slate-500">
                            {v.barcodes[0]?.barcode ?? '—'}
                          </div>
                        </div>
                      ))}
                    </div>
                  </td>

                  {/* MRP & Selling Price */}
                  <td className="px-3 py-3 align-middle whitespace-nowrap">
                    {primaryVariant ? (
                      <div>
                        <div className="flex items-baseline gap-1.5">
                          <span className="text-sm font-bold tabular-nums text-navy-900">
                            ₹{formatPrice(effectiveSell)}
                          </span>
                          {primaryVariant.discountPrice &&
                          Number(primaryVariant.sellingPrice) > effectiveSell ? (
                            <span className="text-[11px] tabular-nums text-slate-400 line-through">
                              ₹{formatPrice(primaryVariant.sellingPrice)}
                            </span>
                          ) : null}
                        </div>
                        <div className="mt-0.5 text-[11px] tabular-nums text-slate-500">
                          {mrpNum > 0 ? (
                            <span className={mrpNum > effectiveSell ? 'line-through' : ''}>
                              MRP ₹{formatPrice(mrpNum)}
                            </span>
                          ) : (
                            <span>MRP —</span>
                          )}{' '}
                          · {p.gstSlab.name}
                        </div>
                      </div>
                    ) : (
                      <span className="text-xs text-slate-400">—</span>
                    )}
                  </td>

                  {/* Available Stock & Status */}
                  <td className="px-3 py-3 align-middle whitespace-nowrap">
                    <StockIndicator qty={availQty} />
                  </td>

                  {/* Actions */}
                  <td className="px-4 py-3 text-right align-middle sm:px-5">
                    <RowActions
                      product={p}
                      availQty={availQty}
                      userSignedIn={userSignedIn}
                      printingLabels={printingLabels}
                      deleting={deletingId === p.id}
                      onEdit={onEdit}
                      onPrintVariants={onPrintVariants}
                      onDelete={onDelete}
                    />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Mobile Compact Card List */}
      <div className="divide-y divide-slate-100 md:hidden">
        {products.map((p) => {
          const availQty = p.variants.reduce(
            (sum, v) =>
              sum + (v.inventoryBalances ?? []).reduce((s, b) => s + Number(b.availableQty), 0),
            0,
          );
          const catPath = p.category.parent
            ? `${p.category.parent.name} › ${p.category.name}`
            : p.category.name;
          const primaryVariant = p.variants[0];
          const effectiveSell = Number(
            primaryVariant?.discountPrice ?? primaryVariant?.sellingPrice ?? 0,
          );
          const mrpNum = Number(primaryVariant?.mrp ?? 0);

          return (
            <div key={p.id} className="space-y-2.5 p-4">
              <div className="flex items-start justify-between gap-3">
                <div className="flex min-w-0 items-start gap-3">
                  <ProductThumbnail url={p.images[0]?.url} alt={p.name} />
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-semibold text-navy-900">{p.name}</span>
                      {p.isCustomizable ? (
                        <span className="rounded bg-gold-50 px-1.5 py-0.5 text-[10px] font-semibold text-gold-700 ring-1 ring-gold-200">
                          Personalised
                        </span>
                      ) : null}
                      {p.status !== 'ACTIVE' ? (
                        <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-800">
                          {p.status}
                        </span>
                      ) : null}
                    </div>
                    <div className="mt-0.5 text-xs text-slate-500">
                      {catPath} · {p.gstSlab.name}
                    </div>
                  </div>
                </div>
                <StockIndicator qty={availQty} />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-slate-50 px-3 py-2 text-xs">
                <div className="space-y-0.5">
                  {p.variants.map((v) => (
                    <div key={v.id} className="font-mono text-[11px] text-slate-700">
                      {v.sku} · {v.barcodes[0]?.barcode ?? '—'}
                    </div>
                  ))}
                </div>
                {primaryVariant ? (
                  <div className="text-right">
                    <div className="text-sm font-bold tabular-nums text-navy-900">
                      ₹{formatPrice(effectiveSell)}
                    </div>
                    {mrpNum > 0 ? (
                      <div className="text-[11px] tabular-nums text-slate-500">
                        MRP ₹{formatPrice(mrpNum)}
                      </div>
                    ) : null}
                  </div>
                ) : null}
              </div>

              <div className="flex justify-end">
                <RowActions
                  product={p}
                  availQty={availQty}
                  userSignedIn={userSignedIn}
                  printingLabels={printingLabels}
                  deleting={deletingId === p.id}
                  onEdit={onEdit}
                  onPrintVariants={onPrintVariants}
                  onDelete={onDelete}
                />
              </div>
            </div>
          );
        })}
      </div>
    </>
  );
}
