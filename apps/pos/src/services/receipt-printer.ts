export interface ThermalReceiptData {
  storeName: string;
  branchCode: string;
  orderNumber: string;
  issuedAt: string;
  cashierName: string;
  customerName?: string;
  customerPhone?: string;
  customerAddress?: string;
  lines: Array<{
    name: string;
    qty: number;
    regularPrice?: number;
    price: number;
    total: number;
  }>;
  couponCode?: string;
  itemOfferSavingsTotal?: number;
  discountTotal: number;
  cgstTotal: number;
  sgstTotal: number;
  grandTotal: number;
  payments: Array<{ method: string; amount: number }>;
  isOfflineReceipt?: boolean;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function buildThermalReceiptHtml(receipt: ThermalReceiptData): string {
  const rowsHtml = receipt.lines
    .map((l, idx) => {
      const hasDiscount = l.regularPrice !== undefined && l.regularPrice > l.price;
      const subText = hasDiscount
        ? `MRP/Reg ₹${l.regularPrice!.toFixed(0)} → Offer ₹${l.price.toFixed(0)}`
        : 'Standard Rate';
      return `
      <div class="item-block">
        <div class="item-name">${idx + 1}. ${escapeHtml(l.name)}</div>
        <div class="item-sub">${escapeHtml(subText)}</div>
        <div class="item-calc">
          <span>${l.qty} × ₹${l.price.toFixed(2)}</span>
          <span class="amt">₹${l.total.toFixed(2)}</span>
        </div>
      </div>`;
    })
    .join('');

  const itemSavings = receipt.itemOfferSavingsTotal ?? 0;
  const totalSaved = Number((itemSavings + receipt.discountTotal).toFixed(2));

  const paymentsHtml = receipt.payments
    .map(
      (p) => `
      <div class="kv">
        <span>Paid (${escapeHtml(p.method)})</span>
        <span>₹${p.amount.toFixed(2)}</span>
      </div>`,
    )
    .join('');

  return `<!doctype html>
<html>
  <head>
    <meta charset="utf-8" />
    <title>Receipt ${escapeHtml(receipt.orderNumber)}</title>
    <style>
      @page { size: 80mm auto; margin: 4mm; }
      * { box-sizing: border-box; }
      body {
        font-family: 'Courier New', Courier, monospace;
        font-size: 12px;
        line-height: 1.45;
        width: 72mm;
        max-width: 100%;
        margin: 0 auto;
        padding: 8px 4px;
        color: #000;
        background: #fff;
      }
      .center { text-align: center; }
      .brand { font-size: 15px; font-weight: 700; letter-spacing: 0.3px; }
      .muted { font-size: 11px; color: #222; }
      .line { border-top: 1px dashed #000; margin: 8px 0; }
      .meta div { margin-bottom: 2px; word-break: break-word; }
      .col-hdr {
        display: flex;
        justify-content: space-between;
        font-size: 11px;
        font-weight: 700;
        padding-bottom: 4px;
        border-bottom: 1px dashed #000;
      }
      .item-block {
        padding: 6px 0;
        border-bottom: 1px dotted #999;
      }
      .item-block:last-child { border-bottom: none; }
      .item-name {
        font-weight: 700;
        word-break: break-word;
      }
      .item-sub {
        font-size: 10.5px;
        color: #333;
        margin-top: 1px;
      }
      .item-calc {
        display: flex;
        justify-content: space-between;
        align-items: baseline;
        margin-top: 2px;
        font-size: 11.5px;
      }
      .item-calc .amt { font-weight: 700; white-space: nowrap; }
      .kv {
        display: flex;
        justify-content: space-between;
        align-items: baseline;
        gap: 8px;
        margin: 3px 0;
      }
      .kv span:last-child, .kv strong:last-child {
        white-space: nowrap;
        text-align: right;
      }
      .grand-total {
        display: flex;
        justify-content: space-between;
        align-items: baseline;
        font-size: 16px;
        font-weight: 700;
        margin-top: 6px;
        padding-top: 6px;
        border-top: 1px solid #000;
      }
    </style>
  </head>
  <body>
    <div class="center">
      <div class="brand">GiftSolutionOnline</div>
      <div class="muted">${escapeHtml(receipt.storeName)} (${escapeHtml(receipt.branchCode)})</div>
      <div>Bill: ${escapeHtml(receipt.orderNumber)}</div>
      <div class="muted">${escapeHtml(new Date(receipt.issuedAt).toLocaleString('en-IN'))}</div>
      ${receipt.isOfflineReceipt ? '<div><strong>[OFFLINE RECEIPT]</strong></div>' : ''}
    </div>
    <div class="line"></div>
    <div class="meta">
      <div><strong>Cashier :</strong> ${escapeHtml(receipt.cashierName)}</div>
      ${receipt.customerName ? `<div><strong>Customer:</strong> ${escapeHtml(receipt.customerName)}</div>` : ''}
      ${receipt.customerPhone ? `<div><strong>Mobile  :</strong> ${escapeHtml(receipt.customerPhone)}</div>` : ''}
      ${receipt.customerAddress ? `<div><strong>Address :</strong> ${escapeHtml(receipt.customerAddress)}</div>` : ''}
    </div>
    <div class="line"></div>
    <div class="col-hdr">
      <span>Item / Qty × Rate</span>
      <span>Amount</span>
    </div>
    <div>${rowsHtml}</div>
    <div class="line"></div>
    <div>
      ${
        itemSavings > 0
          ? `<div class="kv"><span>Offer Savings (Catalog)</span><span>-₹${itemSavings.toFixed(2)}</span></div>`
          : ''
      }
      ${
        receipt.couponCode
          ? `<div class="kv"><span>Offer Coupon</span><span>${escapeHtml(receipt.couponCode)}</span></div>`
          : ''
      }
      <div class="kv">
        <span>Bill Discount</span>
        <span>${receipt.discountTotal > 0 ? `-₹${receipt.discountTotal.toFixed(2)}` : '₹0.00'}</span>
      </div>
      ${
        totalSaved > 0
          ? `<div class="kv"><strong>Total Discount Saved</strong><strong>₹${totalSaved.toFixed(2)}</strong></div>`
          : ''
      }
      <div class="kv">
        <span>CGST + SGST</span>
        <span>₹${receipt.cgstTotal.toFixed(2)} + ₹${receipt.sgstTotal.toFixed(2)}</span>
      </div>
      <div class="grand-total">
        <span>TOTAL</span>
        <span>₹${receipt.grandTotal.toFixed(2)}</span>
      </div>
    </div>
    <div class="line"></div>
    ${paymentsHtml}
    <div class="line"></div>
    <div class="center">Thank you for gifting with us!</div>
  </body>
</html>`;
}

/**
 * Prints an 80mm thermal receipt via a hidden same-origin iframe so Chrome's async popup
 * blocker never drops the print job after checkout network calls.
 */
export function printThermalReceipt80mm(receipt: ThermalReceiptData) {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;

  const html = buildThermalReceiptHtml(receipt);
  const existing = document.getElementById('gso-thermal-print-frame');
  if (existing) existing.remove();

  const iframe = document.createElement('iframe');
  iframe.id = 'gso-thermal-print-frame';
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  iframe.style.visibility = 'hidden';
  document.body.appendChild(iframe);

  const doc = iframe.contentWindow?.document;
  if (!doc) return;

  doc.open();
  doc.write(html);
  doc.close();

  window.setTimeout(() => {
    try {
      iframe.contentWindow?.focus();
      iframe.contentWindow?.print();
    } catch {
      // On-screen receipt modal remains available for manual print
    }
  }, 150);
}
