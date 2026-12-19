import ExcelJS from 'exceljs';
import PDFDocument from 'pdfkit';
import bwipjs from 'bwip-js';
import { prisma, Prisma } from '@gso/database';
import { AppError, ErrorCodes, generateEan13, generateSku, slugify } from '@gso/shared';
import { postOpeningStockMovement } from './catalog.opening-stock.js';

export interface BulkImportSummary {
  totalRows: number;
  successRows: number;
  failedRows: number;
  errors: Array<{ row: number; message: string }>;
}

export const CatalogBulkService = {
  async importCsvOrExcel(buffer: Buffer, format: 'csv' | 'xlsx', actorUserId: string): Promise<BulkImportSummary> {
    const workbook = new ExcelJS.Workbook();
    if (format === 'csv') {
      const { Readable } = await import('node:stream');
      await workbook.csv.read(Readable.from(buffer));
    } else {
      await workbook.xlsx.load(buffer as unknown as ArrayBuffer);
    }

    const sheet = workbook.worksheets[0];
    if (!sheet) {
      throw new AppError('Uploaded spreadsheet contains no worksheets', 400, ErrorCodes.VALIDATION_ERROR);
    }

    const headers: string[] = [];
    sheet.getRow(1).eachCell((cell, colNumber) => {
      headers[colNumber] = String(cell.value ?? '').trim().toLowerCase();
    });

    const categories = await prisma.category.findMany({ where: { deletedAt: null } });
    const gstSlabs = await prisma.gstTaxSlab.findMany({ where: { isActive: true } });
    const catBySlug = new Map(categories.map((c) => [c.slug, c]));
    const catsByLowerName = new Map<string, typeof categories>();
    for (const c of categories) {
      const key = c.name.toLowerCase();
      const list = catsByLowerName.get(key) ?? [];
      list.push(c);
      catsByLowerName.set(key, list);
    }
    const slabByRate = new Map(gstSlabs.map((s) => [Number(s.ratePercent), s]));

    const resolveCategory = (rawCat: string, rawSub: string) => {
      let parentInput = rawCat.trim();
      let subInput = rawSub.trim();
      if (!subInput && (parentInput.includes('>') || parentInput.includes('›'))) {
        const parts = parentInput.split(/[>›]/).map((p) => p.trim());
        parentInput = parts[0] ?? '';
        subInput = parts[1] ?? '';
      }
      const pLower = parentInput.toLowerCase();
      const sLower = subInput.toLowerCase();
      if (subInput) {
        const parent =
          catBySlug.get(slugify(parentInput)) ??
          catsByLowerName.get(pLower)?.find((c) => !c.parentId) ??
          catsByLowerName.get(pLower)?.[0];
        if (parent) {
          const child =
            categories.find(
              (c) =>
                c.parentId === parent.id &&
                (c.name.toLowerCase() === sLower || c.slug === slugify(subInput))
            ) ?? catBySlug.get(slugify(subInput));
          if (child) return child;
        }
        const subCandidates = catsByLowerName.get(sLower);
        if (subCandidates?.[0]) return subCandidates[0];
      }
      return (
        catBySlug.get(slugify(parentInput)) ??
        catsByLowerName.get(pLower)?.[0]
      );
    };

    let totalRows = 0;
    let successRows = 0;
    const errors: Array<{ row: number; message: string }> = [];

    for (let r = 2; r <= sheet.rowCount; r++) {
      const row = sheet.getRow(r);
      const record: Record<string, string> = {};
      let hasValue = false;
      row.eachCell((cell, colNumber) => {
        const key = headers[colNumber];
        if (key) {
          const val = String(cell.value ?? '').trim();
          record[key] = val;
          if (val) hasValue = true;
        }
      });
      if (!hasValue) continue;
      totalRows++;

      try {
        const name = record.name;
        const category = resolveCategory(
          record.category ?? '',
          record.subcategory ?? record.sub_category ?? ''
        );
        if (!name || !category) {
          throw new Error('Missing valid product name or category/subcategory');
        }

        const gstRate = Number(record.gstrate ?? record.gst_rate ?? 18);
        const gstSlab = slabByRate.get(gstRate) ?? gstSlabs[0];
        if (!gstSlab) {
          throw new Error('No active GST tax slab configured');
        }

        const purchasePrice = Number(record.purchaseprice ?? record.purchase_price ?? 0);
        const mrp = Number(record.mrp ?? record.sellingprice ?? record.selling_price ?? 0);
        const sellingPrice = Number(record.sellingprice ?? record.selling_price ?? mrp);
        const rawDiscount = record.discountprice ?? record.discount_price;
        const discountPrice =
          rawDiscount !== undefined && rawDiscount !== '' && Number(rawDiscount) > 0
            ? Number(rawDiscount)
            : null;
        const openingStock = Math.max(
          0,
          Number(record.openingstock ?? record.opening_stock ?? record.stock ?? record.qty ?? 0) || 0
        );
        const rawCustom = (record.iscustomizable ?? record.is_customizable ?? '').toLowerCase();
        const isCustomizable = rawCustom === 'true' || rawCustom === 'yes' || rawCustom === '1';
        const imageUrl = (record.imageurl ?? record.image_url ?? '').trim();

        if (sellingPrice <= 0) {
          throw new Error('Selling price must be greater than zero');
        }

        const sku =
          record.sku?.toUpperCase() ||
          generateSku({
            categoryCode: category.name,
            productName: name,
            color: record.color,
            size: record.size,
          });
        const barcode = record.barcode || generateEan13();

        await prisma.$transaction(async (tx) => {
          const baseSlug = slugify(name);
          const slugExists = await tx.product.findUnique({ where: { slug: baseSlug } });
          const product = await tx.product.create({
            data: {
              categoryId: category.id,
              gstSlabId: gstSlab.id,
              name,
              slug: slugExists ? `${baseSlug}-${Date.now().toString(36)}-${r}` : baseSlug,
              shortDescription: record.shortdescription || undefined,
              isCustomizable,
              status: 'ACTIVE',
            },
          });
          if (imageUrl && (imageUrl.startsWith('http://') || imageUrl.startsWith('https://') || imageUrl.startsWith('/'))) {
            await tx.productImage.create({
              data: {
                productId: product.id,
                url: imageUrl,
                altText: name,
                sortOrder: 0,
                isPrimary: true,
              },
            });
          }
          const variant = await tx.productVariant.create({
            data: {
              productId: product.id,
              sku,
              variantName: record.variantname || [record.color, record.size].filter(Boolean).join(' / ') || 'Standard',
              color: record.color || null,
              size: record.size || null,
              purchasePrice: new Prisma.Decimal(purchasePrice),
              mrp: new Prisma.Decimal(mrp),
              sellingPrice: new Prisma.Decimal(sellingPrice),
              discountPrice: discountPrice !== null ? new Prisma.Decimal(discountPrice) : null,
            },
          });
          await tx.barcode.create({
            data: {
              variantId: variant.id,
              barcode,
              format: /^\d{13}$/.test(barcode) ? 'EAN13' : 'CODE128',
              isPrimary: true,
            },
          });
          if (openingStock > 0) {
            await postOpeningStockMovement(tx, {
              variantId: variant.id,
              sku,
              quantity: openingStock,
              unitCost: purchasePrice,
              actorUserId,
              notes: 'Opening stock via bulk CSV/Excel import',
            });
          }
        });
        successRows++;
      } catch (err) {
        errors.push({
          row: r,
          message: err instanceof Error ? err.message : 'Row import failed',
        });
      }
    }

    await prisma.bulkImportJob.create({
      data: {
        type: 'PRODUCT_IMPORT',
        fileUrl: `upload://${format}`,
        status: errors.length === totalRows && totalRows > 0 ? 'FAILED' : 'COMPLETED',
        totalRows,
        successRows,
        failedRows: errors.length,
        createdByUserId: actorUserId,
        completedAt: new Date(),
      },
    });

    return {
      totalRows,
      successRows,
      failedRows: errors.length,
      errors,
    };
  },

  async exportCatalogCsv(): Promise<string> {
    const variants = await prisma.productVariant.findMany({
      where: { deletedAt: null },
      include: {
        product: {
          include: {
            category: { include: { parent: true } },
            gstSlab: true,
            images: { orderBy: { sortOrder: 'asc' }, take: 1 },
          },
        },
        barcodes: { where: { isPrimary: true }, take: 1 },
        inventoryBalances: {
          where: { branch: { isDefault: true, isActive: true }, warehouse: { isDamagedBin: false } },
          select: { availableQty: true },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    const lines = [
      'sku,barcode,name,category,subcategory,variantName,color,size,gstRate,purchasePrice,mrp,sellingPrice,discountPrice,openingStock,isCustomizable,imageUrl',
    ];

    const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;

    for (const v of variants) {
      const cat = v.product.category;
      const parentName = cat.parent ? cat.parent.name : cat.name;
      const subName = cat.parent ? cat.name : '';
      const stock = v.inventoryBalances.reduce((s, b) => s + Number(b.availableQty), 0);
      lines.push(
        [
          esc(v.sku),
          esc(v.barcodes[0]?.barcode ?? ''),
          esc(v.product.name),
          esc(parentName),
          esc(subName),
          esc(v.variantName),
          esc(v.color ?? ''),
          esc(v.size ?? ''),
          v.product.gstSlab.ratePercent.toString(),
          v.purchasePrice.toString(),
          v.mrp.toString(),
          v.sellingPrice.toString(),
          v.discountPrice?.toString() ?? '',
          stock.toString(),
          v.product.isCustomizable ? 'true' : 'false',
          esc(v.product.images[0]?.url ?? ''),
        ].join(',')
      );
    }

    return lines.join('\n');
  },

  generateImportTemplateCsv(): string {
    return [
      'name,category,subcategory,color,size,gstRate,purchasePrice,mrp,sellingPrice,discountPrice,openingStock,isCustomizable,imageUrl',
      '"Royal Aher Dryfruit Box","Wedding, Culture & Traditions","Aher & Kelvan Wedding Gifts","Saffron Gold","Medium",12,420,899,799,699,25,true,""',
      '"Executive Doctor Desk Organiser","MR & Doctor Gifting","MR Bulk Doctor Gift Combos","Walnut Gold","Standard",18,310,699,599,,40,true,""',
      '"Corporate Welcome Diary & Flask Set","Bulk Orders & Corporate Gifting","Corporate Welcome Kits & Hampers","Navy","Set of 2",18,480,1099,949,849,60,true,""',
    ].join('\n');
  },

  async generateBarcodeLabelsPdf(variantIds: string[], copies = 1): Promise<Buffer> {
    const variants = await prisma.productVariant.findMany({
      where: { id: { in: variantIds }, deletedAt: null },
      include: {
        product: { select: { name: true } },
        barcodes: { where: { isPrimary: true }, take: 1 },
      },
    });

    if (variants.length === 0) {
      throw new AppError('No variants found for barcode labels', 404, ErrorCodes.NOT_FOUND);
    }

    const doc = new PDFDocument({ size: 'A4', margin: 24 });
    const chunks: Buffer[] = [];
    doc.on('data', (chunk: Buffer) => chunks.push(chunk));

    let col = 0;
    let rowY = 24;
    const labelW = 175;
    const labelH = 95;
    const safeCopies = Math.max(1, Math.min(60, Math.floor(copies)));

    for (const v of variants) {
      const code = v.barcodes[0]?.barcode ?? v.sku;
      const bcid = /^\d{13}$/.test(code) ? 'ean13' : 'code128';
      const pngBuffer = await bwipjs.toBuffer({
        bcid,
        text: code,
        scale: 2,
        height: 10,
        includetext: true,
        textxalign: 'center',
      });

      for (let c = 0; c < safeCopies; c++) {
        const x = 24 + col * (labelW + 12);
        doc.rect(x, rowY, labelW, labelH).stroke('#cbd5e1');
        doc.fontSize(8).fillColor('#0f172a').text(v.product.name.slice(0, 30), x + 8, rowY + 6, {
          width: labelW - 16,
          lineBreak: false,
        });
        doc
          .fontSize(7)
          .fillColor('#475569')
          .text(
            `SKU: ${v.sku} | MRP Rs. ${Number(v.mrp).toFixed(2)}`,
            x + 8,
            rowY + 19,
            { width: labelW - 16, lineBreak: false }
          );
        doc.image(pngBuffer, x + 12, rowY + 34, {
          fit: [labelW - 24, 52],
          align: 'center',
          valign: 'center',
        });

        col++;
        if (col === 3) {
          col = 0;
          rowY += labelH + 12;
          if (rowY + labelH > 780) {
            doc.addPage();
            rowY = 24;
          }
        }
      }
    }

    doc.end();
    return new Promise<Buffer>((resolve) => {
      doc.on('end', () => resolve(Buffer.concat(chunks)));
    });
  },
};
