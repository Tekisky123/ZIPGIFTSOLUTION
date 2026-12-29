import crypto from 'node:crypto';
import { prisma, Prisma, type StockTransactionType } from '@gso/database';
import { AppError, ErrorCodes, PERMISSIONS } from '@gso/shared';
import type {
  CreateStockAdjustmentInput,
  CreateStockTransferInput,
  OpeningStockInput,
  QuickReceiveStockInput,
  ReceiveStockTransferInput,
} from '@gso/validations';
import { ResponseCache } from '../../config/cache.js';
import { AuditService } from '../audit/audit.service.js';
import type { AccessTokenPayload } from '../auth/auth.crypto.js';
import { InventoryLedgerService } from './inventory.ledger.js';

export const InventoryService = {
  async listBalances(params: {
    page: number;
    limit: number;
    branchId?: string | null;
    warehouseId?: string;
    search?: string;
    lowStockOnly?: boolean;
    includeCost?: boolean;
  }) {
    const where: Prisma.InventoryBalanceWhereInput = {
      ...(params.branchId ? { branchId: params.branchId } : {}),
      ...(params.warehouseId ? { warehouseId: params.warehouseId } : {}),
      variant: {
        deletedAt: null,
        product: { deletedAt: null },
        ...(params.search
          ? {
              OR: [
                { sku: { contains: params.search, mode: 'insensitive' } },
                { product: { name: { contains: params.search, mode: 'insensitive' } } },
                { barcodes: { some: { barcode: { contains: params.search } } } },
              ],
            }
          : {}),
      },
    };

    const [rows, total] = await Promise.all([
      prisma.inventoryBalance.findMany({
        where,
        include: {
          branch: { select: { id: true, code: true, name: true } },
          warehouse: { select: { id: true, code: true, name: true } },
          variant: {
            select: {
              id: true,
              sku: true,
              variantName: true,
              sellingPrice: true,
              lowStockThreshold: true,
              product: { select: { id: true, name: true } },
              barcodes: { where: { isPrimary: true }, take: 1 },
            },
          },
        },
        orderBy: { updatedAt: 'desc' },
        skip: (params.page - 1) * params.limit,
        take: params.limit,
      }),
      prisma.inventoryBalance.count({ where }),
    ]);

    const showCost = params.includeCost ?? true;
    const mapped = rows
      .map((row) => {
        const onHand = Number(row.onHandQty);
        const available = Number(row.availableQty);
        const avgCost = Number(row.avgLandedCost);
        const threshold = Number(row.variant.lowStockThreshold);
        const rest = { ...row };
        if (!showCost) {
          delete (rest as { avgLandedCost?: unknown }).avgLandedCost;
        }
        return {
          ...rest,
          ...(showCost ? { stockValue: Number((onHand * avgCost).toFixed(2)) } : {}),
          isLowStock: available <= threshold,
        };
      })
      .filter((r) => (params.lowStockOnly ? r.isLowStock : true));

    return {
      items: mapped,
      meta: {
        page: params.page,
        limit: params.limit,
        total,
        totalPages: Math.ceil(total / params.limit),
      },
    };
  },

  async listLedger(params: {
    page: number;
    limit: number;
    branchId?: string | null;
    warehouseId?: string;
    variantId?: string;
    transactionType?: StockTransactionType;
  }) {
    const where: Prisma.StockTransactionWhereInput = {
      ...(params.branchId ? { branchId: params.branchId } : {}),
      ...(params.warehouseId ? { warehouseId: params.warehouseId } : {}),
      ...(params.variantId ? { variantId: params.variantId } : {}),
      ...(params.transactionType ? { transactionType: params.transactionType } : {}),
    };

    const [items, total] = await Promise.all([
      prisma.stockTransaction.findMany({
        where,
        include: {
          branch: { select: { code: true, name: true } },
          warehouse: { select: { code: true, name: true } },
          variant: {
            select: {
              sku: true,
              variantName: true,
              product: { select: { name: true } },
            },
          },
          createdBy: { select: { fullName: true } },
        },
        orderBy: { createdAt: 'desc' },
        skip: (params.page - 1) * params.limit,
        take: params.limit,
      }),
      prisma.stockTransaction.count({ where }),
    ]);

    return {
      items,
      meta: { page: params.page, limit: params.limit, total, totalPages: Math.ceil(total / params.limit) },
    };
  },

  async getValuationSummary(branchId?: string | null, includeCost = true) {
    const balances = await prisma.inventoryBalance.findMany({
      where: {
        ...(branchId ? { branchId } : {}),
        variant: { deletedAt: null, product: { deletedAt: null } },
      },
      include: {
        branch: { select: { id: true, code: true, name: true } },
        variant: { select: { sellingPrice: true, lowStockThreshold: true } },
      },
    });

    let totalUnits = 0;
    let totalCostValue = 0;
    let totalRetailValue = 0;
    let lowStockCount = 0;

    for (const b of balances) {
      const onHand = Number(b.onHandQty);
      const available = Number(b.availableQty);
      totalUnits += onHand;
      totalCostValue += onHand * Number(b.avgLandedCost);
      totalRetailValue += onHand * Number(b.variant.sellingPrice);
      if (available <= Number(b.variant.lowStockThreshold)) {
        lowStockCount++;
      }
    }

    return {
      totalSkus: balances.length,
      totalUnits: Number(totalUnits.toFixed(4)),
      ...(includeCost ? { totalCostValue: Number(totalCostValue.toFixed(2)) } : {}),
      totalRetailValue: Number(totalRetailValue.toFixed(2)),
      lowStockCount,
    };
  },

  async receiveQuickStock(
    input: QuickReceiveStockInput,
    actor: AccessTokenPayload,
    includePurchaseCost: boolean,
    ip?: string | null
  ) {
    const refId = crypto.randomUUID();
    const refCode = input.idempotencyKey
      ? `RCV-${input.idempotencyKey.slice(0, 56)}`
      : `RCV-${Date.now().toString(36).toUpperCase()}`;

    const outcome = await prisma.$transaction(async (tx) => {
      if (input.idempotencyKey) {
        const priorTx = await tx.stockTransaction.findFirst({
          where: {
            referenceType: 'QUICK_RECEIVE',
            referenceCode: refCode,
            variantId: input.variantId,
          },
          orderBy: { createdAt: 'desc' },
        });
        if (priorTx) {
          const existingBalance = await tx.inventoryBalance.findUnique({
            where: {
              warehouseId_variantId: {
                warehouseId: priorTx.warehouseId,
                variantId: priorTx.variantId,
              },
            },
          });
          return {
            duplicateSkipped: true,
            balance: existingBalance,
            transaction: priorTx,
          };
        }
      }

      const variant = await tx.productVariant.findUnique({
        where: { id: input.variantId },
        select: { id: true, sku: true, purchasePrice: true, deletedAt: true },
      });
      if (!variant || variant.deletedAt) {
        throw new AppError('Product variant not found', 404, ErrorCodes.NOT_FOUND);
      }

      const branch = input.branchId
        ? await tx.branch.findUnique({ where: { id: input.branchId } })
        : await tx.branch.findFirst({ where: { isDefault: true, isActive: true, deletedAt: null } });

      if (!branch || !branch.isActive || branch.deletedAt) {
        throw new AppError('Active branch not found for receiving stock', 400, ErrorCodes.VALIDATION_ERROR);
      }

      const warehouse = input.warehouseId
        ? await tx.warehouse.findUnique({ where: { id: input.warehouseId } })
        : await tx.warehouse.findFirst({
            where: { branchId: branch.id, isDamagedBin: false, isActive: true },
            orderBy: { createdAt: 'asc' },
          });

      if (!warehouse || !warehouse.isActive) {
        throw new AppError(
          `Active sellable warehouse not found for branch ${branch.code}`,
          400,
          ErrorCodes.VALIDATION_ERROR
        );
      }

      const effectiveCost =
        input.unitCost !== undefined && includePurchaseCost
          ? input.unitCost
          : Number(variant.purchasePrice);

      const moved = await InventoryLedgerService.postMovement(tx, {
        branchId: branch.id,
        warehouseId: warehouse.id,
        variantId: variant.id,
        transactionType: 'PURCHASE_IN',
        onHandDelta: input.quantity,
        unitCost: effectiveCost,
        referenceType: 'QUICK_RECEIVE',
        referenceId: refId,
        referenceCode: refCode,
        notes: input.notes?.trim() || `Received +${input.quantity} units (${variant.sku})`,
        createdByUserId: actor.sub,
      });

      return {
        duplicateSkipped: false,
        balance: moved.balance,
        transaction: moved.transaction,
      };
    });

    if (!outcome.duplicateSkipped) {
      await AuditService.record({
        actorUserId: actor.sub,
        branchId: outcome.balance?.branchId ?? input.branchId,
        action: 'QUICK_STOCK_RECEIVED',
        entityType: 'StockTransaction',
        entityId: outcome.transaction.id,
        metadata: {
          variantId: input.variantId,
          quantity: input.quantity,
          referenceCode: refCode,
        },
        ipAddress: ip,
      });
    }

    const safeBalance = outcome.balance ? { ...outcome.balance } : null;
    if (safeBalance && !includePurchaseCost) {
      delete (safeBalance as { avgLandedCost?: unknown }).avgLandedCost;
    }

    if (!outcome.duplicateSkipped) {
      ResponseCache.invalidateCatalogAndInventory();
    }

    return {
      duplicateSkipped: outcome.duplicateSkipped,
      referenceCode: refCode,
      availableQty: safeBalance ? Number(safeBalance.availableQty) : 0,
      balance: safeBalance,
    };
  },

  async postOpeningStock(input: OpeningStockInput, actor: AccessTokenPayload, ip?: string | null) {
    const refId = crypto.randomUUID();
    const refCode = `OPEN-${Date.now().toString(36).toUpperCase()}`;

    const results = await prisma.$transaction(async (tx) => {
      const sortedItems = [...input.items].sort((a, b) => a.variantId.localeCompare(b.variantId));
      const txEntries = [];

      for (const item of sortedItems) {
        const res = await InventoryLedgerService.postMovement(tx, {
          branchId: input.branchId,
          warehouseId: input.warehouseId,
          variantId: item.variantId,
          transactionType: 'OPENING_STOCK',
          onHandDelta: item.quantity,
          unitCost: item.unitCost,
          referenceType: 'OPENING_STOCK',
          referenceId: refId,
          referenceCode: refCode,
          notes: input.notes ?? 'Opening stock initialization',
          createdByUserId: actor.sub,
        });
        txEntries.push(res.transaction);
      }
      return txEntries;
    });

    await AuditService.record({
      actorUserId: actor.sub,
      branchId: input.branchId,
      action: 'OPENING_STOCK_POSTED',
      entityType: 'StockTransaction',
      entityId: refId,
      metadata: { refCode, itemCount: results.length },
      ipAddress: ip,
    });

    ResponseCache.invalidateCatalogAndInventory();
    return { referenceCode: refCode, entries: results };
  },

  async createAndPostAdjustment(
    input: CreateStockAdjustmentInput,
    actor: AccessTokenPayload,
    ip?: string | null
  ) {
    const adjustmentNo = `ADJ-${Date.now().toString(36).toUpperCase()}`;
    const allowNegative = actor.permissions.includes(PERMISSIONS.INVENTORY_ALLOW_NEGATIVE);

    const adjustment = await prisma.$transaction(async (tx) => {
      const adj = await tx.stockAdjustment.create({
        data: {
          adjustmentNo,
          branchId: input.branchId,
          warehouseId: input.warehouseId,
          reason: input.reason,
          status: 'POSTED',
          notes: input.notes,
          createdByUserId: actor.sub,
          approvedByUserId: actor.sub,
          postedAt: new Date(),
        },
      });

      const sortedItems = [...input.items].sort((a, b) => a.variantId.localeCompare(b.variantId));

      for (const item of sortedItems) {
        const balance = await tx.inventoryBalance.findUnique({
          where: {
            warehouseId_variantId: {
              warehouseId: input.warehouseId,
              variantId: item.variantId,
            },
          },
        });
        const systemQty = balance ? Number(balance.onHandQty) : 0;
        const deltaQty = Number((item.countedQty - systemQty).toFixed(4));
        const unitCost = balance ? Number(balance.avgLandedCost) : 0;

        await tx.stockAdjustmentItem.create({
          data: {
            adjustmentId: adj.id,
            variantId: item.variantId,
            systemQty: new Prisma.Decimal(systemQty),
            countedQty: new Prisma.Decimal(item.countedQty),
            deltaQty: new Prisma.Decimal(deltaQty),
            unitCost: new Prisma.Decimal(unitCost),
          },
        });

        if (deltaQty !== 0) {
          const txType: StockTransactionType =
            input.reason === 'DAMAGE' && deltaQty < 0
              ? 'DAMAGE_WRITE_OFF'
              : deltaQty > 0
                ? 'ADJUSTMENT_IN'
                : 'ADJUSTMENT_OUT';

          await InventoryLedgerService.postMovement(tx, {
            branchId: input.branchId,
            warehouseId: input.warehouseId,
            variantId: item.variantId,
            transactionType: txType,
            onHandDelta: deltaQty,
            damagedDelta: input.reason === 'DAMAGE' && deltaQty < 0 ? Math.abs(deltaQty) : 0,
            unitCost,
            referenceType: 'STOCK_ADJUSTMENT',
            referenceId: adj.id,
            referenceCode: adjustmentNo,
            allowNegativeStock: allowNegative,
            notes: input.notes ?? `Adjustment (${input.reason})`,
            createdByUserId: actor.sub,
          });
        }
      }

      return tx.stockAdjustment.findUniqueOrThrow({
        where: { id: adj.id },
        include: { items: true },
      });
    });

    await AuditService.record({
      actorUserId: actor.sub,
      branchId: input.branchId,
      action: 'STOCK_ADJUSTMENT_POSTED',
      entityType: 'StockAdjustment',
      entityId: adjustment.id,
      afterState: adjustment,
      ipAddress: ip,
    });

    ResponseCache.invalidateCatalogAndInventory();
    return adjustment;
  },

  async createTransfer(input: CreateStockTransferInput, actor: AccessTokenPayload, ip?: string | null) {
    if (input.fromWarehouseId === input.toWarehouseId) {
      throw new AppError('Source and destination warehouses must differ', 400, ErrorCodes.VALIDATION_ERROR);
    }

    const transferNo = `TRF-${Date.now().toString(36).toUpperCase()}`;
    const transfer = await prisma.$transaction(async (tx) => {
      const trf = await tx.stockTransfer.create({
        data: {
          transferNo,
          fromBranchId: input.fromBranchId,
          fromWarehouseId: input.fromWarehouseId,
          toBranchId: input.toBranchId,
          toWarehouseId: input.toWarehouseId,
          status: 'REQUESTED',
          requestedByUserId: actor.sub,
          notes: input.notes,
        },
      });

      for (const item of input.items) {
        const bal = await tx.inventoryBalance.findUnique({
          where: {
            warehouseId_variantId: {
              warehouseId: input.fromWarehouseId,
              variantId: item.variantId,
            },
          },
        });
        await tx.stockTransferItem.create({
          data: {
            transferId: trf.id,
            variantId: item.variantId,
            requestedQty: new Prisma.Decimal(item.requestedQty),
            unitCost: bal ? bal.avgLandedCost : new Prisma.Decimal(0),
          },
        });
      }

      return tx.stockTransfer.findUniqueOrThrow({
        where: { id: trf.id },
        include: { items: true },
      });
    });

    await AuditService.record({
      actorUserId: actor.sub,
      branchId: input.fromBranchId,
      action: 'STOCK_TRANSFER_CREATED',
      entityType: 'StockTransfer',
      entityId: transfer.id,
      afterState: transfer,
      ipAddress: ip,
    });

    return transfer;
  },

  async dispatchTransfer(transferId: string, actor: AccessTokenPayload, ip?: string | null) {
    const transfer = await prisma.stockTransfer.findUnique({
      where: { id: transferId },
      include: { items: true },
    });
    if (!transfer) {
      throw new AppError('Stock transfer not found', 404, ErrorCodes.NOT_FOUND);
    }
    if (transfer.status !== 'DRAFT' && transfer.status !== 'REQUESTED') {
      throw new AppError(`Cannot dispatch transfer in ${transfer.status} state`, 409, ErrorCodes.INVALID_STATE_TRANSITION);
    }

    const updated = await prisma.$transaction(async (tx) => {
      const sorted = [...transfer.items].sort((a, b) => a.variantId.localeCompare(b.variantId));
      for (const item of sorted) {
        const qty = Number(item.requestedQty);
        const movement = await InventoryLedgerService.postMovement(tx, {
          branchId: transfer.fromBranchId,
          warehouseId: transfer.fromWarehouseId,
          variantId: item.variantId,
          transactionType: 'TRANSFER_OUT',
          onHandDelta: -qty,
          referenceType: 'STOCK_TRANSFER',
          referenceId: transfer.id,
          referenceCode: transfer.transferNo,
          notes: `Transfer dispatched to branch ${transfer.toBranchId}`,
          createdByUserId: actor.sub,
        });

        await tx.stockTransferItem.update({
          where: { id: item.id },
          data: {
            dispatchedQty: item.requestedQty,
            unitCost: new Prisma.Decimal(movement.unitCostUsed),
          },
        });
      }

      return tx.stockTransfer.update({
        where: { id: transfer.id },
        data: {
          status: 'DISPATCHED',
          dispatchedByUserId: actor.sub,
          dispatchedAt: new Date(),
        },
        include: { items: true },
      });
    });

    await AuditService.record({
      actorUserId: actor.sub,
      branchId: transfer.fromBranchId,
      action: 'STOCK_TRANSFER_DISPATCHED',
      entityType: 'StockTransfer',
      entityId: transfer.id,
      ipAddress: ip,
    });

    ResponseCache.invalidateCatalogAndInventory();
    return updated;
  },

  async receiveTransfer(
    transferId: string,
    input: ReceiveStockTransferInput,
    actor: AccessTokenPayload,
    ip?: string | null
  ) {
    const transfer = await prisma.stockTransfer.findUnique({
      where: { id: transferId },
      include: { items: true },
    });
    if (!transfer) {
      throw new AppError('Stock transfer not found', 404, ErrorCodes.NOT_FOUND);
    }
    if (transfer.status !== 'DISPATCHED') {
      throw new AppError(`Cannot receive transfer in ${transfer.status} state`, 409, ErrorCodes.INVALID_STATE_TRANSITION);
    }

    const itemMap = new Map(transfer.items.map((i) => [i.variantId, i]));

    const updated = await prisma.$transaction(async (tx) => {
      const sorted = [...input.items].sort((a, b) => a.variantId.localeCompare(b.variantId));
      let hasVariance = false;

      for (const rec of sorted) {
        const line = itemMap.get(rec.variantId);
        if (!line) {
          throw new AppError(`Variant ${rec.variantId} is not part of transfer`, 400, ErrorCodes.VALIDATION_ERROR);
        }
        if (rec.receivedQty + rec.damagedQty !== Number(line.dispatchedQty)) {
          hasVariance = true;
        }

        if (rec.receivedQty > 0) {
          await InventoryLedgerService.postMovement(tx, {
            branchId: transfer.toBranchId,
            warehouseId: transfer.toWarehouseId,
            variantId: rec.variantId,
            transactionType: 'TRANSFER_IN',
            onHandDelta: rec.receivedQty,
            damagedDelta: rec.damagedQty,
            unitCost: Number(line.unitCost),
            referenceType: 'STOCK_TRANSFER',
            referenceId: transfer.id,
            referenceCode: transfer.transferNo,
            notes: `Transfer received from branch ${transfer.fromBranchId}`,
            createdByUserId: actor.sub,
          });
        }

        await tx.stockTransferItem.update({
          where: { id: line.id },
          data: {
            receivedQty: new Prisma.Decimal(rec.receivedQty),
            damagedQty: new Prisma.Decimal(rec.damagedQty),
          },
        });
      }

      return tx.stockTransfer.update({
        where: { id: transfer.id },
        data: {
          status: hasVariance ? 'PARTIAL_RECEIVED' : 'RECEIVED',
          receivedByUserId: actor.sub,
          receivedAt: new Date(),
        },
        include: { items: true },
      });
    });

    await AuditService.record({
      actorUserId: actor.sub,
      branchId: transfer.toBranchId,
      action: 'STOCK_TRANSFER_RECEIVED',
      entityType: 'StockTransfer',
      entityId: transfer.id,
      afterState: updated,
      ipAddress: ip,
    });

    ResponseCache.invalidateCatalogAndInventory();
    return updated;
  },
};
