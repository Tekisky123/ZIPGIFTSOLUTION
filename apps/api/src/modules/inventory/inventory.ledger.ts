import { Prisma, type StockTransactionType } from '@gso/database';
import { AppError, ErrorCodes } from '@gso/shared';

export interface PostStockMovementInput {
  branchId: string;
  warehouseId: string;
  variantId: string;
  transactionType: StockTransactionType;
  /** Signed change to physical onHandQty (+ inbound, - outbound, 0 for pure reserve/release) */
  onHandDelta: number;
  /** Signed change to reservedQty (+ reserve, - release/consume) */
  reservedDelta?: number;
  /** Signed change to damagedQty */
  damagedDelta?: number;
  /** Unit cost for inbound valuation or outbound snapshot */
  unitCost?: number;
  referenceType: string;
  referenceId: string;
  referenceCode: string;
  allowNegativeStock?: boolean;
  notes?: string;
  createdByUserId?: string | null;
}

export const InventoryLedgerService = {
  /**
   * Acquires a row-level lock on inventory_balances inside an active Prisma transaction,
   * updates balances + moving weighted average cost, and appends an immutable stock_transactions row.
   */
  async postMovement(tx: Prisma.TransactionClient, input: PostStockMovementInput) {
    // Ensure row exists before row locking
    let balance = await tx.inventoryBalance.findUnique({
      where: {
        warehouseId_variantId: {
          warehouseId: input.warehouseId,
          variantId: input.variantId,
        },
      },
    });

    if (!balance) {
      balance = await tx.inventoryBalance.create({
        data: {
          branchId: input.branchId,
          warehouseId: input.warehouseId,
          variantId: input.variantId,
          onHandQty: new Prisma.Decimal(0),
          reservedQty: new Prisma.Decimal(0),
          damagedQty: new Prisma.Decimal(0),
          availableQty: new Prisma.Decimal(0),
          avgLandedCost: new Prisma.Decimal(input.unitCost ?? 0),
        },
      });
    }

    // Lock the row in PostgreSQL when running on a real DB connection
    if (typeof tx.$executeRaw === 'function') {
      await tx.$executeRaw`SELECT id FROM inventory_balances WHERE id = ${balance.id}::uuid FOR UPDATE`;
      const locked = await tx.inventoryBalance.findUniqueOrThrow({
        where: { id: balance.id },
      });
      balance = locked;
    }

    const prevOnHand = Number(balance.onHandQty);
    const prevReserved = Number(balance.reservedQty);
    const prevDamaged = Number(balance.damagedQty);
    const prevAvgCost = Number(balance.avgLandedCost);

    const reservedDelta = input.reservedDelta ?? 0;
    const damagedDelta = input.damagedDelta ?? 0;

    const newOnHand = Number((prevOnHand + input.onHandDelta).toFixed(4));
    const newReserved = Number((prevReserved + reservedDelta).toFixed(4));
    const newDamaged = Number((prevDamaged + damagedDelta).toFixed(4));
    const newAvailable = Number((newOnHand - newReserved).toFixed(4));

    if (newReserved < 0) {
      throw new AppError(
        `Invalid stock reservation release for variant ${input.variantId}`,
        409,
        ErrorCodes.CONFLICT
      );
    }

    const isConsumingAvailable =
      input.onHandDelta < 0 || reservedDelta > 0;
    let negativeStockOverride = false;

    if (isConsumingAvailable && (newAvailable < 0 || newOnHand < 0)) {
      if (!input.allowNegativeStock) {
        throw new AppError(
          `Insufficient available stock for variant ${input.variantId} (available: ${prevOnHand - prevReserved})`,
          409,
          ErrorCodes.INSUFFICIENT_STOCK
        );
      }
      negativeStockOverride = true;
    }

    // Moving Weighted Average Cost (WAC) on inbound costed receipts
    let nextAvgCost = prevAvgCost;
    const inboundCostTypes: StockTransactionType[] = [
      'OPENING_STOCK',
      'PURCHASE_IN',
      'TRANSFER_IN',
    ];
    if (
      inboundCostTypes.includes(input.transactionType) &&
      input.onHandDelta > 0 &&
      input.unitCost !== undefined
    ) {
      const incomingQty = input.onHandDelta;
      const incomingCost = input.unitCost;
      if (prevOnHand <= 0) {
        nextAvgCost = incomingCost;
      } else {
        nextAvgCost =
          (prevOnHand * prevAvgCost + incomingQty * incomingCost) /
          (prevOnHand + incomingQty);
      }
      nextAvgCost = Number(nextAvgCost.toFixed(4));
    }

    const effectiveUnitCost =
      input.unitCost !== undefined ? input.unitCost : prevAvgCost;

    const updatedBalance = await tx.inventoryBalance.update({
      where: { id: balance.id },
      data: {
        onHandQty: new Prisma.Decimal(newOnHand),
        reservedQty: new Prisma.Decimal(newReserved),
        damagedQty: new Prisma.Decimal(newDamaged),
        availableQty: new Prisma.Decimal(newAvailable),
        avgLandedCost: new Prisma.Decimal(nextAvgCost),
        version: { increment: 1 },
      },
    });

    const ledgerEntry = await tx.stockTransaction.create({
      data: {
        branchId: input.branchId,
        warehouseId: input.warehouseId,
        variantId: input.variantId,
        transactionType: input.transactionType,
        quantityDelta: new Prisma.Decimal(
          input.onHandDelta !== 0 ? input.onHandDelta : reservedDelta
        ),
        previousOnHand: new Prisma.Decimal(prevOnHand),
        newOnHand: new Prisma.Decimal(newOnHand),
        previousReserved: new Prisma.Decimal(prevReserved),
        newReserved: new Prisma.Decimal(newReserved),
        unitCost: new Prisma.Decimal(effectiveUnitCost),
        referenceType: input.referenceType,
        referenceId: input.referenceId,
        referenceCode: input.referenceCode,
        negativeStockOverride,
        notes: input.notes,
        createdByUserId: input.createdByUserId ?? null,
      },
    });

    return {
      balance: updatedBalance,
      transaction: ledgerEntry,
      unitCostUsed: effectiveUnitCost,
    };
  },
};
