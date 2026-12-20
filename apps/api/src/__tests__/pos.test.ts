import { beforeEach, describe, expect, it, vi } from 'vitest';
import { prisma, Prisma } from '@gso/database';
import { PORTALS, ROLE_PERMISSIONS_MAP, ROLES } from '@gso/shared';
import type { AccessTokenPayload } from '../modules/auth/auth.crypto.js';
import { PosService } from '../modules/pos/pos.service.js';

const cashierActor: AccessTokenPayload = {
  sub: 'user-cashier-1',
  sessionId: 'sess-pos-1',
  userType: 'STAFF',
  portal: PORTALS.POS,
  roles: [{ roleCode: ROLES.SALES_STAFF, branchId: 'branch-nnd' }],
  permissions: ROLE_PERMISSIONS_MAP.SALES_STAFF,
  isGlobalAccess: false,
};

describe('Phase 6: Custom POS, Split Payments, Offline Sync & Cash Close', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('prevents duplicate billing via clientTxId idempotency during offline batch sync', async () => {
    vi.spyOn(prisma.posOfflineSyncLog, 'findUnique').mockResolvedValueOnce({
      id: 'sync-1',
      clientTxId: '11111111-1111-4111-8111-111111111111',
    } as never);

    const res = await PosService.syncOfflineBatch(
      {
        registerId: '22222222-2222-4222-8222-222222222222',
        branchId: '33333333-3333-4333-8333-333333333333',
        transactions: [
          {
            clientTxId: '11111111-1111-4111-8111-111111111111',
            branchId: '33333333-3333-4333-8333-333333333333',
            warehouseId: '44444444-4444-4444-8444-444444444444',
            customerPhone: '+919876543210',
            customerName: 'Walk-in Guest',
            customerAddress: 'Shop Counter, Nanded',
            orderDiscountAmount: 0,
            allowNegativeStock: false,
            items: [{ variantId: '55555555-5555-4555-8555-555555555555', quantity: 1, discountAmount: 0 }],
            payments: [{ method: 'CASH', amount: 500 }],
          },
        ],
      },
      cashierActor
    );

    expect(res.processed).toBe(1);
    expect(res.results[0]?.syncStatus).toBe('DUPLICATE_SKIPPED');
  });

  it('flags offline sync stock shortage as CONFLICT_FLAGGED without dropping the customer sale', async () => {
    vi.spyOn(prisma.posOfflineSyncLog, 'findUnique').mockResolvedValueOnce(null);
    vi.spyOn(prisma.order, 'findUnique').mockResolvedValueOnce(null);
    vi.spyOn(prisma.branch, 'findUnique').mockResolvedValueOnce({
      id: 'branch-nnd',
      code: 'NND01',
      stateCode: '27',
    } as never);
    vi.spyOn(prisma.productVariant, 'findMany').mockResolvedValueOnce([
      {
        id: '55555555-5555-4555-8555-555555555555',
        sku: 'TED-01',
        variantName: 'Red',
        mrp: new Prisma.Decimal(600),
        sellingPrice: new Prisma.Decimal(500),
        discountPrice: null,
        product: {
          name: 'Teddy Bear',
          isTaxInclusive: true,
          gstSlab: { hsnCode: '9503', ratePercent: new Prisma.Decimal(12) },
        },
      },
    ] as never);

    let currentBal = {
      id: 'bal-1',
      onHandQty: new Prisma.Decimal(0),
      reservedQty: new Prisma.Decimal(0),
      damagedQty: new Prisma.Decimal(0),
      availableQty: new Prisma.Decimal(0),
      avgLandedCost: new Prisma.Decimal(250),
      version: 1,
    };

    vi.spyOn(prisma, '$transaction').mockImplementation(async (fn: unknown) => {
      const tx = {
        customerProfile: {
          findFirst: vi.fn().mockResolvedValue(null),
          create: vi.fn().mockResolvedValue({ id: 'cust-1' }),
        },
        order: {
          create: vi.fn().mockResolvedValue({ id: 'ord-1', orderNumber: 'POS-NND01-1' }),
          update: vi.fn().mockImplementation(async ({ data }: { data: Record<string, unknown> }) => ({
            id: 'ord-1',
            orderNumber: 'POS-NND01-1',
            ...data,
            items: [],
          })),
        },
        inventoryBalance: {
          findUnique: vi.fn().mockImplementation(async () => currentBal),
          findUniqueOrThrow: vi.fn().mockImplementation(async () => currentBal),
          update: vi.fn().mockImplementation(async ({ data }: { data: Record<string, unknown> }) => {
            currentBal = { ...currentBal, ...(data as typeof currentBal) };
            return currentBal;
          }),
        },
        stockTransaction: { create: vi.fn().mockResolvedValue({ id: 'st-1' }) },
        orderItem: { create: vi.fn().mockResolvedValue({}) },
        payment: { create: vi.fn().mockResolvedValue({}) },
        invoice: { create: vi.fn().mockResolvedValue({ id: 'inv-1' }) },
        financialTransaction: { createMany: vi.fn().mockResolvedValue({ count: 3 }) },
      };
      return (fn as (t: typeof tx) => Promise<unknown>)(tx);
    });

    vi.spyOn(prisma.auditLog, 'create').mockResolvedValue({} as never);
    const syncLogSpy = vi.spyOn(prisma.posOfflineSyncLog, 'create').mockResolvedValue({} as never);

    const res = await PosService.syncOfflineBatch(
      {
        registerId: '22222222-2222-4222-8222-222222222222',
        branchId: 'branch-nnd',
        transactions: [
          {
            clientTxId: '66666666-6666-4666-8666-666666666666',
            branchId: 'branch-nnd',
            warehouseId: 'wh-1',
            customerPhone: '+919876543210',
            customerName: 'Walk-in Guest',
            customerAddress: 'Shop Counter, Nanded',
            orderDiscountAmount: 0,
            allowNegativeStock: false,
            items: [{ variantId: '55555555-5555-4555-8555-555555555555', quantity: 1, discountAmount: 0 }],
            payments: [
              { method: 'CASH', amount: 200 },
              { method: 'UPI', amount: 300 },
            ],
          },
        ],
      },
      cashierActor
    );

    expect(res.results[0]?.syncStatus).toBe('CONFLICT_FLAGGED');
    expect(syncLogSpy).toHaveBeenCalled();
  });

  it('calculates expected cash and variance accurately on blind cash session close', async () => {
    vi.spyOn(prisma.cashSession, 'findUnique').mockResolvedValueOnce({
      id: 'cs-1',
      branchId: 'branch-nnd',
      status: 'OPEN',
      openingFloat: new Prisma.Decimal(2000),
      cashMovements: [
        { type: 'SALE', amount: new Prisma.Decimal(1500) },
        { type: 'CASH_IN', amount: new Prisma.Decimal(500) },
        { type: 'DROP', amount: new Prisma.Decimal(1000) },
      ],
    } as never);

    const updateSpy = vi
      .spyOn(prisma.cashSession, 'update')
      .mockImplementation(((async ({ data }: { data: Record<string, unknown> }) =>
        data) as unknown) as never);
    vi.spyOn(prisma.auditLog, 'create').mockResolvedValue({} as never);

    const closed = await PosService.closeCashSession(
      'cs-1',
      { countedCash: 2950, notes: 'Short by ₹50' },
      cashierActor
    );

    // Expected = 2000 + 1500 + 500 - 1000 = 3000; Counted = 2950; Variance = -50
    expect(Number((closed as { expectedCash: Prisma.Decimal }).expectedCash)).toBe(3000);
    expect(Number((closed as { varianceAmount: Prisma.Decimal }).varianceAmount)).toBe(-50);
    expect(updateSpy).toHaveBeenCalled();
  });
});
