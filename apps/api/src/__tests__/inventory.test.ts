import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Prisma } from '@gso/database';
import { AppError } from '@gso/shared';
import { InventoryLedgerService } from '../modules/inventory/inventory.ledger.js';

function createMockTx(initial: { onHand: number; reserved: number; avgCost: number }) {
  let state = {
    id: 'bal-1',
    branchId: 'branch-1',
    warehouseId: 'wh-1',
    variantId: 'var-1',
    onHandQty: new Prisma.Decimal(initial.onHand),
    reservedQty: new Prisma.Decimal(initial.reserved),
    damagedQty: new Prisma.Decimal(0),
    availableQty: new Prisma.Decimal(initial.onHand - initial.reserved),
    avgLandedCost: new Prisma.Decimal(initial.avgCost),
    version: 1,
  };

  const transactions: Array<Record<string, unknown>> = [];

  const tx = {
    inventoryBalance: {
      findUnique: vi.fn().mockImplementation(async () => state),
      findUniqueOrThrow: vi.fn().mockImplementation(async () => state),
      create: vi.fn(),
      update: vi.fn().mockImplementation(async ({ data }: { data: Record<string, unknown> }) => {
        state = {
          ...state,
          onHandQty: data.onHandQty as Prisma.Decimal,
          reservedQty: data.reservedQty as Prisma.Decimal,
          damagedQty: data.damagedQty as Prisma.Decimal,
          availableQty: data.availableQty as Prisma.Decimal,
          avgLandedCost: data.avgLandedCost as Prisma.Decimal,
          version: state.version + 1,
        };
        return state;
      }),
    },
    stockTransaction: {
      create: vi.fn().mockImplementation(async ({ data }: { data: Record<string, unknown> }) => {
        transactions.push(data);
        return { id: `st-${transactions.length}`, ...data };
      }),
    },
  } as unknown as Prisma.TransactionClient;

  return { tx, getState: () => state, transactions };
}

describe('Phase 4: Inventory Ledger & Negative Stock Guard', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('prevents negative available stock when reserved stock leaves insufficient available units', async () => {
    const { tx } = createMockTx({ onHand: 10, reserved: 7, avgCost: 200 });

    await expect(
      InventoryLedgerService.postMovement(tx, {
        branchId: 'branch-1',
        warehouseId: 'wh-1',
        variantId: 'var-1',
        transactionType: 'SALE_POS_OUT',
        onHandDelta: -4, // Only 3 available (10 - 7)
        referenceType: 'ORDER',
        referenceId: 'ord-1',
        referenceCode: 'POS-001',
        allowNegativeStock: false,
        createdByUserId: 'user-1',
      })
    ).rejects.toThrow(AppError);
  });

  it('allows explicit negative stock override with audit flag recorded in stock_transactions', async () => {
    const { tx, getState, transactions } = createMockTx({ onHand: 2, reserved: 0, avgCost: 150 });

    await InventoryLedgerService.postMovement(tx, {
      branchId: 'branch-1',
      warehouseId: 'wh-1',
      variantId: 'var-1',
      transactionType: 'SALE_POS_OUT',
      onHandDelta: -3,
      referenceType: 'ORDER',
      referenceId: 'ord-2',
      referenceCode: 'POS-OFF-001',
      allowNegativeStock: true,
      createdByUserId: 'user-1',
    });

    expect(Number(getState().onHandQty)).toBe(-1);
    expect(transactions[0]?.negativeStockOverride).toBe(true);
    expect(Number(transactions[0]?.previousOnHand)).toBe(2);
    expect(Number(transactions[0]?.newOnHand)).toBe(-1);
  });

  it('updates Moving Weighted Average Cost (WAC) accurately on inbound purchase receipts', async () => {
    const { tx, getState } = createMockTx({ onHand: 10, reserved: 0, avgCost: 100 });

    await InventoryLedgerService.postMovement(tx, {
      branchId: 'branch-1',
      warehouseId: 'wh-1',
      variantId: 'var-1',
      transactionType: 'PURCHASE_IN',
      onHandDelta: 10,
      unitCost: 140,
      referenceType: 'PURCHASE_RECEIPT',
      referenceId: 'grn-1',
      referenceCode: 'GRN-001',
      createdByUserId: 'user-1',
    });

    // (10 * 100 + 10 * 140) / 20 = 120
    expect(Number(getState().onHandQty)).toBe(20);
    expect(Number(getState().avgLandedCost)).toBe(120);
  });

  it('reserves and releases stock without altering physical onHandQty', async () => {
    const { tx, getState } = createMockTx({ onHand: 8, reserved: 0, avgCost: 250 });

    await InventoryLedgerService.postMovement(tx, {
      branchId: 'branch-1',
      warehouseId: 'wh-1',
      variantId: 'var-1',
      transactionType: 'SALE_RESERVE',
      onHandDelta: 0,
      reservedDelta: 3,
      referenceType: 'ORDER',
      referenceId: 'ord-3',
      referenceCode: 'ORD-003',
      createdByUserId: 'user-1',
    });

    expect(Number(getState().onHandQty)).toBe(8);
    expect(Number(getState().reservedQty)).toBe(3);
    expect(Number(getState().availableQty)).toBe(5);

    await InventoryLedgerService.postMovement(tx, {
      branchId: 'branch-1',
      warehouseId: 'wh-1',
      variantId: 'var-1',
      transactionType: 'SALE_RESERVE_RELEASE',
      onHandDelta: 0,
      reservedDelta: -3,
      referenceType: 'ORDER',
      referenceId: 'ord-3',
      referenceCode: 'ORD-003',
      createdByUserId: 'user-1',
    });

    expect(Number(getState().reservedQty)).toBe(0);
    expect(Number(getState().availableQty)).toBe(8);
  });
});
