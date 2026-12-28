'use client';

import { useEffect, useRef, useState } from 'react';
import { apiFetchBlob } from '../lib/api';

export interface PrintableVariantItem {
  variantId: string;
  productName: string;
  variantName: string;
  sku: string;
  barcode: string;
  sellingPrice: number;
  mrp?: number;
  stockQty?: number;
}

type LabelPreset =
  | 'A4_3X8'
  | 'A4_4X10'
  | 'A4_5X13'
  | 'A4_CUSTOM'
  | 'THERMAL_50X25'
  | 'THERMAL_38X25';

interface BarcodePrintModalProps {
  variants: PrintableVariantItem[];
  defaultCopiesMode?: 'ONE' | 'STOCK';
  onClose: () => void;
}

const PRESET_OPTIONS: Array<{ value: LabelPreset; label: string; hint: string }> = [
  {
    value: 'A4_3X8',
    label: 'Epson M200 · A4 Sticker Sheet (3×8 · 24/sheet)',
    hint: 'Standard 63.5×33.9 mm A4 sticker paper — sharpest inkjet readability',
  },
  {
    value: 'A4_4X10',
    label: 'Epson M200 · A4 Medium Stickers (4×10 · 40/sheet)',
    hint: '48×25 mm grid for small boxes, mugs & hampers',
  },
  {
    value: 'A4_5X13',
    label: 'Epson M200 · A4 Mini Tags (5×13 · 65/sheet)',
    hint: '38×21 mm compact stickers for keychains, cards & small items',
  },
  {
    value: 'A4_CUSTOM',
    label: 'Epson M200 · A4 Custom Grid',
    hint: 'Configure custom columns & rows per A4 sheet',
  },
  {
    value: 'THERMAL_50X25',
    label: 'Small Label · 50×25 mm Roll',
    hint: 'Single 50×25 mm barcode label per page',
  },
  {
    value: 'THERMAL_38X25',
    label: 'Small Label · 38×25 mm Roll',
    hint: 'Compact 38×25 mm barcode label per page',
  },
];

export function BarcodePrintModal({
  variants,
  defaultCopiesMode = 'ONE',
  onClose,
}: BarcodePrintModalProps) {
  const iframeRef = useRef<HTMLIFrameElement>(null);

  const [copiesByVariant, setCopiesByVariant] = useState<Record<string, number>>(() => {
    const initial: Record<string, number> = {};
    for (const v of variants) {
      const stock = Math.max(1, Math.min(500, Math.round(v.stockQty ?? 1)));
      initial[v.variantId] = defaultCopiesMode === 'STOCK' && (v.stockQty ?? 0) > 0 ? stock : 1;
    }
    return initial;
  });

  const [preset, setPreset] = useState<LabelPreset>('A4_3X8');
  const [columns, setColumns] = useState(3);
  const [rows, setRows] = useState(8);
  const [showPrice, setShowPrice] = useState(true);
  const [priceType, setPriceType] = useState<'SELLING' | 'MRP'>('SELLING');
  const [showCutLines, setShowCutLines] = useState(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pdfUrl, setPdfUrl] = useState<string | null>(null);

  useEffect(() => {
    return () => {
      if (pdfUrl) URL.revokeObjectURL(pdfUrl);
    };
  }, [pdfUrl]);

  const totalLabels = variants.reduce(
    (sum, v) => sum + Math.max(1, Math.min(500, copiesByVariant[v.variantId] ?? 1)),
    0,
  );

  function setAllCopies(mode: 'ONE' | 'STOCK' | number) {
    const next: Record<string, number> = {};
    for (const v of variants) {
      if (mode === 'ONE') next[v.variantId] = 1;
      else if (mode === 'STOCK') {
        next[v.variantId] = Math.max(1, Math.min(500, Math.round(v.stockQty ?? 1)));
      } else {
        next[v.variantId] = Math.max(1, Math.min(500, mode));
      }
    }
    setCopiesByVariant(next);
  }

  async function generatePdf() {
    setError(null);
    if (totalLabels > 1000) {
      setError('Keep total labels per print batch under 1,000.');
      return;
    }
    setLoading(true);
    try {
      const items = variants.map((v) => ({
        variantId: v.variantId,
        copies: Math.max(1, Math.min(500, copiesByVariant[v.variantId] ?? 1)),
      }));

      const res = await apiFetchBlob('/catalog/labels/pdf', {
        method: 'POST',
        body: JSON.stringify({
          items,
          preset,
          showPrice,
          priceType,
          showCutLines,
          ...(preset === 'A4_CUSTOM' ? { columns, rows } : {}),
        }),
      });

      if (!res.ok) {
        setError(res.message);
        return;
      }

      if (pdfUrl) URL.revokeObjectURL(pdfUrl);
      setPdfUrl(URL.createObjectURL(res.blob));
    } catch {
      setError('Failed to generate barcode label PDF.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void generatePdf();
    // Auto-preview once on mount
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const primaryPreview = variants[0];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-navy-950/75 p-3 sm:p-5">
      <div className="flex max-h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-gold-500/40 bg-white shadow-2xl">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-2 bg-navy-900 px-5 py-3.5 text-white">
          <div>
            <h3 className="text-base font-bold text-gold-400">
              Print / Reprint Barcode Labels ({totalLabels} {totalLabels === 1 ? 'label' : 'labels'})
            </h3>
            <p className="text-[11px] text-slate-300">
              Reprinting never changes inventory stock · Compatible with Epson M200 A4 sheets &amp; small roll labels
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-600 px-3 py-1 text-xs font-semibold text-slate-200 hover:bg-navy-800"
          >
            Close
          </button>
        </div>

        <div className="grid flex-1 gap-4 overflow-y-auto p-4 lg:grid-cols-12">
          {/* Left Settings Column */}
          <div className="space-y-3 lg:col-span-5">
            {error ? (
              <div className="rounded-lg bg-rose-50 p-2.5 text-xs font-medium text-rose-700">
                {error}
              </div>
            ) : null}

            {/* Label visual mockup */}
            {primaryPreview ? (() => {
              const effSell = primaryPreview.sellingPrice;
              const rawMrp = primaryPreview.mrp ?? effSell;
              const effMrp = rawMrp > 0 ? Math.max(rawMrp, effSell) : effSell;
              const saveAmt = Number((effMrp - effSell).toFixed(2));
              const hasSave = saveAmt > 0 && effMrp > 0;
              const savePct = hasSave ? Math.round((saveAmt / effMrp) * 100) : 0;
              const fmtAmt = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(2));

              return (
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                  <div className="mb-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                    Retail Sticker Preview
                  </div>
                  <div className="mx-auto max-w-[270px] rounded border border-dashed border-slate-400 bg-white px-3 py-2 text-center shadow-sm">
                    <div className="border-b border-black pb-0.5 text-[9px] font-black tracking-[0.16em] text-black">
                      GIFT SOLUTION
                    </div>
                    <div className="mt-1 truncate text-[11px] font-bold text-black">
                      {primaryPreview.productName}
                      {primaryPreview.variantName &&
                      primaryPreview.variantName.toLowerCase() !== 'standard'
                        ? ` (${primaryPreview.variantName})`
                        : ''}
                    </div>
                    <div className="my-1 flex h-8 items-center justify-center gap-[1.5px] px-4">
                      {[2, 1, 3, 1, 2, 1, 1, 3, 2, 1, 2, 2, 1, 3, 1, 2, 1, 1, 2, 3, 1, 2].map(
                        (w, idx) => (
                          <span
                            key={idx}
                            className="inline-block h-full bg-black"
                            style={{ width: `${w * 1.5}px` }}
                          />
                        ),
                      )}
                    </div>
                    <div className="font-mono text-[9px] font-bold text-black">
                      {primaryPreview.barcode && primaryPreview.barcode !== primaryPreview.sku
                        ? `${primaryPreview.barcode} | SKU: ${primaryPreview.sku}`
                        : `SKU: ${primaryPreview.sku}`}
                    </div>
                    {showPrice ? (
                      <div className="mt-1 space-y-1">
                        <div className="text-[8.5px] text-black">
                          MRP: ₹{fmtAmt(effMrp)} (Inclusive of all taxes)
                        </div>
                        <div className="flex items-stretch gap-1">
                          <div className="flex-1 bg-black px-2 py-0.5 text-[10px] font-extrabold text-white">
                            OUR PRICE ₹{fmtAmt(effSell)}
                          </div>
                          {hasSave ? (
                            <div className="flex items-center border border-black px-1.5 py-0.5 text-[8.5px] font-bold text-black">
                              YOU SAVE ₹{fmtAmt(saveAmt)} ({savePct}% OFF)
                            </div>
                          ) : null}
                        </div>
                      </div>
                    ) : null}
                  </div>
                </div>
              );
            })() : null}

            {/* Printer / Sheet Size */}
            <div className="space-y-1.5">
              <label className="block text-xs font-bold text-navy-900">
                Printer &amp; Label Layout
              </label>
              <select
                value={preset}
                onChange={(e) => setPreset(e.target.value as LabelPreset)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-medium"
              >
                {PRESET_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
              <p className="text-[11px] text-slate-500">
                {PRESET_OPTIONS.find((p) => p.value === preset)?.hint}
              </p>

              {preset === 'A4_CUSTOM' ? (
                <div className="grid grid-cols-2 gap-2 pt-1">
                  <div>
                    <label className="block text-[10px] font-semibold text-slate-600">
                      Columns (1–6)
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={6}
                      value={columns}
                      onChange={(e) => setColumns(Number(e.target.value) || 3)}
                      className="w-full rounded border border-slate-300 px-2 py-1 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-semibold text-slate-600">
                      Rows (1–16)
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={16}
                      value={rows}
                      onChange={(e) => setRows(Number(e.target.value) || 8)}
                      className="w-full rounded border border-slate-300 px-2 py-1 text-xs"
                    />
                  </div>
                </div>
              ) : null}
            </div>

            {/* Price & Cut Lines */}
            <div className="grid grid-cols-2 gap-2 rounded-lg border border-slate-200 p-2.5 text-xs">
              <label className="flex items-center gap-2 font-medium text-slate-700">
                <input
                  type="checkbox"
                  checked={showPrice}
                  onChange={(e) => setShowPrice(e.target.checked)}
                />
                Show Price
              </label>
              <select
                value={priceType}
                disabled={!showPrice}
                onChange={(e) => setPriceType(e.target.value as 'SELLING' | 'MRP')}
                className="rounded border border-slate-300 px-2 py-1 text-xs disabled:opacity-50"
              >
                <option value="SELLING">Selling Price</option>
                <option value="MRP">MRP</option>
              </select>
              {!preset.startsWith('THERMAL') ? (
                <label className="col-span-2 flex items-center gap-2 font-medium text-slate-700">
                  <input
                    type="checkbox"
                    checked={showCutLines}
                    onChange={(e) => setShowCutLines(e.target.checked)}
                  />
                  Show light cut border lines (for plain A4 / verification)
                </label>
              ) : null}
            </div>

            {/* Quantity Presets */}
            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-bold text-navy-900">Label Quantity</span>
                <div className="flex flex-wrap gap-1">
                  <button
                    type="button"
                    onClick={() => setAllCopies('ONE')}
                    className="rounded border border-slate-300 bg-white px-2 py-1 text-[11px] font-semibold hover:bg-slate-50"
                  >
                    1 Each
                  </button>
                  <button
                    type="button"
                    onClick={() => setAllCopies('STOCK')}
                    className="rounded border border-gold-500 bg-gold-50 px-2 py-1 text-[11px] font-semibold text-navy-900 hover:bg-gold-100"
                  >
                    Match Stock Qty
                  </button>
                  {[12, 24, 100].map((qty) => (
                    <button
                      key={qty}
                      type="button"
                      onClick={() => setAllCopies(qty)}
                      className="rounded border border-slate-300 bg-white px-2 py-1 text-[11px] font-semibold hover:bg-slate-50"
                    >
                      {qty}
                    </button>
                  ))}
                </div>
              </div>

              <div className="max-h-36 space-y-1.5 overflow-y-auto pr-1">
                {variants.map((v) => (
                  <div
                    key={v.variantId}
                    className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="truncate font-semibold text-slate-900">{v.productName}</div>
                      <div className="font-mono text-[10px] text-slate-500">
                        {v.sku} · Stock: {v.stockQty ?? 0}
                      </div>
                    </div>
                    <input
                      type="number"
                      min={1}
                      max={500}
                      aria-label={`Copies for ${v.sku}`}
                      value={copiesByVariant[v.variantId] ?? 1}
                      onChange={(e) =>
                        setCopiesByVariant((prev) => ({
                          ...prev,
                          [v.variantId]: Math.max(1, Math.min(500, Number(e.target.value) || 1)),
                        }))
                      }
                      className="w-20 shrink-0 rounded border border-slate-300 px-2 py-1 text-right font-bold"
                    />
                  </div>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap gap-2 pt-1">
              <button
                type="button"
                disabled={loading}
                onClick={() => void generatePdf()}
                className="flex-1 rounded-lg bg-navy-900 px-4 py-2 text-xs font-bold text-gold-400 hover:bg-navy-800 disabled:opacity-50"
              >
                {loading ? 'Generating PDF...' : 'Update PDF Preview'}
              </button>
              <button
                type="button"
                disabled={!pdfUrl}
                onClick={() => iframeRef.current?.contentWindow?.print()}
                className="rounded-lg bg-gold-500 px-4 py-2 text-xs font-bold text-navy-950 hover:bg-gold-400 disabled:opacity-50"
              >
                Print Now
              </button>
              {pdfUrl ? (
                <a
                  href={pdfUrl}
                  download={`labels-${primaryPreview?.sku ?? 'batch'}.pdf`}
                  className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Download PDF
                </a>
              ) : null}
            </div>
          </div>

          {/* Right PDF Preview */}
          <div className="min-h-[420px] overflow-hidden rounded-xl border border-slate-200 bg-slate-100 lg:col-span-7">
            {pdfUrl ? (
              <iframe
                ref={iframeRef}
                src={pdfUrl}
                title="Barcode Labels PDF Preview"
                className="h-full min-h-[460px] w-full"
              />
            ) : (
              <div className="flex h-full items-center justify-center text-xs text-slate-500">
                {loading ? 'Rendering Code 128 barcode PDF...' : 'Click Update PDF Preview'}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
