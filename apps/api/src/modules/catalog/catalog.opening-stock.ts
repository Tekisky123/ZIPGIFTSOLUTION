import { Prisma } from '@gso/database';
import { AppError, ErrorCodes } from '@gso/shared';
import { InventoryLedgerService } from '../inventory/inventory.ledger.js';

/**
 * Resolves the target branch and its primary sellable warehouse, then posts an
 * immutable OPENING_STOCK ledger entry and inventory balance inside the active transaction.
 */
export async function postOpeningStockMovement(
  tx: Prisma.TransactionClient,
  params: {
    branchId?: string;
    variantId: string;
    sku: string;
    quantity: number;
    unitCost: number;
    actorUserId: string;
    notes?: string;
  },
) {
  if (params.quantity <= 0) return;

  const branch = params.branchId
    ? await tx.branch.findUnique({ where: { id: params.branchId } })
    : await tx.branch.findFirst({ where: { isDefault: true, isActive: true, deletedAt: null } });

  if (!branch || !branch.isActive || branch.deletedAt) {
    throw new AppError(
      'No active default branch configured for opening stock',
      400,
      ErrorCodes.VALIDATION_ERROR,
    );
  }

  const warehouse = await tx.warehouse.findFirst({
    where: { branchId: branch.id, isDamagedBin: false, isActive: true },
    orderBy: { createdAt: 'asc' },
  });

  if (!warehouse) {
    throw new AppError(
      `No active sellable warehouse found for branch ${branch.code}`,
      400,
      ErrorCodes.VALIDATION_ERROR,
    );
  }

  await InventoryLedgerService.postMovement(tx, {
    branchId: branch.id,
    warehouseId: warehouse.id,
    variantId: params.variantId,
    transactionType: 'OPENING_STOCK',
    onHandDelta: params.quantity,
    unitCost: params.unitCost,
    referenceType: 'OPENING_STOCK',
    referenceId: params.variantId,
    referenceCode: `OPEN-${params.sku}`,
    notes: params.notes ?? 'Opening stock from catalog creation/import',
    createdByUserId: params.actorUserId,
  });
}
