import PDFDocument from 'pdfkit';
import QRCode from 'qrcode';
import bwipjs from 'bwip-js';

export interface InvoicePdfInput {
  invoiceNumber: string;
  orderNumber: string;
  issuedAt: Date;
  branchName: string;
  branchAddress: string;
  branchGstin?: string | null;
  customerName: string;
  customerPhone?: string | null;
  items: Array<{
    name: string;
    hsn: string;
    qty: number;
    unitPrice: number;
    taxable: number;
    cgst: number;
    sgst: number;
    igst: number;
    total: number;
  }>;
  subtotal: number;
  discountTotal: number;
  couponCode?: string | null;
  giftWrapTotal?: number;
  shippingFee?: number;
  cgstTotal: number;
  sgstTotal: number;
  igstTotal: number;
  grandTotal: number;
  qrPayload: string;
}

export async function generateGstInvoicePdf(input: InvoicePdfInput): Promise<Buffer> {
  const doc = new PDFDocument({ size: 'A4', margin: 40 });
  const chunks: Buffer[] = [];
  doc.on('data', (c: Buffer) => chunks.push(c));

  const qrPng = await QRCode.toBuffer(input.qrPayload, { width: 90, margin: 1 });

  doc.fontSize(18).font('Helvetica-Bold').text('TAX INVOICE — GiftSolutionOnline');
  doc.fontSize(9).font('Helvetica').text(`${input.branchName} | ${input.branchAddress}`);
  if (input.branchGstin) doc.text(`GSTIN: ${input.branchGstin}`);
  doc.moveDown(0.5);
  doc.image(qrPng, 465, 40, { width: 85 });

  doc.fontSize(10).text(`Invoice No: ${input.invoiceNumber}`);
  doc.text(`Order No: ${input.orderNumber}`);
  doc.text(`Date: ${input.issuedAt.toISOString().slice(0, 10)}`);
  doc.text(`Billed To: ${input.customerName} ${input.customerPhone ? `(${input.customerPhone})` : ''}`);
  doc.moveDown(1);

  doc.font('Helvetica-Bold').fontSize(9);
  const headerY = doc.y;
  doc.text('Item', 40, headerY, { width: 180 });
  doc.text('HSN', 225, headerY, { width: 45 });
  doc.text('Qty', 275, headerY, { width: 35, align: 'right' });
  doc.text('Taxable', 315, headerY, { width: 65, align: 'right' });
  doc.text('GST', 385, headerY, { width: 65, align: 'right' });
  doc.text('Total', 460, headerY, { width: 90, align: 'right' });
  doc.y = headerY + 14;
  doc
    .moveTo(40, doc.y)
    .lineTo(550, doc.y)
    .strokeColor('#cbd5e1')
    .lineWidth(0.75)
    .stroke();
  doc.y += 6;
  doc.font('Helvetica').fontSize(9);

  for (const item of input.items) {
    const y = doc.y;
    const gst = item.cgst + item.sgst + item.igst;
    doc.text(item.name.slice(0, 32), 40, y, { width: 180 });
    doc.text(item.hsn, 225, y, { width: 45 });
    doc.text(String(item.qty), 275, y, { width: 35, align: 'right' });
    doc.text(`Rs. ${item.taxable.toFixed(2)}`, 315, y, { width: 65, align: 'right' });
    doc.text(`Rs. ${gst.toFixed(2)}`, 385, y, { width: 65, align: 'right' });
    doc.text(`Rs. ${item.total.toFixed(2)}`, 460, y, { width: 90, align: 'right' });
    doc.y = y + 18;
  }

  doc.y += 8;
  doc
    .moveTo(40, doc.y)
    .lineTo(550, doc.y)
    .strokeColor('#cbd5e1')
    .lineWidth(0.75)
    .stroke();
  doc.y += 10;

  doc.text(`Items Subtotal: Rs. ${input.subtotal.toFixed(2)}`, 40, doc.y, {
    width: 510,
    align: 'right',
  });
  if ((input.giftWrapTotal ?? 0) > 0) {
    doc.text(`Gift Wrapping: Rs. ${(input.giftWrapTotal ?? 0).toFixed(2)}`, 40, doc.y, {
      width: 510,
      align: 'right',
    });
  }
  if (input.shippingFee !== undefined) {
    doc.text(
      input.shippingFee === 0
        ? 'Delivery Fee: FREE (Saved Rs. 79.00)'
        : `Delivery Fee: Rs. ${input.shippingFee.toFixed(2)}`,
      40,
      doc.y,
      { width: 510, align: 'right' }
    );
  }
  doc.text(
    input.couponCode && input.discountTotal > 0
      ? `Offer (${input.couponCode}) Savings: -Rs. ${input.discountTotal.toFixed(2)}`
      : `Discounts: Rs. ${input.discountTotal.toFixed(2)}`,
    40,
    doc.y,
    { width: 510, align: 'right' }
  );
  doc.text(
    `CGST: Rs. ${input.cgstTotal.toFixed(2)} | SGST: Rs. ${input.sgstTotal.toFixed(2)} | IGST: Rs. ${input.igstTotal.toFixed(2)}`,
    40,
    doc.y,
    { width: 510, align: 'right' }
  );
  doc
    .font('Helvetica-Bold')
    .fontSize(12)
    .text(`Grand Total: Rs. ${input.grandTotal.toFixed(2)}`, 40, doc.y, {
      width: 510,
      align: 'right',
    });

  doc.end();
  return new Promise<Buffer>((resolve) => {
    doc.on('end', () => resolve(Buffer.concat(chunks)));
  });
}

export async function generateShippingLabelPdf(input: {
  orderNumber: string;
  awbCode: string;
  courierName: string;
  recipientName: string;
  phone: string;
  address: string;
  pincode: string;
  codAmount?: number;
  hasGiftWrap?: boolean;
}): Promise<Buffer> {
  const doc = new PDFDocument({ size: [288, 432], margin: 16 }); // 4x6 inch label
  const chunks: Buffer[] = [];
  doc.on('data', (c: Buffer) => chunks.push(c));

  const awbPng = await bwipjs.toBuffer({
    bcid: 'code128',
    text: input.awbCode,
    scale: 2,
    height: 11,
    includetext: true,
    textxalign: 'center',
  });

  // Outer label border
  doc.rect(10, 10, 268, 412).strokeColor('#0f172a').lineWidth(1).stroke();

  doc.fontSize(12).font('Helvetica-Bold').fillColor('#0f172a').text('GiftSolutionOnline — SHIP LABEL', 18, 18, {
    width: 252,
  });
  doc.fontSize(9).font('Helvetica').fillColor('#334155').text(`Courier: ${input.courierName} | Order: ${input.orderNumber}`, 18, 36, {
    width: 252,
  });

  doc.moveTo(10, 54).lineTo(278, 54).strokeColor('#cbd5e1').lineWidth(0.75).stroke();

  const barcodeTopY = 62;
  const barcodeBoxH = 64;
  doc.image(awbPng, 24, barcodeTopY, {
    fit: [240, barcodeBoxH],
    align: 'center',
    valign: 'center',
  });

  const afterBarcodeY = barcodeTopY + barcodeBoxH + 10;
  doc.moveTo(10, afterBarcodeY).lineTo(278, afterBarcodeY).strokeColor('#cbd5e1').lineWidth(0.75).stroke();

  doc.y = afterBarcodeY + 10;
  doc.font('Helvetica-Bold').fontSize(10).fillColor('#0f172a').text('DELIVER TO:', 18, doc.y, { width: 252 });
  doc.font('Helvetica-Bold').fontSize(10).text(input.recipientName, 18, doc.y + 2, { width: 252 });
  doc.font('Helvetica').fontSize(9).text(input.address, 18, doc.y + 2, { width: 252 });
  doc.text(`PIN: ${input.pincode} | Ph: ${input.phone}`, 18, doc.y + 2, { width: 252 });

  const dividerBeforePayY = doc.y + 10;
  doc.moveTo(10, dividerBeforePayY).lineTo(278, dividerBeforePayY).strokeColor('#cbd5e1').lineWidth(0.75).stroke();

  doc.y = dividerBeforePayY + 10;
  if (input.codAmount && input.codAmount > 0) {
    doc.font('Helvetica-Bold').fontSize(12).fillColor('#0f172a').text(`COD COLLECT: Rs. ${input.codAmount.toFixed(2)}`, 18, doc.y, {
      width: 252,
    });
  } else {
    doc.font('Helvetica-Bold').fontSize(12).fillColor('#0f172a').text('PREPAID ORDER', 18, doc.y, {
      width: 252,
    });
  }
  if (input.hasGiftWrap) {
    doc.font('Helvetica-Bold').fontSize(9).fillColor('#B08415').text('[HANDLE WITH CARE — GIFT WRAPPED]', 18, doc.y + 4, {
      width: 252,
    });
  }

  doc.end();
  return new Promise<Buffer>((resolve) => {
    doc.on('end', () => resolve(Buffer.concat(chunks)));
  });
}
