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

export type BarcodeLabelPreset =
  | 'A4_3X8'
  | 'A4_4X10'
  | 'A4_5X13'
  | 'A4_CUSTOM'
  | 'THERMAL_50X25'
  | 'THERMAL_38X25';

export interface GenerateBarcodeLabelsOptions {
  variantIds?: string[];
  copies?: number;
  items?: Array<{ variantId: string; copies: number }>;
  preset?: BarcodeLabelPreset;
  showPrice?: boolean;
  priceType?: 'SELLING' | 'MRP';
  showCutLines?: boolean;
  columns?: number;
  rows?: number;
}

const MM_TO_PT = 2.83464567;
const A4_WIDTH_PT = 595.28;
const A4_HEIGHT_PT = 841.89;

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

  async generateBarcodeLabelsPdf(
    variantIdsOrOptions: string[] | GenerateBarcodeLabelsOptions,
    copiesArg = 1
  ): Promise<Buffer> {
    const opts: GenerateBarcodeLabelsOptions = Array.isArray(variantIdsOrOptions)
      ? { variantIds: variantIdsOrOptions, copies: copiesArg }
      : variantIdsOrOptions;

    const requestedItems =
      opts.items && opts.items.length > 0
        ? opts.items.map((item) => ({
            variantId: item.variantId,
            copies: Math.max(1, Math.min(500, Math.floor(item.copies))),
          }))
        : (opts.variantIds ?? []).map((variantId) => ({
            variantId,
            copies: Math.max(1, Math.min(500, Math.floor(opts.copies ?? 1))),
          }));

    if (requestedItems.length === 0) {
      throw new AppError('Specify at least one variant to print labels', 400, ErrorCodes.VALIDATION_ERROR);
    }

    const totalRequested = requestedItems.reduce((sum, i) => sum + i.copies, 0);
    if (totalRequested > 1000) {
      throw new AppError(
        'Maximum 1,000 barcode labels can be generated in a single PDF batch',
        400,
        ErrorCodes.VALIDATION_ERROR
      );
    }

    const uniqueIds = Array.from(new Set(requestedItems.map((i) => i.variantId)));
    const variants = await prisma.productVariant.findMany({
      where: { id: { in: uniqueIds }, deletedAt: null },
      include: {
        product: { select: { name: true } },
        barcodes: { orderBy: [{ isPrimary: 'desc' }, { createdAt: 'asc' }], take: 1 },
      },
    });

    if (variants.length === 0) {
      throw new AppError('No variants found for barcode labels', 404, ErrorCodes.NOT_FOUND);
    }

    const variantMap = new Map(variants.map((v) => [v.id, v]));
    const preset: BarcodeLabelPreset = opts.preset ?? 'A4_3X8';
    const showPrice = opts.showPrice ?? true;
    const priceType = opts.priceType ?? 'SELLING';
    const showCutLines = opts.showCutLines ?? true;

    const isThermal = preset === 'THERMAL_50X25' || preset === 'THERMAL_38X25';
    const thermalW = preset === 'THERMAL_38X25' ? 38 * MM_TO_PT : 50 * MM_TO_PT;
    const thermalH = 25 * MM_TO_PT;

    const gridMap: Record<string, { cols: number; rows: number }> = {
      A4_3X8: { cols: 3, rows: 8 },
      A4_4X10: { cols: 4, rows: 10 },
      A4_5X13: { cols: 5, rows: 13 },
      A4_CUSTOM: {
        cols: Math.max(1, Math.min(6, opts.columns ?? 3)),
        rows: Math.max(1, Math.min(16, opts.rows ?? 8)),
      },
    };
    const grid = gridMap[preset] ?? { cols: 3, rows: 8 };

    const marginX = 20;
    const marginY = 28;
    const gapX = grid.cols >= 5 ? 6 : 8;
    const gapY = grid.rows >= 12 ? 4 : 6;
    const a4LabelW = (A4_WIDTH_PT - marginX * 2 - gapX * (grid.cols - 1)) / grid.cols;
    const a4LabelH = (A4_HEIGHT_PT - marginY * 2 - gapY * (grid.rows - 1)) / grid.rows;

    const doc = new PDFDocument(
      isThermal
        ? { size: [thermalW, thermalH], margin: 0, autoFirstPage: false }
        : { size: 'A4', margin: 0, autoFirstPage: false }
    );
    const chunks: Buffer[] = [];
    doc.on('data', (chunk: Buffer) => chunks.push(chunk));

    // Pre-generate crisp pure-black barcode PNG buffers once per variant with Code 128 quiet zones
    const pngCache = new Map<string, { png: Buffer; code: string }>();
    for (const v of variants) {
      const code = v.barcodes[0]?.barcode ?? v.sku;
      const bcid = /^\d{13}$/.test(code) ? 'ean13' : 'code128';
      const png = await bwipjs.toBuffer({
        bcid,
        text: code,
        scale: 3,
        height: 11,
        includetext: false,
        paddingwidth: 12,
        paddingheight: 2,
        backgroundcolor: 'ffffff',
        barcolor: '000000',
      } as Parameters<typeof bwipjs.toBuffer>[0]);
      pngCache.set(v.id, { png, code });
    }

    const drawSingleLabel = (
      v: (typeof variants)[number],
      cached: { png: Buffer; code: string },
      x: number,
      y: number,
      w: number,
      h: number,
      drawBorder: boolean
    ) => {
      if (drawBorder) {
        doc.save();
        doc.lineWidth(0.4).rect(x, y, w, h).stroke('#cbd5e1');
        doc.restore();
      }

      const padX = Math.max(4, Math.min(8, w * 0.045));
      const padY = Math.max(3, Math.min(6, h * 0.06));
      const compact = h < 66 || w < 118;

      const variantSuffix =
        v.variantName && v.variantName.toLowerCase() !== 'standard' ? ` (${v.variantName})` : '';
      const displayTitle = `${v.product.name}${variantSuffix}`;
      const titleFontSize = compact ? 6.5 : 8;
      doc
        .font('Helvetica-Bold')
        .fontSize(titleFontSize)
        .fillColor('#000000')
        .text(displayTitle, x + padX, y + padY, {
          width: w - padX * 2,
          height: titleFontSize + 2,
          ellipsis: true,
          lineBreak: false,
        });

      const footerFontSize = compact ? 6 : 7.2;
      const footerY = y + h - padY - footerFontSize - 1;
      const barcodeTopY = y + padY + titleFontSize + 3;
      const barcodeMaxH = Math.max(18, footerY - barcodeTopY - 2);

      doc.image(cached.png, x + padX, barcodeTopY, {
        fit: [w - padX * 2, barcodeMaxH],
        align: 'center',
        valign: 'center',
      });

      const effectiveSell = Number(v.discountPrice ?? v.sellingPrice);
      const shownAmount = priceType === 'MRP' ? Number(v.mrp) : effectiveSell;
      const priceLabel = showPrice
        ? `${priceType === 'MRP' ? 'MRP ' : ''}Rs.${Number.isInteger(shownAmount) ? shownAmount : shownAmount.toFixed(2)}`
        : '';

      doc.font('Helvetica-Bold').fontSize(footerFontSize).fillColor('#000000');
      if (priceLabel) {
        const halfW = (w - padX * 2) * 0.56;
        doc.text(v.sku, x + padX, footerY, { width: halfW, lineBreak: false });
        doc.text(priceLabel, x + padX + halfW, footerY, {
          width: w - padX * 2 - halfW,
          align: 'right',
          lineBreak: false,
        });
      } else {
        doc.text(v.sku, x + padX, footerY, {
          width: w - padX * 2,
          align: 'center',
          lineBreak: false,
        });
      }
    };

    if (isThermal) {
      for (const reqItem of requestedItems) {
        const v = variantMap.get(reqItem.variantId);
        const cached = v ? pngCache.get(v.id) : undefined;
        if (!v || !cached) continue;
        for (let c = 0; c < reqItem.copies; c++) {
          doc.addPage({ size: [thermalW, thermalH], margin: 0 });
          drawSingleLabel(v, cached, 0, 0, thermalW, thermalH, false);
        }
      }
    } else {
      let slotIndex = 0;
      const perPage = grid.cols * grid.rows;
      for (const reqItem of requestedItems) {
        const v = variantMap.get(reqItem.variantId);
        const cached = v ? pngCache.get(v.id) : undefined;
        if (!v || !cached) continue;
        for (let c = 0; c < reqItem.copies; c++) {
          const pageSlot = slotIndex % perPage;
          if (pageSlot === 0) {
            doc.addPage({ size: 'A4', margin: 0 });
          }
          const col = pageSlot % grid.cols;
          const row = Math.floor(pageSlot / grid.cols);
          const x = marginX + col * (a4LabelW + gapX);
          const y = marginY + row * (a4LabelH + gapY);
          drawSingleLabel(v, cached, x, y, a4LabelW, a4LabelH, showCutLines);
          slotIndex++;
        }
      }
    }

    doc.end();
    return new Promise<Buffer>((resolve) => {
      doc.on('end', () => resolve(Buffer.concat(chunks)));
    });
  },
};
