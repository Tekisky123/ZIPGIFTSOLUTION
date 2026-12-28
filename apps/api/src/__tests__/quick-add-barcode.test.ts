import { beforeEach, describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import { prisma } from '@gso/database';
import {
  canViewPurchaseCost,
  formatSequentialGsSku,
  PORTALS,
  ROLE_PERMISSIONS_MAP,
  ROLES,
} from '@gso/shared';
import { createApp } from '../app.js';
import { signAccessToken } from '../modules/auth/auth.crypto.js';
import { allocateNextGsSkus, CatalogQuickService } from '../modules/catalog/catalog.quick.service.js';
import { InventoryLedgerService } from '../modules/inventory/inventory.ledger.js';

describe('Quick Add Product, Sequential GS-SKU, Code 128 Labels, Duplicate Prevention & Cost RBAC', () => {
  const app = createApp();

  const ownerToken = signAccessToken({
    sub: '11111111-1111-4111-8111-111111111111',
    sessionId: '22222222-2222-4222-8222-222222222222',
    userType: 'STAFF',
    portal: PORTALS.ADMIN,
    roles: [{ roleCode: ROLES.OWNER, branchId: null }],
    permissions: ROLE_PERMISSIONS_MAP.OWNER,
    isGlobalAccess: true,
  });

  const salesStaffPosToken = signAccessToken({
    sub: '33333333-3333-4333-8333-333333333333',
    sessionId: '44444444-4444-4444-8444-444444444444',
    userType: 'STAFF',
    portal: PORTALS.POS,
    roles: [{ roleCode: ROLES.SALES_STAFF, branchId: '55555555-5555-4555-8555-555555555555' }],
    permissions: ROLE_PERMISSIONS_MAP.SALES_STAFF,
    isGlobalAccess: false,
  });

  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('formats sequential GS SKUs cleanly and guards purchase cost RBAC', () => {
    expect(formatSequentialGsSku(1)).toBe('GS-000001');
    expect(formatSequentialGsSku(42)).toBe('GS-000042');
    expect(formatSequentialGsSku(1234567)).toBe('GS-1234567');

    expect(canViewPurchaseCost(ROLE_PERMISSIONS_MAP.OWNER, [{ roleCode: ROLES.OWNER }])).toBe(true);
    expect(
      canViewPurchaseCost(ROLE_PERMISSIONS_MAP.INVENTORY_STAFF, [{ roleCode: ROLES.INVENTORY_STAFF }])
    ).toBe(true);
    expect(
      canViewPurchaseCost(ROLE_PERMISSIONS_MAP.SALES_STAFF, [{ roleCode: ROLES.SALES_STAFF }])
    ).toBe(false);
    expect(
      canViewPurchaseCost(ROLE_PERMISSIONS_MAP.PACKING_STAFF, [{ roleCode: ROLES.PACKING_STAFF }])
    ).toBe(false);
  });

  it('allocates distinct sequential GS-XXXXXX SKUs concurrently via DB sequence', async () => {
    let seqCounter = 0;
    const mockTx = {
      $queryRaw: vi.fn().mockImplementation(async () => {
        seqCounter += 1;
        return [{ seq: BigInt(seqCounter) }];
      }),
      productVariant: { findUnique: vi.fn().mockResolvedValue(null) },
      barcode: { findUnique: vi.fn().mockResolvedValue(null) },
    };

    const [firstBatch, secondBatch] = await Promise.all([
      allocateNextGsSkus(mockTx as never, 2),
      allocateNextGsSkus(mockTx as never, 1),
    ]);

    const all = [...firstBatch, ...secondBatch];
    expect(all).toHaveLength(3);
    expect(new Set(all).size).toBe(3);
    for (const s of all) {
      expect(s).toMatch(/^GS-\d{6}$/);
    }
  });

  it('blocks accidental duplicate creation with 409 conflict details unless allowDuplicate=true', async () => {
    const catId = '66666666-6666-4666-8666-666666666666';
    vi.spyOn(prisma.product, 'findMany').mockResolvedValue([
      {
        id: '77777777-7777-4777-8777-777777777777',
        name: 'Wooden Photo Frame 5×7',
        category: { id: catId, name: 'Photo Frames' },
        images: [],
        variants: [
          {
            id: '88888888-8888-4888-8888-888888888888',
            sku: 'GS-000001',
            variantName: '5×7',
            color: null,
            size: '5×7',
            sellingPrice: '199.00',
            mrp: '199.00',
            purchasePrice: '80.00',
            barcodes: [{ barcode: 'GS-000001' }],
            inventoryBalances: [{ availableQty: '100' }],
          },
        ],
      },
    ] as never);

    const res = await request(app)
      .post('/api/v1/catalog/quick-add')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        name: 'Wooden Photo Frame 5×7',
        categoryId: catId,
        variants: [
          {
            size: '5×7',
            quantity: 50,
            purchasePrice: 80,
            sellingPrice: 199,
          },
        ],
      });

    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('CONFLICT');
    expect(res.body.error.details.duplicates[0].sku).toBe('GS-000001');
  });

  it('prevents duplicate inventory updates when receiving stock with same idempotencyKey', async () => {
    const branchId = '55555555-5555-4555-8555-555555555555';
    const warehouseId = '99999999-9999-4999-8999-999999999999';
    const variantId = '88888888-8888-4888-8888-888888888888';

    const postMovementSpy = vi.spyOn(InventoryLedgerService, 'postMovement').mockResolvedValue({
      balance: {
        branchId,
        warehouseId,
        variantId,
        availableQty: '150',
        avgLandedCost: '80',
      },
      transaction: { id: 'tx-1' },
      unitCostUsed: 80,
    } as never);

    vi.spyOn(prisma.auditLog, 'create').mockResolvedValue({} as never);

    let recordedTx: unknown = null;
    vi.spyOn(prisma, '$transaction').mockImplementation(async (fn: unknown) => {
      const tx = {
        stockTransaction: {
          findFirst: vi.fn().mockImplementation(async () => recordedTx),
        },
        inventoryBalance: {
          findUnique: vi.fn().mockResolvedValue({
            branchId,
            warehouseId,
            variantId,
            availableQty: '150',
            avgLandedCost: '80',
          }),
        },
        productVariant: {
          findUnique: vi.fn().mockResolvedValue({
            id: variantId,
            sku: 'GS-000001',
            purchasePrice: '80',
            deletedAt: null,
          }),
        },
        branch: {
          findUnique: vi.fn().mockResolvedValue({
            id: branchId,
            code: 'MAIN',
            isActive: true,
            deletedAt: null,
          }),
        },
        warehouse: {
          findFirst: vi.fn().mockResolvedValue({
            id: warehouseId,
            isActive: true,
          }),
        },
      };
      const out = await (fn as (t: typeof tx) => Promise<unknown>)(tx);
      recordedTx = { id: 'tx-1', warehouseId, variantId };
      return out;
    });

    const payload = {
      branchId,
      variantId,
      quantity: 50,
      unitCost: 80,
      idempotencyKey: 'batch-receive-wooden-frame-01',
    };

    const first = await request(app)
      .post('/api/v1/inventory/receive')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send(payload);
    expect(first.status).toBe(201);
    expect(first.body.data.duplicateSkipped).toBe(false);

    const second = await request(app)
      .post('/api/v1/inventory/receive')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send(payload);
    expect(second.status).toBe(200);
    expect(second.body.data.duplicateSkipped).toBe(true);
    expect(postMovementSpy).toHaveBeenCalledTimes(1);
  });

  it('protects purchasePrice and avgLandedCost from unauthorized / SALES_STAFF requests', async () => {
    const productFixture = {
      id: '77777777-7777-4777-8777-777777777777',
      name: 'Wooden Photo Frame 5×7',
      category: { id: 'cat-1', name: 'Home Decor', slug: 'home-decor', parentId: null, parent: null },
      brand: null,
      gstSlab: { id: 'slab-1', name: 'GST 18%', hsnCode: '4414', ratePercent: '18.00' },
      images: [],
      variants: [
        {
          id: '88888888-8888-4888-8888-888888888888',
          sku: 'GS-000001',
          variantName: '5×7',
          purchasePrice: '80.00',
          mrp: '199.00',
          sellingPrice: '199.00',
          discountPrice: null,
          barcodes: [{ barcode: 'GS-000001', format: 'CODE128' }],
          inventoryBalances: [{ availableQty: '100' }],
        },
      ],
    };

    vi.spyOn(prisma.product, 'findMany').mockResolvedValue([productFixture] as never);
    vi.spyOn(prisma.product, 'count').mockResolvedValue(1);

    const publicRes = await request(app).get('/api/v1/catalog/products');
    expect(publicRes.status).toBe(200);
    expect(publicRes.body.data[0].variants[0].purchasePrice).toBeUndefined();

    const staffRes = await request(app)
      .get('/api/v1/catalog/products')
      .set('Authorization', `Bearer ${salesStaffPosToken}`);
    expect(staffRes.status).toBe(200);
    expect(staffRes.body.data[0].variants[0].purchasePrice).toBeUndefined();

    const ownerRes = await request(app)
      .get('/api/v1/catalog/products')
      .set('Authorization', `Bearer ${ownerToken}`);
    expect(ownerRes.status).toBe(200);
    expect(ownerRes.body.data[0].variants[0].purchasePrice).toBe('80.00');
  });

  it('generates 100 Epson M200 A4 Code 128 labels & 50x25mm labels without changing stock', async () => {
    const variantId = '88888888-8888-4888-8888-888888888888';
    vi.spyOn(prisma.productVariant, 'findMany').mockResolvedValue([
      {
        id: variantId,
        sku: 'GS-000001',
        variantName: '5×7',
        sellingPrice: '199.00',
        discountPrice: null,
        mrp: '249.00',
        product: { name: 'Wooden Photo Frame 5×7' },
        barcodes: [{ barcode: 'GS-000001' }],
      },
    ] as never);

    const stockCreateSpy = vi.spyOn(prisma.stockTransaction, 'create');

    const a4Res = await request(app)
      .post('/api/v1/catalog/labels/pdf')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        items: [{ variantId, copies: 100 }],
        preset: 'A4_3X8',
        showPrice: true,
        priceType: 'SELLING',
      });

    expect(a4Res.status).toBe(200);
    expect(a4Res.headers['content-type']).toContain('application/pdf');
    expect(Buffer.from(a4Res.body).subarray(0, 5).toString('ascii')).toBe('%PDF-');

    const thermalRes = await request(app)
      .post('/api/v1/catalog/labels/pdf')
      .set('Authorization', `Bearer ${salesStaffPosToken}`)
      .send({
        items: [{ variantId, copies: 2 }],
        preset: 'THERMAL_50X25',
        showPrice: false,
      });

    expect(thermalRes.status).toBe(200);
    expect(Buffer.from(thermalRes.body).subarray(0, 5).toString('ascii')).toBe('%PDF-');
    expect(stockCreateSpy).not.toHaveBeenCalled();
  }, 15000);

  it('suggests product hints without fabricating prices when AI key is absent', async () => {
    vi.spyOn(prisma.category, 'findMany').mockResolvedValue([
      { id: 'cat-main', name: 'Home Decor', slug: 'home-decor', parentId: null },
      { id: 'cat-sub', name: 'Photo Frames', slug: 'photo-frames', parentId: 'cat-main' },
    ] as never);

    const suggested = await CatalogQuickService.suggestFromPhoto({
      fileName: 'wooden_photo_frame_5x7.jpg',
    });

    expect(suggested.suggestedName).toBe('Wooden Photo Frame 5x7');
    expect(suggested.suggestedMainCategoryId).toBe('cat-main');
    expect(suggested.suggestedSubCategoryId).toBe('cat-sub');
    expect(suggested.visibleAttributes.size).toBe('5×7');
    expect((suggested as unknown as Record<string, unknown>).sellingPrice).toBeUndefined();
  });

  it('soft-deletes mistakenly added product via DELETE /catalog/products/:id cleanly', async () => {
    const productId = '77777777-7777-4777-8777-777777777777';
    const variantId = '88888888-8888-4888-8888-888888888888';
    const productUpdateSpy = vi.fn().mockResolvedValue({});
    const variantUpdateSpy = vi.fn().mockResolvedValue({});
    const balanceDeleteSpy = vi.fn().mockResolvedValue({});

    vi.spyOn(prisma.product, 'findUnique').mockResolvedValue({
      id: productId,
      name: 'Mistaken Item',
      slug: 'mistaken-item',
      deletedAt: null,
      variants: [{ id: variantId, sku: 'GS-000099' }],
    } as never);
    vi.spyOn(prisma, '$transaction').mockImplementation(async (fn: unknown) => {
      const tx = {
        orderItem: { count: vi.fn().mockResolvedValue(0) },
        cartItem: { deleteMany: vi.fn().mockResolvedValue({}) },
        wishlistItem: { deleteMany: vi.fn().mockResolvedValue({}) },
        barcode: { deleteMany: vi.fn().mockResolvedValue({}) },
        inventoryBalance: { deleteMany: balanceDeleteSpy },
        productVariant: { updateMany: variantUpdateSpy },
        product: { update: productUpdateSpy },
      };
      return (fn as (t: typeof tx) => Promise<unknown>)(tx);
    });
    vi.spyOn(prisma.auditLog, 'create').mockResolvedValue({} as never);

    const res = await request(app)
      .delete(`/api/v1/catalog/products/${productId}`)
      .set('Authorization', `Bearer ${ownerToken}`);

    expect(res.status).toBe(200);
    expect(res.body.data.deleted).toBe(true);
    expect(variantUpdateSpy).toHaveBeenCalledTimes(1);
    expect(productUpdateSpy).toHaveBeenCalledTimes(1);
    expect(balanceDeleteSpy).toHaveBeenCalledTimes(1);
  });
});
