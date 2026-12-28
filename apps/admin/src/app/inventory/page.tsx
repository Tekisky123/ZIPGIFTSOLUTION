'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { canViewPurchaseCost } from '@gso/shared';
import { BrandLogo, StatusBadge } from '@gso/ui';
import { BarcodePrintModal, type PrintableVariantItem } from '../../components/BarcodePrintModal';
import { PaginationBar } from '../../components/PaginationBar';
import { apiFetch } from '../../lib/api';
import { useAdminAuthStore } from '../../stores/auth-store';

interface BalanceRow {
  id: string;
  onHandQty: string;
  reservedQty: string;
  damagedQty: string;
  availableQty: string;
  avgLandedCost: string;
  stockValue: number;
  isLowStock: boolean;
  branch: { id: string; code: string; name: string };
  warehouse: { id: string; code: string; name: string };
  variant: {
    id: string;
    sku: string;
    variantName: string;
    sellingPrice: string;
    product: { name: string };
    barcodes?: Array<{ barcode: string }>;
  };
}

interface LedgerRow {
  id: string;
  transactionType: string;
  quantityDelta: string;
  previousOnHand: string;
  newOnHand: string;
  unitCost: string;
  referenceCode: string;
  negativeStockOverride: boolean;
  createdAt: string;
  warehouse: { code: string };
  variant: { sku: string; product: { name: string } };
  createdBy: { fullName: string } | null;
}

interface ValuationSummary {
  totalSkus: number;
  totalUnits: number;
  totalCostValue: number;
  totalRetailValue: number;
  lowStockCount: number;
}

interface BranchOption {
  id: string;
  code: string;
  name: string;
  warehouses: Array<{ id: string; code: string; name: string; isPrimaryForBranch: boolean }>;
}

interface CatalogProductVariantOption {
  variantId: string;
  productName: string;
  variantName: string;
  sku: string;
  purchasePrice: string;
  availableQty: number;
}

export default function AdminInventoryPage() {
  const user = useAdminAuthStore((s) => s.user);
  const allowCost = canViewPurchaseCost(user?.permissions ?? [], user?.roles ?? []);
  const [tab, setTab] = useState<'balances' | 'restock' | 'ledger'>('balances');
  const [balances, setBalances] = useState<BalanceRow[]>([]);
  const [ledger, setLedger] = useState<LedgerRow[]>([]);
  const [valuation, setValuation] = useState<ValuationSummary | null>(null);
  const [branches, setBranches] = useState<BranchOption[]>([]);
  const [catalogVariants, setCatalogVariants] = useState<CatalogProductVariantOption[]>([]);
  const [lowStockOnly, setLowStockOnly] = useState(false);
  const [balPage, setBalPage] = useState(1);
  const [balPageSize, setBalPageSize] = useState(10);
  const [balTotal, setBalTotal] = useState(0);
  const [balTotalPages, setBalTotalPages] = useState(1);
  const [ledPage, setLedPage] = useState(1);
  const [ledPageSize, setLedPageSize] = useState(20);
  const [ledTotal, setLedTotal] = useState(0);
  const [ledTotalPages, setLedTotalPages] = useState(1);

  // Add / Adjust Stock Form State
  const [actionMode, setActionMode] = useState<'ADD_STOCK' | 'ADJUST_COUNT'>('ADD_STOCK');
  const [branchId, setBranchId] = useState('');
  const [warehouseId, setWarehouseId] = useState('');
  const [variantId, setVariantId] = useState('');
  const [quantity, setQuantity] = useState('10');
  const [unitCost, setUnitCost] = useState('0');
  const [reason, setReason] = useState<
    'PHYSICAL_COUNT' | 'DAMAGE' | 'THEFT_LOSS' | 'EXPIRED' | 'FOUND' | 'OPENING_CORRECTION'
  >('PHYSICAL_COUNT');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [printItems, setPrintItems] = useState<PrintableVariantItem[] | null>(null);
  const [receiveRequestId, setReceiveRequestId] = useState(() =>
    typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : `rcv-${Date.now()}`
  );
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  async function loadInventory() {
    setError(null);
    const [balRes, ledRes, valRes, brRes, prodRes] = await Promise.all([
      apiFetch<BalanceRow[]>(
        `/inventory/balances?lowStockOnly=${lowStockOnly}&page=${balPage}&limit=${balPageSize}`
      ),
      apiFetch<LedgerRow[]>(`/inventory/ledger?page=${ledPage}&limit=${ledPageSize}`),
      apiFetch<ValuationSummary>('/inventory/valuation'),
      apiFetch<BranchOption[]>('/branches'),
      apiFetch<
        Array<{
          id: string;
          name: string;
          variants: Array<{
            id: string;
            variantName: string;
            sku: string;
            purchasePrice: string;
            inventoryBalances?: Array<{ availableQty: string | number }>;
          }>;
        }>
      >('/catalog/products?limit=100'),
    ]);

    if (!balRes.success) {
      setError(balRes.error?.message ?? 'Unable to load inventory');
      return;
    }
    if (!prodRes.success) {
      setError(prodRes.error?.message ?? 'Unable to load catalog variants for restock');
    }

    setBalances(balRes.data ?? []);
    setBalTotal(balRes.meta?.total ?? (balRes.data?.length ?? 0));
    setBalTotalPages(Math.max(1, balRes.meta?.totalPages ?? 1));
    if (ledRes.success && ledRes.data) {
      setLedger(ledRes.data);
      setLedTotal(ledRes.meta?.total ?? ledRes.data.length);
      setLedTotalPages(Math.max(1, ledRes.meta?.totalPages ?? 1));
    }
    if (valRes.success && valRes.data) setValuation(valRes.data);

    if (brRes.success && brRes.data && brRes.data.length > 0) {
      setBranches(brRes.data);
      if (!branchId) {
        const defaultBranch = brRes.data[0]!;
        setBranchId(defaultBranch.id);
        const primaryWh =
          defaultBranch.warehouses.find((w) => w.isPrimaryForBranch) ??
          defaultBranch.warehouses[0];
        if (primaryWh) setWarehouseId(primaryWh.id);
      }
    }

    if (prodRes.success && prodRes.data) {
      const flat: CatalogProductVariantOption[] = [];
      for (const p of prodRes.data) {
        for (const v of p.variants) {
          const avail = v.inventoryBalances?.reduce((s, b) => s + Number(b.availableQty), 0) ?? 0;
          flat.push({
            variantId: v.id,
            productName: p.name,
            variantName: v.variantName,
            sku: v.sku,
            purchasePrice: v.purchasePrice,
            availableQty: avail,
          });
        }
      }
      setCatalogVariants(flat);

      const urlVariantId =
        typeof window !== 'undefined'
          ? new URLSearchParams(window.location.search).get('variantId')
          : null;
      const target =
        (urlVariantId ? flat.find((f) => f.variantId === urlVariantId) : null) ??
        flat.find((f) => f.availableQty <= 0) ??
        flat[0];

      if (target && !variantId) {
        setVariantId(target.variantId);
        setUnitCost(target.purchasePrice);
        if (urlVariantId) setTab('restock');
      }
    }
  }

  useEffect(() => {
    if (user) {
      void loadInventory();
    }
  }, [user, lowStockOnly, balPage, balPageSize, ledPage, ledPageSize]);

  const activeBranch = useMemo(
    () => branches.find((b) => b.id === branchId) ?? branches[0] ?? null,
    [branches, branchId],
  );

  const selectedVariant = useMemo(
    () => catalogVariants.find((v) => v.variantId === variantId) ?? null,
    [catalogVariants, variantId],
  );

  function prefillRestockVariant(vId: string, preferredMode: 'ADD_STOCK' | 'ADJUST_COUNT' = 'ADD_STOCK') {
    const match = catalogVariants.find((v) => v.variantId === vId);
    setVariantId(vId);
    setActionMode(preferredMode);
    if (match) {
      setUnitCost(match.purchasePrice);
      setQuantity(preferredMode === 'ADD_STOCK' ? '10' : String(match.availableQty));
    }
    setTab('restock');
    setError(null);
    setSuccessMsg(null);
  }

  async function handleSubmitStockMovement(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);

    if (!branchId || !warehouseId || !variantId) {
      setError('Please select Branch, Warehouse, and Product SKU.');
      return;
    }

    const qtyNum = Number(quantity);
    if (Number.isNaN(qtyNum) || (actionMode === 'ADD_STOCK' ? qtyNum <= 0 : qtyNum < 0)) {
      setError(
        actionMode === 'ADD_STOCK'
          ? 'Added stock quantity must be greater than 0.'
          : 'Counted stock quantity cannot be negative.',
      );
      return;
    }

    setSubmitting(true);
    try {
      if (actionMode === 'ADD_STOCK') {
        const res = await apiFetch<{ referenceCode: string; availableQty: number }>('/inventory/receive', {
          method: 'POST',
          body: JSON.stringify({
            branchId,
            warehouseId,
            variantId,
            quantity: qtyNum,
            ...(allowCost ? { unitCost: Math.max(0, Number(unitCost) || 0) } : {}),
            idempotencyKey: receiveRequestId,
            notes: notes.trim() || `Received stock via Admin Inventory (${selectedVariant?.sku ?? ''})`,
          }),
        });
        if (!res.success || !res.data) {
          setError(res.error?.message ?? 'Failed to add stock');
          return;
        }
        setReceiveRequestId(
          typeof crypto !== 'undefined' && crypto.randomUUID
            ? crypto.randomUUID()
            : `rcv-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`
        );
        setSuccessMsg(
          `Received +${qtyNum} units of ${selectedVariant?.productName ?? 'item'} (Available: ${res.data.availableQty} · Ref: ${res.data.referenceCode}). Synced to Storefront & POS!`,
        );
      } else {
        const res = await apiFetch<{ adjustmentNo: string }>('/inventory/adjustments', {
          method: 'POST',
          body: JSON.stringify({
            branchId,
            warehouseId,
            reason,
            notes: notes.trim() || `Physical count adjustment (${reason})`,
            items: [
              {
                variantId,
                countedQty: qtyNum,
              },
            ],
          }),
        });
        if (!res.success || !res.data) {
          setError(res.error?.message ?? 'Failed to adjust stock');
          return;
        }
        setSuccessMsg(
          `Stock count updated to ${qtyNum} units for ${selectedVariant?.productName ?? 'item'} (Adjustment: ${res.data.adjustmentNo}).`,
        );
      }

      setNotes('');
      await loadInventory();
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="mx-auto max-w-6xl px-4 py-8">
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-5">
        <BrandLogo subtitle="Centralized Inventory & Stock Ledger" />
        <div className="flex items-center gap-4 text-sm font-medium">
          <Link href="/catalog" className="text-navy-900 hover:text-gold-600 hover:underline">
            Catalog
          </Link>
          <Link href="/purchases" className="text-navy-900 hover:text-gold-600 hover:underline">
            Purchases
          </Link>
          <Link href="/" className="text-navy-900 hover:text-gold-600 hover:underline">
            ← Dashboard
          </Link>
        </div>
      </header>

      {!user ? (
        <div className="mt-8 rounded-xl bg-white p-6 text-sm text-slate-600 shadow-sm ring-1 ring-slate-200">
          Please{' '}
          <Link href="/login" className="font-semibold text-gold-600 hover:underline">
            sign in
          </Link>{' '}
          to view branch inventory and update stock via the ledger.
        </div>
      ) : (
        <>
          {error ? (
            <div className="mt-4 rounded-lg bg-rose-50 p-3 text-sm text-rose-700">{error}</div>
          ) : null}
          {successMsg ? (
            <div className="mt-4 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm font-medium text-emerald-800">
              {successMsg}
            </div>
          ) : null}

          {valuation ? (
            <section className="mt-6 grid gap-4 sm:grid-cols-4">
              <div className="rounded-xl bg-white p-4 shadow-sm ring-1 ring-slate-200">
                <div className="text-xs text-slate-500">Total Units On Hand</div>
                <div className="mt-1 text-2xl font-bold text-slate-900">{valuation.totalUnits}</div>
              </div>
              {allowCost ? (
                <div className="rounded-xl bg-white p-4 shadow-sm ring-1 ring-slate-200">
                  <div className="text-xs text-slate-500">Stock Valuation (Cost)</div>
                  <div className="mt-1 text-2xl font-bold text-slate-900">
                    ₹{(valuation.totalCostValue ?? 0).toLocaleString('en-IN')}
                  </div>
                </div>
              ) : null}
              <div className="rounded-xl bg-white p-4 shadow-sm ring-1 ring-slate-200">
                <div className="text-xs text-slate-500">Retail Value</div>
                <div className="mt-1 text-2xl font-bold text-slate-900">
                  ₹{valuation.totalRetailValue.toLocaleString('en-IN')}
                </div>
              </div>
              <div className="rounded-xl bg-white p-4 shadow-sm ring-1 ring-slate-200">
                <div className="text-xs text-slate-500">Low-Stock Alerts</div>
                <div className="mt-1 text-2xl font-bold text-gold-600">{valuation.lowStockCount}</div>
              </div>
            </section>
          ) : null}

          <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setTab('balances')}
                className={`rounded-lg px-4 py-2 text-xs font-semibold ${
                  tab === 'balances'
                    ? 'bg-navy-900 text-gold-400'
                    : 'border border-slate-300 bg-white text-slate-700'
                }`}
              >
                Stock Balances
              </button>
              <button
                type="button"
                onClick={() => setTab('restock')}
                className={`rounded-lg px-4 py-2 text-xs font-semibold ${
                  tab === 'restock'
                    ? 'bg-navy-900 text-gold-400'
                    : 'border border-gold-400 bg-gold-50 text-navy-900 hover:bg-gold-100'
                }`}
              >
                + Restock / Adjust Stock
              </button>
              <button
                type="button"
                onClick={() => setTab('ledger')}
                className={`rounded-lg px-4 py-2 text-xs font-semibold ${
                  tab === 'ledger'
                    ? 'bg-navy-900 text-gold-400'
                    : 'border border-slate-300 bg-white text-slate-700'
                }`}
              >
                Immutable Stock Ledger
              </button>
            </div>
            {tab === 'balances' ? (
              <label className="flex items-center gap-2 text-xs font-medium text-slate-700">
                <input
                  type="checkbox"
                  checked={lowStockOnly}
                  onChange={(e) => {
                    setLowStockOnly(e.target.checked);
                    setBalPage(1);
                  }}
                />
                Low-stock / Out-of-stock items only
              </label>
            ) : null}
          </div>

          {tab === 'restock' ? (
            <form
              onSubmit={(e) => void handleSubmitStockMovement(e)}
              className="mt-4 space-y-5 rounded-xl bg-white p-6 shadow-sm ring-1 ring-slate-200"
            >
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4">
                <div>
                  <h2 className="text-base font-bold text-navy-900">
                    Update Out-of-Stock / Physical Stock (Ledger Tracked)
                  </h2>
                  <p className="mt-1 text-xs text-slate-600">
                    Authorized roles: <strong>Owner</strong>, <strong>Super Admin</strong>,{' '}
                    <strong>Manager</strong>, and <strong>Inventory Staff</strong>. Every stock change records an immutable audit ledger transaction and syncs immediately to Storefront &amp; POS.
                  </p>
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setActionMode('ADD_STOCK')}
                    className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${
                      actionMode === 'ADD_STOCK'
                        ? 'bg-navy-900 text-gold-400'
                        : 'border border-slate-300 text-navy-900'
                    }`}
                  >
                    + Add Stock Units
                  </button>
                  <button
                    type="button"
                    onClick={() => setActionMode('ADJUST_COUNT')}
                    className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${
                      actionMode === 'ADJUST_COUNT'
                        ? 'bg-navy-900 text-gold-400'
                        : 'border border-slate-300 text-navy-900'
                    }`}
                  >
                    Set Exact Count / Damage Write-Off
                  </button>
                </div>
              </div>

              <div className="grid gap-4 md:grid-cols-2">
                <label className="space-y-1 text-xs font-semibold text-navy-900">
                  <span>Branch *</span>
                  <select
                    required
                    value={branchId}
                    onChange={(e) => {
                      const nextId = e.target.value;
                      setBranchId(nextId);
                      const br = branches.find((b) => b.id === nextId);
                      const wh =
                        br?.warehouses.find((w) => w.isPrimaryForBranch) ?? br?.warehouses[0];
                      if (wh) setWarehouseId(wh.id);
                    }}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-normal"
                  >
                    {branches.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name} ({b.code})
                      </option>
                    ))}
                  </select>
                </label>

                <label className="space-y-1 text-xs font-semibold text-navy-900">
                  <span>Warehouse / Stock Location *</span>
                  <select
                    required
                    value={warehouseId}
                    onChange={(e) => setWarehouseId(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-normal"
                  >
                    {(activeBranch?.warehouses ?? []).map((w) => (
                      <option key={w.id} value={w.id}>
                        {w.name} ({w.code})
                      </option>
                    ))}
                  </select>
                </label>

                <label className="space-y-1 text-xs font-semibold text-navy-900 md:col-span-2">
                  <span>Select Product / Variant (Out-of-stock items shown cleanly) *</span>
                  <select
                    required
                    value={variantId}
                    onChange={(e) => {
                      const id = e.target.value;
                      setVariantId(id);
                      const match = catalogVariants.find((v) => v.variantId === id);
                      if (match) setUnitCost(match.purchasePrice);
                    }}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-normal"
                  >
                    {catalogVariants.length === 0 ? (
                      <option value="">No products loaded — click Refresh / check sign in</option>
                    ) : (
                      catalogVariants.map((v) => (
                        <option key={v.variantId} value={v.variantId}>
                          {v.productName} ({v.variantName}) · {v.sku} — Current Stock:{' '}
                          {v.availableQty <= 0 ? 'OUT OF STOCK (0)' : v.availableQty}
                        </option>
                      ))
                    )}
                  </select>
                </label>

                <label className="space-y-1 text-xs font-semibold text-navy-900">
                  <span>
                    {actionMode === 'ADD_STOCK'
                      ? 'Quantity to Add (+) *'
                      : 'Actual Physical Counted Quantity *'}
                  </span>
                  <input
                    type="number"
                    min={actionMode === 'ADD_STOCK' ? 1 : 0}
                    step="1"
                    required
                    value={quantity}
                    onChange={(e) => setQuantity(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal"
                  />
                </label>

                {actionMode === 'ADD_STOCK' ? (
                  allowCost ? (
                    <label className="space-y-1 text-xs font-semibold text-navy-900">
                      <span>Purchase / Landed Cost per Unit (₹) *</span>
                      <input
                        type="number"
                        min={0}
                        step="0.01"
                        required
                        value={unitCost}
                        onChange={(e) => setUnitCost(e.target.value)}
                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal"
                      />
                    </label>
                  ) : null
                ) : (
                  <label className="space-y-1 text-xs font-semibold text-navy-900">
                    <span>Adjustment Reason *</span>
                    <select
                      value={reason}
                      onChange={(e) => setReason(e.target.value as typeof reason)}
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-normal"
                    >
                      <option value="PHYSICAL_COUNT">Physical Stock Count</option>
                      <option value="OPENING_CORRECTION">Opening Stock Correction</option>
                      <option value="FOUND">Found Extra Stock</option>
                      <option value="DAMAGE">Damaged / Broken Write-Off</option>
                      <option value="THEFT_LOSS">Shrinkage / Theft Loss</option>
                      <option value="EXPIRED">Expired Food / Confectionery</option>
                    </select>
                  </label>
                )}

                <label className="space-y-1 text-xs font-semibold text-navy-900 md:col-span-2">
                  <span>Reference / Notes (Optional)</span>
                  <input
                    type="text"
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="e.g. New Nanded supplier batch received / rack recount"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal"
                  />
                </label>
              </div>

              <div className="flex justify-end border-t border-slate-100 pt-4">
                <button
                  type="submit"
                  disabled={submitting}
                  className="rounded-xl bg-navy-900 px-6 py-2.5 text-sm font-semibold text-gold-400 hover:bg-navy-800 disabled:opacity-50"
                >
                  {submitting
                    ? 'Posting to Inventory Ledger...'
                    : actionMode === 'ADD_STOCK'
                      ? 'Add Stock to Ledger →'
                      : 'Post Stock Adjustment →'}
                </button>
              </div>
            </form>
          ) : (
            <div className="mt-4 overflow-x-auto rounded-xl bg-white p-6 shadow-sm ring-1 ring-slate-200">
              {tab === 'balances' ? (
                <>
                  <table className="w-full text-left text-sm">
                    <thead className="border-b border-slate-200 text-xs uppercase text-slate-500">
                      <tr>
                        <th className="py-2">Product / SKU</th>
                        <th className="py-2">Branch / Warehouse</th>
                        <th className="py-2 text-right">On Hand</th>
                        <th className="py-2 text-right">Reserved</th>
                        <th className="py-2 text-right">Available</th>
                        {allowCost ? <th className="py-2 text-right">Avg Cost</th> : null}
                        {allowCost ? <th className="py-2 text-right">Valuation</th> : null}
                        <th className="py-2 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {balances.length === 0 ? (
                        <tr>
                          <td colSpan={8} className="py-6 text-center text-sm text-slate-500">
                            No stock balances match the current filter.
                          </td>
                        </tr>
                      ) : (
                        balances.map((b) => {
                          const avail = Number(b.availableQty);
                          return (
                            <tr key={b.id}>
                              <td className="py-3">
                                <div className="font-medium text-slate-900">
                                  {b.variant.product.name}
                                </div>
                                <div className="font-mono text-xs text-slate-500">{b.variant.sku}</div>
                              </td>
                              <td className="py-3 text-xs text-slate-600">
                                {b.branch.code} / {b.warehouse.code}
                              </td>
                              <td className="py-3 text-right">{b.onHandQty}</td>
                              <td className="py-3 text-right">{b.reservedQty}</td>
                              <td className="py-3 text-right font-semibold">
                                {b.availableQty}{' '}
                                {avail <= 0 ? (
                                  <StatusBadge label="Out of Stock" tone="danger" />
                                ) : b.isLowStock ? (
                                  <StatusBadge label="Low" tone="warning" />
                                ) : null}
                              </td>
                              {allowCost ? <td className="py-3 text-right">₹{b.avgLandedCost ?? 0}</td> : null}
                              {allowCost ? (
                                <td className="py-3 text-right font-semibold">₹{b.stockValue ?? 0}</td>
                              ) : null}
                              <td className="py-3 text-right">
                                <div className="flex justify-end gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setPrintItems([
                                        {
                                          variantId: b.variant.id,
                                          productName: b.variant.product.name,
                                          variantName: b.variant.variantName,
                                          sku: b.variant.sku,
                                          barcode: b.variant.barcodes?.[0]?.barcode ?? b.variant.sku,
                                          sellingPrice: Number(b.variant.sellingPrice ?? 0),
                                          stockQty: Math.max(1, Math.round(avail)),
                                        },
                                      ])
                                    }
                                    className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-navy-900 hover:bg-slate-50"
                                  >
                                    Reprint
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => prefillRestockVariant(b.variant.id, 'ADD_STOCK')}
                                    className="rounded-lg border border-gold-400 bg-gold-50 px-2.5 py-1 text-xs font-semibold text-navy-900 hover:bg-gold-100"
                                  >
                                    + Restock
                                  </button>
                                </div>
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                  <PaginationBar
                    page={balPage}
                    pageSize={balPageSize}
                    total={balTotal}
                    totalPages={balTotalPages}
                    itemLabel="stock items"
                    pageSizeOptions={[10, 20, 50]}
                    onPageChange={setBalPage}
                    onPageSizeChange={(next) => {
                      setBalPageSize(next);
                      setBalPage(1);
                    }}
                  />
                </>
              ) : (
                <>
                  <table className="w-full text-left text-sm">
                    <thead className="border-b border-slate-200 text-xs uppercase text-slate-500">
                      <tr>
                        <th className="py-2">Time</th>
                        <th className="py-2">Product / SKU</th>
                        <th className="py-2">Type</th>
                        <th className="py-2 text-right">Delta</th>
                        <th className="py-2 text-right">Prev → New</th>
                        <th className="py-2">Reference</th>
                        <th className="py-2">User</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {ledger.length === 0 ? (
                        <tr>
                          <td colSpan={7} className="py-6 text-center text-sm text-slate-500">
                            No stock ledger transactions recorded yet.
                          </td>
                        </tr>
                      ) : (
                        ledger.map((l) => (
                          <tr key={l.id}>
                            <td className="py-2.5 text-xs text-slate-500">
                              {new Date(l.createdAt).toLocaleString()}
                            </td>
                            <td className="py-2.5">
                              <div className="text-xs font-medium text-slate-900">
                                {l.variant.product.name}
                              </div>
                              <div className="font-mono text-xs text-slate-500">{l.variant.sku}</div>
                            </td>
                            <td className="py-2.5 font-mono text-xs">{l.transactionType}</td>
                            <td className="py-2.5 text-right font-semibold">{l.quantityDelta}</td>
                            <td className="py-2.5 text-right text-xs">
                              {l.previousOnHand} → {l.newOnHand}
                            </td>
                            <td className="py-2.5 font-mono text-xs">{l.referenceCode}</td>
                            <td className="py-2.5 text-xs">
                              {l.createdBy?.fullName ?? 'Guest / System'}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                  <PaginationBar
                    page={ledPage}
                    pageSize={ledPageSize}
                    total={ledTotal}
                    totalPages={ledTotalPages}
                    itemLabel="ledger entries"
                    pageSizeOptions={[10, 20, 50]}
                    onPageChange={setLedPage}
                    onPageSizeChange={(next) => {
                      setLedPageSize(next);
                      setLedPage(1);
                    }}
                  />
                </>
              )}
            </div>
          )}
        </>
      )}

      {printItems ? (
        <BarcodePrintModal
          variants={printItems}
          defaultCopiesMode="ONE"
          onClose={() => setPrintItems(null)}
        />
      ) : null}
    </main>
  );
}
