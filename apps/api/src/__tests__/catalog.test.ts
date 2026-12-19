import { beforeEach, describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import { prisma } from '@gso/database';
import {
  generateEan13,
  generateSku,
  isValidEan13,
  PORTALS,
  ROLE_PERMISSIONS_MAP,
  ROLES,
} from '@gso/shared';
import { createApp } from '../app.js';
import { CatalogBulkService } from '../modules/catalog/catalog.bulk.js';
import { signAccessToken } from '../modules/auth/auth.crypto.js';

describe('Phase 3: Product, Category, Barcode, Bulk Import & Price Update', () => {
  const app = createApp();
  const ownerToken = signAccessToken({
    sub: '77777777-7777-4777-8777-777777777777',
    sessionId: '88888888-8888-4888-8888-888888888888',
    userType: 'STAFF',
    portal: PORTALS.ADMIN,
    roles: [{ roleCode: ROLES.OWNER, branchId: null }],
    permissions: ROLE_PERMISSIONS_MAP.OWNER,
    isGlobalAccess: true,
  });

  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('generates valid Indian GS1 (890) EAN-13 barcodes and deterministic SKUs', () => {
    const ean = generateEan13(123456789);
    expect(ean).toHaveLength(13);
    expect(ean.startsWith('890')).toBe(true);
    expect(isValidEan13(ean)).toBe(true);
    expect(isValidEan13(`${ean.slice(0, 12)}9`)).toBe(ean.endsWith('9'));

    const sku = generateSku({
      categoryCode: 'Teddy Bears',
      productName: 'Plush Heart Bear',
      color: 'Red',
      size: 'XL',
      suffix: '001',
    });
    expect(sku).toBe('TED-PLUS-RED-XL-001');
  });

  it('logs PriceChangeLog entries during bulk price updates', async () => {
    const variantId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
    const priceLogSpy = vi.fn().mockResolvedValue({});
    const variantUpdateSpy = vi.fn().mockResolvedValue({
      id: variantId,
      purchasePrice: '300.00',
      sellingPrice: '599.00',
      discountPrice: '549.00',
    });

    vi.spyOn(prisma, '$transaction').mockImplementation(async (fn: unknown) => {
      const tx = {
        productVariant: {
          findUnique: vi.fn().mockResolvedValue({
            id: variantId,
            sku: 'GFT-BEAR-01',
            deletedAt: null,
            purchasePrice: '250.00',
            sellingPrice: '499.00',
            discountPrice: null,
          }),
          update: variantUpdateSpy,
        },
        priceChangeLog: {
          create: priceLogSpy,
        },
      };
      return (fn as (t: typeof tx) => Promise<unknown>)(tx);
    });
    vi.spyOn(prisma.auditLog, 'create').mockResolvedValue({} as never);

    const res = await request(app)
      .post('/api/v1/catalog/bulk-price-update')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        reason: 'Diwali Festival Margin Adjustment',
        items: [{ variantId, sellingPrice: 599, discountPrice: 549 }],
      });

    expect(res.status).toBe(200);
    expect(res.body.data.updatedCount).toBe(1);
    expect(priceLogSpy).toHaveBeenCalledTimes(1);
  });

  it('imports CSV catalog rows and reports per-row validation errors cleanly', async () => {
    vi.spyOn(prisma.category, 'findMany').mockResolvedValue([
      { id: 'cat-1', name: 'Teddy Bears', slug: 'teddy-bears' },
    ] as never);
    vi.spyOn(prisma.gstTaxSlab, 'findMany').mockResolvedValue([
      { id: 'slab-18', ratePercent: '18.00' },
    ] as never);
    vi.spyOn(prisma, '$transaction').mockImplementation(async (fn: unknown) => {
      const tx = {
        product: {
          findUnique: vi.fn().mockResolvedValue(null),
          create: vi.fn().mockResolvedValue({ id: 'prod-1' }),
        },
        productVariant: { create: vi.fn().mockResolvedValue({ id: 'var-1' }) },
        barcode: { create: vi.fn().mockResolvedValue({ id: 'bc-1' }) },
      };
      return (fn as (t: typeof tx) => Promise<unknown>)(tx);
    });
    vi.spyOn(prisma.bulkImportJob, 'create').mockResolvedValue({} as never);

    const csv = [
      'name,category,gstRate,purchasePrice,mrp,sellingPrice,color',
      'Giant Teddy Bear,Teddy Bears,18,450,999,899,Pink',
      'Invalid Row,Unknown Category,18,100,0,0,Blue',
    ].join('\n');

    const summary = await CatalogBulkService.importCsvOrExcel(
      Buffer.from(csv, 'utf8'),
      'csv',
      '77777777-7777-4777-8777-777777777777'
    );

    expect(summary.totalRows).toBe(2);
    expect(summary.successRows).toBe(1);
    expect(summary.failedRows).toBe(1);
    expect(summary.errors[0]?.row).toBe(3);
  });

  it('generates printable barcode PDF bytes using bwip-js and pdfkit', async () => {
    vi.spyOn(prisma.productVariant, 'findMany').mockResolvedValue([
      {
        id: 'var-1',
        sku: 'TED-BEAR-01',
        mrp: '899.00',
        product: { name: 'Giant Teddy Bear' },
        barcodes: [{ barcode: generateEan13(100000001) }],
      },
    ] as never);

    const pdf = await CatalogBulkService.generateBarcodeLabelsPdf(['var-1'], 3);
    expect(pdf.subarray(0, 4).toString('ascii')).toBe('%PDF');
    expect(pdf.length).toBeGreaterThan(500);
  });
});
