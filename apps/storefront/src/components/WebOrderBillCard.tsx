'use client';

import { useState } from 'react';
import { STOREFRONT_API_BASE } from '../lib/api';
import { useCustomerAuthStore } from '../stores/customer-auth-store';

export interface WebBillOrderItem {
  skuSnapshot?: string | null;
  productNameSnapshot: string;
  quantity: string | number;
  unitMrp?: string | number | null;
  unitSellingPrice?: string | number | null;
  giftWrapFee?: string | number | null;
  giftMessage?: string | null;
  customNameText?: string | null;
  lineTotal: string | number;
}

export interface WebBillOrderSummary {
  orderNumber: string;
  status: string;
  paymentMode?: string | null;
  paymentStatus?: string | null;
  createdAt?: string | null;
  subtotal?: string | number | null;
  discountTotal?: string | number | null;
  couponCode?: string | null;
  giftWrapTotal?: string | number | null;
  shippingFee?: string | number | null;
  cgstTotal?: string | number | null;
  sgstTotal?: string | number | null;
  igstTotal?: string | number | null;
  grandTotal: string | number;
  guestPhone?: string | null;
  invoice?: { invoiceNumber: string } | null;
  shippingAddress?: {
    recipientName?: string;
    phone?: string;
    line1?: string;
    line2?: string | null;
    city?: string;
    state?: string;
    pincode?: string;
  } | null;
  items?: WebBillOrderItem[];
}

function toNum(v: string | number | null | undefined): number {
  const n = Number(v ?? 0);
  return Number.isFinite(n) ? n : 0;
}

export function WebOrderBillCard({
  order,
  lookupPhone,
}: {
  order: WebBillOrderSummary;
  lookupPhone?: string;
}) {
  const accessToken = useCustomerAuthStore((s) => s.accessToken);
  const userPhone = useCustomerAuthStore((s) => s.user?.phone);
  const [downloading, setDownloading] = useState(false);
  const [pdfError, setPdfError] = useState<string | null>(null);

  const items = order.items ?? [];
  const subtotal = toNum(order.subtotal);
  const giftWrapTotal = toNum(order.giftWrapTotal);
  const shippingFee = toNum(order.shippingFee);
  const discountTotal = toNum(order.discountTotal);
  const totalGst = Number(
    (toNum(order.cgstTotal) + toNum(order.sgstTotal) + toNum(order.igstTotal)).toFixed(2),
  );
  const grandTotal = toNum(order.grandTotal);

  const mrpSavings = items.reduce((sum, item) => {
    const qty = toNum(item.quantity);
    const mrp = toNum(item.unitMrp);
    const sell = toNum(item.unitSellingPrice);
    return mrp > sell && sell > 0 ? sum + (mrp - sell) * qty : sum;
  }, 0);

  const freeDeliverySavings =
    order.shippingFee !== undefined && order.shippingFee !== null && shippingFee === 0 ? 79 : 0;
  const totalSavings = Number((mrpSavings + discountTotal + freeDeliverySavings).toFixed(2));

  const addr = order.shippingAddress;
  const effectivePhone = (lookupPhone || order.guestPhone || addr?.phone || userPhone || '')
    .replace(/\D/g, '')
    .slice(-10);

  async function handleDownloadPdf() {
    setPdfError(null);
    setDownloading(true);
    try {
      const qs = effectivePhone ? `?phone=${encodeURIComponent(effectivePhone)}` : '';
      const url = `${STOREFRONT_API_BASE}/storefront/track/${encodeURIComponent(order.orderNumber)}/invoice.pdf${qs}`;
      const res = await fetch(url, {
        headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : undefined,
      });
      if (!res.ok) {
        setPdfError(`Unable to generate bill PDF (status ${res.status}).`);
        return;
      }
      const blob = await res.blob();
      const blobUrl = URL.createObjectURL(blob);
      const opened = window.open(blobUrl, '_blank');
      if (!opened) {
        const a = document.createElement('a');
        a.href = blobUrl;
        a.download = `bill-${order.orderNumber}.pdf`;
        a.click();
      }
      setTimeout(() => URL.revokeObjectURL(blobUrl), 60_000);
    } catch {
      setPdfError('Could not download bill PDF right now.');
    } finally {
      setDownloading(false);
    }
  }

  return (
    <section className="rounded-2xl border border-gold-400/60 bg-white p-5 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
        <div>
          <div className="text-[11px] font-extrabold uppercase tracking-wider text-gold-700">
            Order Bill &amp; Savings Summary
          </div>
          <h3 className="font-mono text-base font-bold text-navy-900">
            Bill · {order.invoice?.invoiceNumber ?? order.orderNumber}
          </h3>
        </div>
        <button
          type="button"
          onClick={() => void handleDownloadPdf()}
          disabled={downloading}
          className="rounded-xl bg-navy-900 px-4 py-2 text-xs font-bold text-gold-400 hover:bg-navy-800 disabled:opacity-60"
        >
          {downloading ? 'Preparing PDF...' : 'Download Bill PDF ↓'}
        </button>
      </div>

      {pdfError ? (
        <div className="mt-3 rounded-lg bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700">
          {pdfError}
        </div>
      ) : null}

      <div className="mt-3 space-y-1 text-xs text-slate-600">
        <div>
          Order ID: <strong className="font-mono text-navy-900">{order.orderNumber}</strong>
          {order.createdAt ? ` · ${new Date(order.createdAt).toLocaleString()}` : ''}
        </div>
        <div>
          Payment: <strong className="text-navy-900">{order.paymentMode ?? 'ONLINE'}</strong>
          {order.paymentStatus ? ` (${order.paymentStatus})` : ''}
        </div>
        {addr?.line1 ? (
          <div>
            Deliver To:{' '}
            <strong className="text-navy-900">
              {addr.recipientName ? `${addr.recipientName}, ` : ''}
              {addr.line1}
              {addr.line2 ? `, ${addr.line2}` : ''}
              {addr.city ? `, ${addr.city}` : ''}
              {addr.state ? `, ${addr.state}` : ''}
              {addr.pincode ? ` - ${addr.pincode}` : ''}
            </strong>
          </div>
        ) : null}
      </div>

      {items.length > 0 ? (
        <div className="mt-4 divide-y divide-slate-100 rounded-xl border border-slate-100 bg-slate-50/70 px-3">
          {items.map((it, idx) => (
            <div key={`${it.productNameSnapshot}-${idx}`} className="flex items-center justify-between gap-2 py-2.5 text-xs">
              <div>
                <div className="font-bold text-navy-900">{it.productNameSnapshot}</div>
                <div className="text-[11px] text-slate-500">
                  Qty {toNum(it.quantity)}
                  {toNum(it.unitSellingPrice) > 0 ? ` × ₹${toNum(it.unitSellingPrice).toFixed(2)}` : ''}
                  {it.customNameText ? ` · Name: ${it.customNameText}` : ''}
                  {it.giftMessage ? ` · Note: "${it.giftMessage}"` : ''}
                </div>
              </div>
              <div className="font-extrabold text-navy-900">₹{toNum(it.lineTotal).toFixed(2)}</div>
            </div>
          ))}
        </div>
      ) : null}

      <div className="mt-4 space-y-1.5 border-t border-slate-100 pt-3 text-xs">
        {subtotal > 0 ? (
          <div className="flex justify-between text-slate-600">
            <span>Items Subtotal</span>
            <span>₹{subtotal.toFixed(2)}</span>
          </div>
        ) : null}
        {giftWrapTotal > 0 ? (
          <div className="flex justify-between text-slate-600">
            <span>Gift Wrapping</span>
            <span>₹{giftWrapTotal.toFixed(2)}</span>
          </div>
        ) : null}
        {shippingFee > 0 ? (
          <div className="flex justify-between text-slate-600">
            <span>Delivery Fee</span>
            <span>₹{shippingFee.toFixed(2)}</span>
          </div>
        ) : null}
        {discountTotal > 0 ? (
          <div className="flex justify-between font-bold text-emerald-700">
            <span>Offer / Coupon {order.couponCode ? `(${order.couponCode})` : ''}</span>
            <span>-₹{discountTotal.toFixed(2)}</span>
          </div>
        ) : null}
        {totalGst > 0 ? (
          <div className="flex justify-between text-[11px] text-slate-500">
            <span>GST Included in Price</span>
            <span>₹{totalGst.toFixed(2)}</span>
          </div>
        ) : null}
        <div className="flex justify-between border-t border-slate-200 pt-2 text-sm font-extrabold text-navy-900">
          <span>Grand Total</span>
          <span>₹{grandTotal.toFixed(2)}</span>
        </div>
      </div>

      {totalSavings > 0 ? (
        <div className="mt-3 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-bold text-emerald-800">
          You saved ₹{totalSavings.toFixed(2)} on this order!
        </div>
      ) : null}
    </section>
  );
}
