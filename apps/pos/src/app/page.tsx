'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { calculateGstLine, DEFAULT_BRANCH_CONFIG } from '@gso/shared';
import { StatusBadge } from '@gso/ui';
import {
  exportPendingOutboxBackup,
  posDb,
  requestPersistentStorage,
  type CachedCatalogVariant,
  type CachedPosOffer,
  type PendingPosSale,
} from '../db/pos-db';
import { POS_API_BASE, posAuthorizedFetch } from '../lib/pos-api';
import {
  buildThermalReceiptHtml,
  printThermalReceipt80mm,
  type ThermalReceiptData,
} from '../services/receipt-printer';
import {
  enqueueOfflineSale,
  pullCatalogToLocal,
  syncPendingOutbox,
  type PosBranchContext,
} from '../services/sync-engine';
import { usePosAuthStore } from '../stores/pos-auth-store';

interface CartLine {
  variant: CachedCatalogVariant;
  quantity: number;
  discountAmount: number;
}

const API_ORIGIN = POS_API_BASE.replace(/\/api\/v1$/, '');

function resolveMediaUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  if (url.startsWith('/')) return `${API_ORIGIN}${url}`;
  return url;
}

function computeOfferDiscount(offer: CachedPosOffer, subtotal: number): number {
  if (subtotal < offer.minOrderAmount || subtotal <= 0) return 0;
  if (offer.discountType === 'PERCENT') {
    const pct = Math.round((subtotal * offer.discountValue) / 100);
    return Math.min(offer.maxDiscountAmount ?? pct, pct, subtotal);
  }
  return Math.min(offer.discountValue, subtotal);
}

export default function PosTerminalPage() {
  const { user, accessToken, clearSession } = usePosAuthStore();
  const barcodeInputRef = useRef<HTMLInputElement>(null);

  const [isOnline, setIsOnline] = useState(true);
  const [branchCtx, setBranchCtx] = useState<PosBranchContext | null>(null);
  const [catalog, setCatalog] = useState<CachedCatalogVariant[]>([]);
  const [offers, setOffers] = useState<CachedPosOffer[]>([]);
  const [appliedCoupon, setAppliedCoupon] = useState<CachedPosOffer | null>(null);
  const [selectedCategory, setSelectedCategory] = useState<string>('ALL');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(6);
  const [barcodeInput, setBarcodeInput] = useState('');
  const [cart, setCart] = useState<CartLine[]>([]);
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [customerAddress, setCustomerAddress] = useState('');
  const [customerErrors, setCustomerErrors] = useState<{
    name?: string;
    phone?: string;
    address?: string;
  }>({});
  const [orderDiscount, setOrderDiscount] = useState('0');
  const [paymentMode, setPaymentMode] = useState<'CASH' | 'UPI' | 'CARD' | 'SPLIT'>('CASH');
  const [splitCash, setSplitCash] = useState('0');
  const [splitUpi, setSplitUpi] = useState('0');
  const [splitCard, setSplitCard] = useState('0');
  const [pendingCount, setPendingCount] = useState(0);
  const [conflictCount, setConflictCount] = useState(0);
  const [activeCashSessionId, setActiveCashSessionId] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [scannedPreview, setScannedPreview] = useState<CachedCatalogVariant | null>(null);
  const [cameraScanOpen, setCameraScanOpen] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const [lastReceipt, setLastReceipt] = useState<ThermalReceiptData | null>(null);
  const [showReceiptModal, setShowReceiptModal] = useState(false);

  async function refreshLocalState() {
    const [items, offerRows, metaCtx, allOutbox] = await Promise.all([
      posDb.catalog.toArray(),
      posDb.offers.toArray(),
      posDb.meta.get('branchContext'),
      posDb.outbox.toArray(),
    ]);
    setCatalog(items);
    setOffers(offerRows);
    if (metaCtx?.value) setBranchCtx(metaCtx.value as PosBranchContext);
    setPendingCount(
      allOutbox.filter((o) => o.syncStatus === 'PENDING' || o.syncStatus === 'FAILED').length,
    );
    setConflictCount(allOutbox.filter((o) => o.syncStatus === 'CONFLICT_FLAGGED').length);
  }

  async function syncAll() {
    if (!accessToken) return;
    try {
      const syncRes = await syncPendingOutbox(accessToken);
      const catRes = await pullCatalogToLocal(accessToken, branchCtx?.branchId);
      setBranchCtx(catRes.branch);
      await refreshLocalState();
      if (syncRes.syncedCount > 0 || syncRes.conflictCount > 0) {
        setStatusMsg(
          `Synced ${syncRes.syncedCount} offline bills (${syncRes.conflictCount} stock conflicts flagged)`,
        );
      }
    } catch {
      // Remain operational offline
    }
  }

  useEffect(() => {
    void requestPersistentStorage();
    void refreshLocalState();
    setIsOnline(typeof navigator !== 'undefined' ? navigator.onLine : true);

    const onOnline = () => {
      setIsOnline(true);
      void syncAll();
    };
    const onOffline = () => setIsOnline(false);

    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'F2') {
        e.preventDefault();
        barcodeInputRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKeyDown);

    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [accessToken]);

  useEffect(() => {
    if (accessToken && isOnline) {
      void syncAll();
      posAuthorizedFetch('/pos/sessions/active', {}, accessToken)
        .then((r) => r.json())
        .then((j: { success: boolean; data?: { id: string } | null }) => {
          if (j.success && j.data) setActiveCashSessionId(j.data.id);
        })
        .catch(() => undefined);
    }
  }, [accessToken, isOnline]);

  function addToCart(variant: CachedCatalogVariant) {
    if (variant.availableQty <= 0) {
      setStatusMsg(`Out of stock: ${variant.productName} has 0 units available.`);
      return;
    }

    const existing = cart.find((l) => l.variant.variantId === variant.variantId);
    if (existing && existing.quantity >= variant.availableQty) {
      setStatusMsg(
        `Maximum available stock reached for ${variant.productName} (${variant.availableQty} left).`,
      );
      return;
    }

    setStatusMsg(null);
    setCart((prev) => {
      const idx = prev.findIndex((l) => l.variant.variantId === variant.variantId);
      if (idx >= 0) {
        return prev.map((l, i) => (i === idx ? { ...l, quantity: l.quantity + 1 } : l));
      }
      return [...prev, { variant, quantity: 1, discountAmount: 0 }];
    });
  }

  async function processScannedCode(rawCode: string) {
    const code = rawCode.trim();
    if (!code) return;

    let match = catalog.find(
      (v) => v.barcodes.includes(code) || v.sku.toLowerCase() === code.toLowerCase(),
    );

    if (!match && isOnline && accessToken) {
      try {
        const res = await posAuthorizedFetch(
          `/catalog/barcodes/lookup/${encodeURIComponent(code)}`,
          {},
          accessToken,
        );
        const json = (await res.json()) as {
          success: boolean;
          data?: {
            barcode: string;
            variant?: {
              id: string;
              sku: string;
              variantName: string;
              mrp: string | number;
              sellingPrice: string | number;
              discountPrice?: string | number | null;
              barcodes?: Array<{ barcode: string }>;
              inventoryBalances?: Array<{ branchId: string; availableQty: string | number }>;
              product: {
                id: string;
                name: string;
                isTaxInclusive: boolean;
                category?: { name: string };
                gstSlab?: { hsnCode: string; ratePercent: string | number };
                images?: Array<{ url: string }>;
              };
            };
          };
        };
        if (res.ok && json.success && json.data?.variant) {
          const v = json.data.variant;
          const regularPrice = Number(v.sellingPrice);
          const discPrice =
            v.discountPrice !== undefined && v.discountPrice !== null
              ? Number(v.discountPrice)
              : null;
          const branchId = branchCtx?.branchId;
          const availQty = (v.inventoryBalances ?? [])
            .filter((b) => !branchId || b.branchId === branchId)
            .reduce((sum, b) => sum + Number(b.availableQty), 0);

          const liveItem: CachedCatalogVariant = {
            variantId: v.id,
            productId: v.product.id,
            productName: v.product.name,
            variantName: v.variantName,
            categoryName: v.product.category?.name ?? 'Gifts',
            sku: v.sku,
            barcodes: (v.barcodes ?? []).map((b) => b.barcode),
            imageUrl: v.product.images?.[0]?.url ?? null,
            mrp: Number(v.mrp),
            regularPrice,
            discountPrice: discPrice,
            sellingPrice: discPrice ?? regularPrice,
            gstRatePercent: Number(v.product.gstSlab?.ratePercent ?? 18),
            hsnCode: v.product.gstSlab?.hsnCode ?? '9999',
            isTaxInclusive: v.product.isTaxInclusive,
            availableQty: availQty,
          };
          await posDb.catalog.put(liveItem);
          setCatalog((prev) => [
            liveItem,
            ...prev.filter((item) => item.variantId !== liveItem.variantId),
          ]);
          match = liveItem;
        }
      } catch {
        // Offline or network lookup skipped cleanly
      }
    }

    if (!match) {
      setStatusMsg(`No product found for barcode/SKU: ${code}`);
      return;
    }

    setScannedPreview(match);
    if (match.availableQty <= 0) {
      setStatusMsg(`Out of stock: ${match.productName} (0 units available)`);
      setBarcodeInput('');
      return;
    }
    addToCart(match);
    setBarcodeInput('');
  }

  function handleBarcodeSubmit(e: React.FormEvent) {
    e.preventDefault();
    void processScannedCode(barcodeInput);
  }

  useEffect(() => {
    if (!cameraScanOpen) return;
    let cancelled = false;
    let stream: MediaStream | null = null;
    let intervalId: ReturnType<typeof setInterval> | null = null;

    async function startCamera() {
      setCameraError(null);
      const nav = typeof navigator !== 'undefined' ? navigator : null;
      if (!nav?.mediaDevices?.getUserMedia) {
        setCameraError('Camera access unavailable on this browser. Use USB scanner (F2) or type SKU.');
        return;
      }
      const BarcodeDet = (window as unknown as {
        BarcodeDetector?: new (opts: { formats: string[] }) => {
          detect: (src: HTMLVideoElement) => Promise<Array<{ rawValue?: string }>>;
        };
      }).BarcodeDetector;

      try {
        stream = await nav.mediaDevices.getUserMedia({
          video: { facingMode: 'environment' },
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play();
        }
        if (!BarcodeDet) {
          setCameraError(
            'Auto barcode detection is not supported in this browser; scan with USB scanner or enter SKU manually.'
          );
          return;
        }
        const detector = new BarcodeDet({
          formats: ['code_128', 'ean_13', 'ean_8', 'upc_a', 'qr_code'],
        });
        intervalId = setInterval(() => {
          if (!videoRef.current || videoRef.current.readyState < 2) return;
          detector
            .detect(videoRef.current)
            .then((codes) => {
              const found = codes[0]?.rawValue?.trim();
              if (found && !cancelled) {
                setCameraScanOpen(false);
                void processScannedCode(found);
              }
            })
            .catch(() => undefined);
        }, 450);
      } catch {
        setCameraError('Camera permission denied or no camera available. Use USB scanner or SKU search.');
      }
    }

    void startCamera();
    return () => {
      cancelled = true;
      if (intervalId) clearInterval(intervalId);
      if (stream) stream.getTracks().forEach((t) => t.stop());
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cameraScanOpen]);

  const billSummary = useMemo(() => {
    let cgst = 0;
    let sgst = 0;
    let rawTotal = 0;
    let itemOfferSavingsTotal = 0;
    const stateCode = branchCtx?.stateCode ?? DEFAULT_BRANCH_CONFIG.STATE_CODE;

    for (const line of cart) {
      const regPrice = line.variant.regularPrice ?? line.variant.mrp;
      if (regPrice > line.variant.sellingPrice) {
        itemOfferSavingsTotal += (regPrice - line.variant.sellingPrice) * line.quantity;
      }
      const gst = calculateGstLine({
        unitPrice: line.variant.sellingPrice,
        quantity: line.quantity,
        discountAmount: line.discountAmount,
        gstRatePercent: line.variant.gstRatePercent,
        isTaxInclusive: line.variant.isTaxInclusive,
        originStateCode: stateCode,
        destinationStateCode: stateCode,
      });
      cgst += gst.cgstAmount;
      sgst += gst.sgstAmount;
      rawTotal += gst.lineTotal;
    }

    const billDisc = appliedCoupon
      ? computeOfferDiscount(appliedCoupon, rawTotal)
      : Number(orderDiscount) || 0;
    const grandTotal = Math.round(Math.max(0, rawTotal - billDisc));
    return {
      rawTotal: Number(rawTotal.toFixed(2)),
      itemOfferSavingsTotal: Number(itemOfferSavingsTotal.toFixed(2)),
      cgst: Number(cgst.toFixed(2)),
      sgst: Number(sgst.toFixed(2)),
      billDiscount: billDisc,
      grandTotal,
    };
  }, [cart, orderDiscount, appliedCoupon, branchCtx]);

  async function handleCompleteSale() {
    if (cart.length === 0 || !branchCtx || !user) return;

    const cleanName = customerName.trim();
    const cleanPhone = customerPhone.replace(/\s+/g, '').trim();
    const cleanAddress = customerAddress.trim();
    const nextErrors: { name?: string; phone?: string; address?: string } = {};

    if (cleanName.length < 2) {
      nextErrors.name = 'Required (min 2 chars)';
    }
    if (!/^(\+91)?[6-9]\d{9}$/.test(cleanPhone)) {
      nextErrors.phone = 'Valid 10-digit Indian mobile required';
    }
    if (cleanAddress.length < 5) {
      nextErrors.address = 'Required (min 5 chars)';
    }

    if (Object.keys(nextErrors).length > 0) {
      setCustomerErrors(nextErrors);
      setStatusMsg('Please fill compulsory Customer Name, Mobile Number, and Address.');
      return;
    }
    setCustomerErrors({});

    const clientTxId = crypto.randomUUID();
    const payments: Array<{ method: 'CASH' | 'UPI' | 'CARD'; amount: number }> =
      paymentMode === 'SPLIT'
        ? [
            ...(Number(splitCash) > 0 ? [{ method: 'CASH' as const, amount: Number(splitCash) }] : []),
            ...(Number(splitUpi) > 0 ? [{ method: 'UPI' as const, amount: Number(splitUpi) }] : []),
            ...(Number(splitCard) > 0 ? [{ method: 'CARD' as const, amount: Number(splitCard) }] : []),
          ]
        : [{ method: paymentMode, amount: billSummary.grandTotal }];

    const payload = {
      clientTxId,
      branchId: branchCtx.branchId,
      warehouseId: branchCtx.defaultWarehouseId,
      cashSessionId: activeCashSessionId,
      customerName: cleanName,
      customerPhone: cleanPhone,
      customerAddress: cleanAddress,
      couponCode: appliedCoupon?.code,
      orderDiscountAmount: billSummary.billDiscount,
      posOfflineCreatedAt: new Date().toISOString(),
      items: cart.map((l) => ({
        variantId: l.variant.variantId,
        quantity: l.quantity,
        discountAmount: l.discountAmount,
      })),
      payments,
    };

    const receiptLines = cart.map((l) => ({
      name: `${l.variant.productName} (${l.variant.variantName})`,
      qty: l.quantity,
      regularPrice: l.variant.regularPrice ?? l.variant.mrp,
      price: l.variant.sellingPrice,
      total: Number((l.variant.sellingPrice * l.quantity - l.discountAmount).toFixed(2)),
    }));

    let completedOrderNo = `POS-OFF-${clientTxId.slice(0, 8).toUpperCase()}`;
    let offlineSaved = false;

    if (isOnline && accessToken) {
      try {
        const res = await posAuthorizedFetch(
          '/pos/checkout',
          {
            method: 'POST',
            body: JSON.stringify(payload),
          },
          accessToken,
        );
        const json = (await res.json()) as {
          success: boolean;
          data?: { order: { orderNumber: string } };
          error?: { message: string };
        };
        if (json.success && json.data) {
          completedOrderNo = json.data.order.orderNumber;
        } else {
          setStatusMsg(
            res.status === 401
              ? 'Session expired. Please click Cashier Sign In at the top right to reconnect.'
              : json.error?.message ?? 'Checkout failed',
          );
          return;
        }
      } catch {
        offlineSaved = true;
      }
    } else {
      offlineSaved = true;
    }

    if (offlineSaved) {
      const pendingSale: PendingPosSale = {
        ...payload,
        registerId: branchCtx.registerId,
        syncStatus: 'PENDING',
        receiptSnapshot: {
          orderNumber: completedOrderNo,
          couponCode: appliedCoupon?.code,
          discountTotal: billSummary.billDiscount,
          itemOfferSavingsTotal: billSummary.itemOfferSavingsTotal,
          grandTotal: billSummary.grandTotal,
          cgstTotal: billSummary.cgst,
          sgstTotal: billSummary.sgst,
          lines: receiptLines,
        },
      };
      await enqueueOfflineSale(pendingSale);
    }

    const receiptData: ThermalReceiptData = {
      storeName: branchCtx.branchName,
      branchCode: branchCtx.branchCode,
      orderNumber: completedOrderNo,
      issuedAt: new Date().toISOString(),
      cashierName: user.fullName,
      customerName: cleanName,
      customerPhone: cleanPhone,
      customerAddress: cleanAddress,
      lines: receiptLines,
      couponCode: appliedCoupon?.code,
      itemOfferSavingsTotal: billSummary.itemOfferSavingsTotal,
      discountTotal: billSummary.billDiscount,
      cgstTotal: billSummary.cgst,
      sgstTotal: billSummary.sgst,
      grandTotal: billSummary.grandTotal,
      payments,
      isOfflineReceipt: offlineSaved,
    };

    setLastReceipt(receiptData);
    setShowReceiptModal(true);
    printThermalReceipt80mm(receiptData);

    setCart([]);
    setCustomerName('');
    setCustomerPhone('');
    setCustomerAddress('');
    setCustomerErrors({});
    setAppliedCoupon(null);
    setOrderDiscount('0');
    setStatusMsg(
      offlineSaved
        ? `Offline bill ${completedOrderNo} saved to outbox & previewed`
        : `Bill ${completedOrderNo} completed`,
    );
    if (!offlineSaved && accessToken) {
      await pullCatalogToLocal(accessToken, branchCtx.branchId).catch(() => undefined);
    }
    await refreshLocalState();
  }

  async function handleExportBackup() {
    const jsonText = await exportPendingOutboxBackup();
    const blob = new Blob([jsonText], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `gso-pos-outbox-${Date.now()}.json`;
    a.click();
  }

  // Strictly hide 0-quantity / out-of-stock products from POS counter catalog
  const inStockCatalog = useMemo(() => catalog.filter((v) => v.availableQty > 0), [catalog]);
  const hiddenOutOfStockCount = catalog.length - inStockCatalog.length;

  const categories = useMemo(
    () => ['ALL', ...Array.from(new Set(inStockCatalog.map((v) => v.categoryName)))],
    [inStockCatalog],
  );

  const filteredCatalog = useMemo(() => {
    const q = search.trim().toLowerCase();
    return inStockCatalog.filter((v) => {
      const catOk = selectedCategory === 'ALL' || v.categoryName === selectedCategory;
      const queryOk =
        !q ||
        v.productName.toLowerCase().includes(q) ||
        v.variantName.toLowerCase().includes(q) ||
        v.sku.toLowerCase().includes(q) ||
        v.barcodes.some((b) => b.includes(q));
      return catOk && queryOk;
    });
  }, [inStockCatalog, selectedCategory, search]);

  useEffect(() => {
    setPage(1);
  }, [search, selectedCategory, pageSize]);

  const totalPages = Math.max(1, Math.ceil(filteredCatalog.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const pageStart = (safePage - 1) * pageSize;
  const paginatedCatalog = useMemo(
    () => filteredCatalog.slice(pageStart, pageStart + pageSize),
    [filteredCatalog, pageStart, pageSize],
  );

  const totalUnits = cart.reduce((sum, l) => sum + l.quantity, 0);

  return (
    <div className="flex min-h-screen flex-col bg-navy-950 pb-8 text-slate-100">
      {/* Slim Top POS Header */}
      <header className="shrink-0 border-b border-gold-500/30 bg-navy-900 px-4 py-2.5">
        <div className="mx-auto flex max-w-[1600px] flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-navy-950 text-xs font-black text-gold-400 ring-1 ring-gold-500/50">
              GS
            </div>
            <div>
              <div className="text-base font-bold leading-tight text-white">
                GiftSolution<span className="text-gold-400">Online</span> POS
              </div>
              <div className="text-[11px] text-slate-300">
                {branchCtx?.branchName ?? DEFAULT_BRANCH_CONFIG.NAME} · In Stock: {inStockCatalog.length}
                {hiddenOutOfStockCount > 0 ? ` (${hiddenOutOfStockCount} out-of-stock hidden)` : ''}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge
              label={isOnline ? 'Online' : 'Offline Mode'}
              tone={isOnline ? 'success' : 'warning'}
            />
            <StatusBadge
              label={`Outbox: ${pendingCount}`}
              tone={pendingCount > 0 ? 'warning' : 'neutral'}
            />
            {conflictCount > 0 ? (
              <StatusBadge label={`Conflicts: ${conflictCount}`} tone="danger" />
            ) : null}
            <button
              type="button"
              onClick={() => void syncAll()}
              className="rounded-lg border border-slate-700 bg-navy-950 px-3 py-1.5 text-xs font-semibold text-slate-200 hover:border-gold-400 hover:text-gold-400"
            >
              Sync Now
            </button>
            <button
              type="button"
              onClick={() => void handleExportBackup()}
              className="rounded-lg border border-slate-700 bg-navy-950 px-3 py-1.5 text-xs font-semibold text-slate-200 hover:border-gold-400"
            >
              Backup
            </button>
            {lastReceipt ? (
              <button
                type="button"
                onClick={() => setShowReceiptModal(true)}
                className="rounded-lg border border-gold-500/60 bg-gold-500/15 px-3 py-1.5 text-xs font-semibold text-gold-400 hover:bg-gold-500/25"
              >
                Last Receipt
              </button>
            ) : null}
            {user ? (
              <button
                type="button"
                onClick={() => clearSession()}
                className="rounded-lg bg-slate-800 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-700"
              >
                {user.fullName.split(' ')[0]} · Sign Out
              </button>
            ) : (
              <Link
                href="/login"
                className="rounded-lg bg-gold-500 px-3 py-1.5 text-xs font-bold text-navy-950 hover:bg-gold-400"
              >
                Cashier Sign In
              </Link>
            )}
          </div>
        </div>
      </header>

      {statusMsg ? (
        <div className="shrink-0 border-b border-gold-500/30 bg-navy-900/90 px-4 py-1.5 text-center text-xs font-medium text-gold-400">
          {statusMsg}
        </div>
      ) : null}

      {/* Main 2-Pane Counter Workstation (Single natural page flow, zero cluttered inner scrollbars) */}
      <div className="mx-auto grid w-full max-w-[1600px] flex-1 items-start gap-5 p-4 lg:grid-cols-12">
        {/* LEFT PANE: Single Toolbar Row (Barcode + Search + Category Filter) + Clean In-Stock Grid */}
        <section className="space-y-4 lg:col-span-7">
          <div className="grid gap-2 sm:grid-cols-12">
            <form onSubmit={handleBarcodeSubmit} className="flex gap-1.5 sm:col-span-5">
              <input
                ref={barcodeInputRef}
                type="text"
                autoFocus
                value={barcodeInput}
                onChange={(e) => setBarcodeInput(e.target.value)}
                placeholder="Scan barcode / SKU (F2)..."
                className="min-w-0 flex-1 rounded-xl border border-navy-700 bg-navy-900 px-3 py-2 text-xs text-white placeholder:text-slate-400 focus:border-gold-400 focus:outline-none sm:text-sm"
              />
              <button
                type="button"
                title="Camera Barcode Scan"
                onClick={() => setCameraScanOpen(true)}
                className="shrink-0 rounded-xl border border-navy-700 bg-navy-900 px-2.5 py-2 text-xs font-bold text-gold-400 hover:border-gold-400"
              >
                📷
              </button>
              <button
                type="submit"
                className="shrink-0 rounded-xl bg-gold-500 px-3.5 py-2 text-xs font-bold text-navy-950 hover:bg-gold-400"
              >
                Add
              </button>
            </form>

            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search gift name, variant..."
              className="w-full rounded-xl border border-navy-700 bg-navy-900 px-3 py-2 text-xs text-white placeholder:text-slate-400 focus:border-gold-400 focus:outline-none sm:col-span-4 sm:text-sm"
            />

            <select
              aria-label="Filter by Gift Category"
              value={selectedCategory}
              onChange={(e) => setSelectedCategory(e.target.value)}
              className="w-full rounded-xl border border-navy-700 bg-navy-900 px-3 py-2 text-xs font-semibold text-gold-400 focus:border-gold-400 focus:outline-none sm:col-span-3 sm:text-sm"
            >
              {categories.map((cat) => (
                <option key={cat} value={cat}>
                  {cat === 'ALL' ? `All Categories (${inStockCatalog.length})` : cat}
                </option>
              ))}
            </select>
          </div>

          {/* Scanned / Searched Product Instant Preview Strip */}
          {scannedPreview ? (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-gold-500/45 bg-navy-900/95 p-3">
              <div className="flex items-center gap-3">
                <div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-navy-950 text-sm text-gold-400">
                  {resolveMediaUrl(scannedPreview.imageUrl) ? (
                    <img
                      src={resolveMediaUrl(scannedPreview.imageUrl)!}
                      alt={scannedPreview.productName}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    '🎁'
                  )}
                </div>
                <div>
                  <div className="text-sm font-bold text-white">{scannedPreview.productName}</div>
                  <div className="text-xs text-slate-300">
                    SKU: <span className="font-mono text-gold-400">{scannedPreview.sku}</span> · Sell:{' '}
                    <strong className="text-gold-400">₹{scannedPreview.sellingPrice}</strong> · Stock:{' '}
                    <strong className={scannedPreview.availableQty > 0 ? 'text-emerald-300' : 'text-rose-400'}>
                      {scannedPreview.availableQty} available
                    </strong>
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-2">
                {scannedPreview.availableQty > 0 ? (
                  <button
                    type="button"
                    onClick={() => addToCart(scannedPreview)}
                    className="rounded-lg bg-gold-500 px-3 py-1.5 text-xs font-bold text-navy-950 hover:bg-gold-400"
                  >
                    + Add 1
                  </button>
                ) : null}
                <button
                  type="button"
                  onClick={() => setScannedPreview(null)}
                  className="rounded-lg border border-navy-700 px-2.5 py-1.5 text-xs text-slate-300 hover:bg-navy-800"
                >
                  Dismiss
                </button>
              </div>
            </div>
          ) : null}

          {cameraScanOpen ? (
            <div className="rounded-xl border border-gold-500/40 bg-navy-900 p-3">
              <div className="mb-2 flex items-center justify-between text-xs">
                <span className="font-bold text-gold-400">Camera Barcode Scanner</span>
                <button
                  type="button"
                  onClick={() => setCameraScanOpen(false)}
                  className="rounded border border-navy-700 px-2 py-0.5 text-slate-300 hover:bg-navy-800"
                >
                  Close Camera
                </button>
              </div>
              {cameraError ? (
                <div className="rounded-lg bg-amber-500/15 p-2.5 text-xs text-amber-200">
                  {cameraError}
                </div>
              ) : (
                <video
                  ref={videoRef}
                  muted
                  playsInline
                  className="h-44 w-full rounded-lg bg-black object-cover"
                />
              )}
            </div>
          ) : null}

          {/* Clean Full-Card Product Catalog (No Inner Scrollbar) */}
          <div>
            {filteredCatalog.length === 0 ? (
              <div className="flex h-52 items-center justify-center rounded-2xl border border-navy-800 bg-navy-900/50 text-sm text-slate-400">
                {inStockCatalog.length === 0
                  ? 'No in-stock products synced yet. Click Sync Now.'
                  : 'No in-stock products match your search or category filter.'}
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                {paginatedCatalog.map((v) => {
                  const imgSrc = resolveMediaUrl(v.imageUrl);
                  const basePrice = v.regularPrice ?? v.mrp;
                  const hasOffer = basePrice > v.sellingPrice;
                  const saveAmt = hasOffer ? Math.round(basePrice - v.sellingPrice) : 0;
                  const inCartQty =
                    cart.find((c) => c.variant.variantId === v.variantId)?.quantity ?? 0;

                  return (
                    <button
                      key={v.variantId}
                      type="button"
                      onClick={() => addToCart(v)}
                      className={`group flex flex-col justify-between overflow-hidden rounded-xl border bg-navy-900 text-left transition ${
                        inCartQty > 0
                          ? 'border-gold-400 ring-1 ring-gold-400/50'
                          : 'border-navy-700 hover:border-gold-400'
                      }`}
                    >
                      <div>
                        <div className="relative h-24 w-full overflow-hidden bg-navy-950">
                          {imgSrc ? (
                            <img
                              src={imgSrc}
                              alt={v.productName}
                              className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
                            />
                          ) : (
                            <div className="flex h-full w-full items-center justify-center px-2 text-center text-[11px] font-bold tracking-wide text-gold-400/80">
                              🎁 {v.categoryName}
                            </div>
                          )}
                          {hasOffer ? (
                            <span className="absolute left-2 top-2 rounded-full bg-gold-500 px-2 py-0.5 text-[10px] font-bold text-navy-950">
                              SAVE ₹{saveAmt}
                            </span>
                          ) : null}
                          {inCartQty > 0 ? (
                            <span className="absolute right-2 top-2 rounded-full bg-emerald-500 px-2 py-0.5 text-[10px] font-bold text-white">
                              In Bill: {inCartQty}
                            </span>
                          ) : null}
                        </div>

                        <div className="p-2.5 pb-1">
                          <div className="line-clamp-2 text-xs font-bold text-white sm:text-sm">
                            {v.productName}
                          </div>
                          <div className="mt-0.5 truncate text-[11px] text-slate-400">
                            {v.variantName} · {v.sku}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center justify-between px-2.5 pb-2.5 pt-1.5">
                        <div className="flex items-baseline gap-1.5">
                          <span className="text-sm font-extrabold text-gold-400 sm:text-base">
                            ₹{v.sellingPrice}
                          </span>
                          {hasOffer ? (
                            <span className="text-[11px] text-slate-400 line-through">
                              ₹{basePrice}
                            </span>
                          ) : null}
                        </div>
                        <span
                          className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                            v.availableQty <= 5
                              ? 'bg-amber-500/20 text-amber-300'
                              : 'bg-emerald-500/20 text-emerald-300'
                          }`}
                        >
                          {v.availableQty} left
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}

            {/* Clean Catalog Pagination Footer */}
            {filteredCatalog.length > 0 ? (
              <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-navy-800 bg-navy-900 px-3.5 py-2.5 text-xs">
                <div className="flex items-center gap-2 text-slate-300">
                  <span>
                    Showing{' '}
                    <strong className="text-white">
                      {pageStart + 1}–{Math.min(pageStart + pageSize, filteredCatalog.length)}
                    </strong>{' '}
                    of <strong className="text-white">{filteredCatalog.length}</strong> gifts
                  </span>
                  <select
                    aria-label="Items per page"
                    value={pageSize}
                    onChange={(e) => setPageSize(Number(e.target.value))}
                    className="rounded-lg border border-navy-700 bg-navy-950 px-2 py-1 text-[11px] font-semibold text-gold-400"
                  >
                    <option value={6}>6 / page</option>
                    <option value={9}>9 / page</option>
                    <option value={12}>12 / page</option>
                  </select>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={safePage <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    className="rounded-lg border border-navy-700 bg-navy-950 px-2.5 py-1 font-semibold text-slate-200 hover:border-gold-400 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    ← Prev
                  </button>
                  {Array.from({ length: totalPages }, (_, idx) => idx + 1)
                    .filter(
                      (pNum) =>
                        pNum === 1 || pNum === totalPages || Math.abs(pNum - safePage) <= 1,
                    )
                    .map((pNum, i, arr) => {
                      const prev = arr[i - 1];
                      return (
                        <span key={pNum} className="flex items-center gap-1.5">
                          {prev && pNum - prev > 1 ? (
                            <span className="px-1 text-slate-500">…</span>
                          ) : null}
                          <button
                            type="button"
                            onClick={() => setPage(pNum)}
                            className={`min-w-[28px] rounded-lg px-2 py-1 font-bold transition ${
                              pNum === safePage
                                ? 'bg-gold-500 text-navy-950'
                                : 'border border-navy-700 bg-navy-950 text-slate-200 hover:border-gold-400'
                            }`}
                          >
                            {pNum}
                          </button>
                        </span>
                      );
                    })}
                  <button
                    type="button"
                    disabled={safePage >= totalPages}
                    onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                    className="rounded-lg border border-navy-700 bg-navy-950 px-2.5 py-1 font-semibold text-slate-200 hover:border-gold-400 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    Next →
                  </button>
                </div>
              </div>
            ) : null}
          </div>
        </section>

        {/* RIGHT PANE: Organized Checkout & Bill Panel */}
        <section className="flex flex-col rounded-2xl border border-gold-500/35 bg-navy-900 lg:sticky lg:top-4 lg:col-span-5">
          {/* Bill Header */}
          <div className="flex shrink-0 items-center justify-between border-b border-navy-800 px-4 py-3">
            <h2 className="text-sm font-bold text-white sm:text-base">
              Current Bill ({totalUnits} {totalUnits === 1 ? 'unit' : 'units'})
            </h2>
            {cart.length > 0 ? (
              <button
                type="button"
                onClick={() => setCart([])}
                className="text-xs font-semibold text-rose-400 hover:underline"
              >
                Clear Bill
              </button>
            ) : null}
          </div>

          {/* Cart Lines (Natural flow, no cramped inner scrollbar) */}
          <div className="space-y-2 p-3.5">
            {cart.length === 0 ? (
              <div className="flex h-full min-h-[110px] flex-col items-center justify-center rounded-xl border border-dashed border-navy-700 p-4 text-center text-xs text-slate-400">
                <div>Tap any in-stock gift item or scan a barcode to start a bill.</div>
              </div>
            ) : (
              cart.map((line, idx) => {
                const imgSrc = resolveMediaUrl(line.variant.imageUrl);
                const regPrice = line.variant.regularPrice ?? line.variant.mrp;
                const hasItemOffer = regPrice > line.variant.sellingPrice;
                const atStockLimit = line.quantity >= line.variant.availableQty;

                return (
                  <div
                    key={line.variant.variantId}
                    className="flex items-center justify-between gap-2 rounded-xl border border-navy-800 bg-navy-950 p-2.5 text-xs"
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-navy-900 text-xs text-gold-400">
                        {imgSrc ? (
                          <img
                            src={imgSrc}
                            alt={line.variant.productName}
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          '🎁'
                        )}
                      </div>
                      <div className="min-w-0">
                        <div className="truncate text-sm font-semibold text-white">
                          {line.variant.productName}
                        </div>
                        <div className="flex items-baseline gap-1.5 text-[11px]">
                          <span className="font-semibold text-gold-400">
                            ₹{line.variant.sellingPrice}
                          </span>
                          {hasItemOffer ? (
                            <span className="text-slate-400 line-through">₹{regPrice}</span>
                          ) : null}
                          <span className="text-slate-400">· Max {line.variant.availableQty}</span>
                        </div>
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-2">
                      <div className="text-right font-bold text-white">
                        ₹{line.variant.sellingPrice * line.quantity}
                      </div>
                      <div className="flex items-center overflow-hidden rounded-lg border border-navy-700 bg-navy-900">
                        <button
                          type="button"
                          onClick={() =>
                            setCart((prev) =>
                              prev
                                .map((l, i) => (i === idx ? { ...l, quantity: l.quantity - 1 } : l))
                                .filter((l) => l.quantity > 0),
                            )
                          }
                          className="h-7 w-7 font-bold text-white hover:bg-navy-800"
                        >
                          −
                        </button>
                        <span className="w-6 text-center text-xs font-bold">{line.quantity}</span>
                        <button
                          type="button"
                          disabled={atStockLimit}
                          onClick={() =>
                            setCart((prev) =>
                              prev.map((l, i) =>
                                i === idx ? { ...l, quantity: l.quantity + 1 } : l,
                              ),
                            )
                          }
                          className="h-7 w-7 font-bold text-white hover:bg-navy-800 disabled:cursor-not-allowed disabled:opacity-35"
                        >
                          +
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Pinned Checkout Footer (Customer * + Offer Dropdown + Payment + Total) */}
          <div className="shrink-0 space-y-2.5 border-t border-navy-800 bg-navy-950/70 p-3.5">
            {/* Compact Compulsory Customer Details */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-gold-400">
                <span>Customer Details (Compulsory *)</span>
              </div>
              <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                <div>
                  <input
                    type="text"
                    required
                    placeholder="Customer Full Name *"
                    value={customerName}
                    onChange={(e) => {
                      setCustomerName(e.target.value);
                      if (customerErrors.name) {
                        setCustomerErrors((prev) => ({ ...prev, name: undefined }));
                      }
                    }}
                    className={`w-full rounded-lg border bg-navy-950 px-2.5 py-1.5 text-xs text-white placeholder:text-slate-400 ${
                      customerErrors.name ? 'border-rose-500' : 'border-navy-700'
                    }`}
                  />
                  {customerErrors.name ? (
                    <p className="mt-0.5 text-[10px] text-rose-400">{customerErrors.name}</p>
                  ) : null}
                </div>
                <div>
                  <input
                    type="tel"
                    inputMode="tel"
                    maxLength={13}
                    required
                    placeholder="10-digit Mobile *"
                    value={customerPhone}
                    onChange={(e) => {
                      setCustomerPhone(e.target.value);
                      if (customerErrors.phone) {
                        setCustomerErrors((prev) => ({ ...prev, phone: undefined }));
                      }
                    }}
                    className={`w-full rounded-lg border bg-navy-950 px-2.5 py-1.5 text-xs text-white placeholder:text-slate-400 ${
                      customerErrors.phone ? 'border-rose-500' : 'border-navy-700'
                    }`}
                  />
                  {customerErrors.phone ? (
                    <p className="mt-0.5 text-[10px] text-rose-400">{customerErrors.phone}</p>
                  ) : null}
                </div>
              </div>
              <div>
                <input
                  type="text"
                  required
                  placeholder="Customer Address (House / Street / Area) *"
                  value={customerAddress}
                  onChange={(e) => {
                    setCustomerAddress(e.target.value);
                    if (customerErrors.address) {
                      setCustomerErrors((prev) => ({ ...prev, address: undefined }));
                    }
                  }}
                  className={`w-full rounded-lg border bg-navy-950 px-2.5 py-1.5 text-xs text-white placeholder:text-slate-400 ${
                    customerErrors.address ? 'border-rose-500' : 'border-navy-700'
                  }`}
                />
                {customerErrors.address ? (
                  <p className="mt-0.5 text-[10px] text-rose-400">{customerErrors.address}</p>
                ) : null}
              </div>
            </div>

            {/* Clean Store Offer Dropdown + Extra Discount ₹ */}
            <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-[1fr_115px]">
              <select
                aria-label="Apply Store Offer Coupon"
                value={appliedCoupon?.id ?? ''}
                onChange={(e) => {
                  const chosen = offers.find((o) => o.id === e.target.value) ?? null;
                  if (!chosen) {
                    setAppliedCoupon(null);
                    setOrderDiscount('0');
                    return;
                  }
                  if (billSummary.rawTotal < chosen.minOrderAmount) {
                    setStatusMsg(
                      `Offer ${chosen.code} needs minimum bill ₹${chosen.minOrderAmount} (current ₹${billSummary.rawTotal}).`,
                    );
                    return;
                  }
                  const saving = computeOfferDiscount(chosen, billSummary.rawTotal);
                  setAppliedCoupon(chosen);
                  setOrderDiscount(String(saving));
                  setStatusMsg(`Applied ${chosen.code} (-₹${saving})`);
                }}
                className="w-full rounded-lg border border-navy-700 bg-navy-950 px-2.5 py-1.5 text-xs text-gold-400"
              >
                <option value="">
                  {offers.length > 0
                    ? `Select Store Offer (${offers.length} active)`
                    : 'No Store Offers'}
                </option>
                {offers.map((offer) => {
                  const est = computeOfferDiscount(offer, billSummary.rawTotal);
                  return (
                    <option key={offer.id} value={offer.id}>
                      {offer.code} · {offer.title} (Min ₹{offer.minOrderAmount}
                      {est > 0 ? ` → -₹${est}` : ''})
                    </option>
                  );
                })}
              </select>

              <div className="relative">
                <input
                  id="pos-bill-discount"
                  type="number"
                  min={0}
                  placeholder="Disc ₹"
                  title="Manual Bill Discount ₹"
                  value={appliedCoupon ? String(billSummary.billDiscount) : orderDiscount}
                  onChange={(e) => {
                    if (appliedCoupon) setAppliedCoupon(null);
                    setOrderDiscount(e.target.value);
                  }}
                  className="w-full rounded-lg border border-navy-700 bg-navy-950 px-2.5 py-1.5 text-right text-xs text-white"
                />
                <span className="pointer-events-none absolute left-2 top-1.5 text-[10px] text-slate-400">
                  Disc ₹
                </span>
              </div>
            </div>

            {/* Payment Mode Selector */}
            <div className="grid grid-cols-4 gap-1.5">
              {(['CASH', 'UPI', 'CARD', 'SPLIT'] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setPaymentMode(m)}
                  className={`rounded-lg py-2 text-xs font-bold transition ${
                    paymentMode === m
                      ? 'bg-gold-500 text-navy-950'
                      : 'bg-navy-800 text-slate-200 hover:bg-navy-700'
                  }`}
                >
                  {m}
                </button>
              ))}
            </div>

            {paymentMode === 'SPLIT' ? (
              <div className="grid grid-cols-3 gap-1.5">
                <input
                  type="number"
                  placeholder="Cash ₹"
                  value={splitCash}
                  onChange={(e) => setSplitCash(e.target.value)}
                  className="rounded-lg border border-navy-700 bg-navy-950 px-2 py-1.5 text-xs text-white"
                />
                <input
                  type="number"
                  placeholder="UPI ₹"
                  value={splitUpi}
                  onChange={(e) => setSplitUpi(e.target.value)}
                  className="rounded-lg border border-navy-700 bg-navy-950 px-2 py-1.5 text-xs text-white"
                />
                <input
                  type="number"
                  placeholder="Card ₹"
                  value={splitCard}
                  onChange={(e) => setSplitCard(e.target.value)}
                  className="rounded-lg border border-navy-700 bg-navy-950 px-2 py-1.5 text-xs text-white"
                />
              </div>
            ) : null}

            {/* Compact Totals & Complete Bill Button */}
            <div className="space-y-0.5 border-t border-navy-800 pt-2 text-xs text-slate-400">
              {billSummary.itemOfferSavingsTotal > 0 ? (
                <div className="flex justify-between text-emerald-400">
                  <span>Catalog Offer Savings</span>
                  <span>-₹{billSummary.itemOfferSavingsTotal}</span>
                </div>
              ) : null}
              {billSummary.billDiscount > 0 ? (
                <div className="flex justify-between text-gold-400">
                  <span>
                    {appliedCoupon ? `Coupon (${appliedCoupon.code})` : 'Bill Discount'}
                  </span>
                  <span>-₹{billSummary.billDiscount}</span>
                </div>
              ) : null}
              <div className="flex justify-between">
                <span>CGST + SGST</span>
                <span>
                  ₹{billSummary.cgst} + ₹{billSummary.sgst}
                </span>
              </div>
              <div className="flex items-baseline justify-between pt-1 text-base font-bold text-white sm:text-lg">
                <span>Payable Total</span>
                <span className="text-gold-400">₹{billSummary.grandTotal}</span>
              </div>
            </div>

            <button
              type="button"
              disabled={cart.length === 0 || !user}
              onClick={() => void handleCompleteSale()}
              className="w-full rounded-xl bg-emerald-600 py-3 text-sm font-bold text-white transition hover:bg-emerald-700 disabled:opacity-50"
            >
              Complete Bill &amp; Print Receipt
            </button>
          </div>
        </section>
      </div>

      {/* Crisp On-Screen 80mm Receipt Preview & Reprint Modal */}
      {showReceiptModal && lastReceipt ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
          onClick={() => setShowReceiptModal(false)}
        >
          <div
            className="flex max-h-[90vh] w-full max-w-md flex-col overflow-hidden rounded-2xl border border-gold-500/50 bg-navy-900 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-navy-800 px-4 py-3">
              <div className="text-sm font-bold text-gold-400">
                Bill Preview · {lastReceipt.orderNumber}
              </div>
              <button
                type="button"
                onClick={() => setShowReceiptModal(false)}
                className="rounded-lg border border-slate-700 px-2.5 py-1 text-xs font-semibold text-slate-200 hover:bg-slate-800"
              >
                Close ✕
              </button>
            </div>
            <div className="flex-1 overflow-y-auto bg-slate-200 p-4">
              <iframe
                title={`Receipt ${lastReceipt.orderNumber}`}
                srcDoc={buildThermalReceiptHtml(lastReceipt)}
                className="mx-auto h-[460px] w-[320px] rounded-lg bg-white shadow"
              />
            </div>
            <div className="flex gap-2 border-t border-navy-800 p-3">
              <button
                type="button"
                onClick={() => printThermalReceipt80mm(lastReceipt)}
                className="flex-1 rounded-xl bg-gold-500 py-2.5 text-sm font-bold text-navy-950 hover:bg-gold-400"
              >
                Print 80mm Receipt
              </button>
              <button
                type="button"
                onClick={() => setShowReceiptModal(false)}
                className="rounded-xl border border-slate-700 px-4 py-2.5 text-sm font-semibold text-slate-200 hover:bg-slate-800"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
