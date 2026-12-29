import { prisma, Prisma, type PaymentGateway, type PaymentMethod } from '@gso/database';
import {
  AppError,
  calculateGstLine,
  ErrorCodes,
  PERMISSIONS,
} from '@gso/shared';
import type {
  CashMovementInput,
  CloseCashSessionInput,
  OpenCashSessionInput,
  PosBatchSyncInput,
  PosCheckoutInput,
  PosReturnInput,
} from '@gso/validations';
import { ResponseCache } from '../../config/cache.js';
import { AuditService } from '../audit/audit.service.js';
import type { AccessTokenPayload } from '../auth/auth.crypto.js';
import { InventoryLedgerService } from '../inventory/inventory.ledger.js';

function getFinancialYear(date = new Date()): string {
  const year = date.getFullYear();
  const month = date.getMonth() + 1;
  const startYear = month >= 4 ? year : year - 1;
  return `${startYear}-${String(startYear + 1).slice(-2)}`;
}

export const PosService = {
  async getCatalogSnapshot(branchId: string) {
    const cached = await ResponseCache.getOrSet(`pos:catalog:${branchId}`, 15_000, async () => {
      const branch = await prisma.branch.findUnique({
        where: { id: branchId },
        include: {
          warehouses: { where: { isPrimaryForBranch: true, isActive: true }, take: 1 },
          cashRegisters: { where: { isActive: true } },
        },
      });
      if (!branch) {
        throw new AppError('Branch not found', 404, ErrorCodes.NOT_FOUND);
      }

      const [variants, activeCoupons] = await Promise.all([
        prisma.productVariant.findMany({
          where: { deletedAt: null, isActive: true, product: { deletedAt: null, status: 'ACTIVE' } },
          include: {
            images: {
              orderBy: [{ isPrimary: 'desc' }, { sortOrder: 'asc' }],
              take: 1,
              select: { url: true },
            },
            product: {
              select: {
                id: true,
                name: true,
                isTaxInclusive: true,
                category: { select: { name: true } },
                gstSlab: { select: { hsnCode: true, ratePercent: true } },
                images: {
                  orderBy: [{ isPrimary: 'desc' }, { sortOrder: 'asc' }],
                  take: 1,
                  select: { url: true },
                },
              },
            },
            barcodes: true,
            inventoryBalances: {
              where: { branchId },
              select: { warehouseId: true, availableQty: true, onHandQty: true },
            },
          },
        }),
        prisma.coupon.findMany({
          where: { isActive: true },
          orderBy: [{ minOrderAmount: 'asc' }, { createdAt: 'desc' }],
          select: {
            id: true,
            code: true,
            title: true,
            discountType: true,
            discountValue: true,
            minOrderAmount: true,
            maxDiscountAmount: true,
            validUntil: true,
          },
        }),
      ]);

      const now = new Date();
      const validOffers = activeCoupons
        .filter((c) => !c.validUntil || c.validUntil >= now)
        .map((c) => ({
          id: c.id,
          code: c.code,
          title: c.title,
          discountType: c.discountType as 'PERCENT' | 'FLAT' | 'FREE_GIFT_WRAP',
          discountValue: Number(c.discountValue),
          minOrderAmount: Number(c.minOrderAmount),
          maxDiscountAmount: c.maxDiscountAmount !== null ? Number(c.maxDiscountAmount) : null,
        }));

      return {
        branch: {
          id: branch.id,
          code: branch.code,
          name: branch.name,
          stateCode: branch.stateCode,
          defaultWarehouseId: branch.warehouses[0]?.id ?? null,
          registers: branch.cashRegisters,
        },
        offers: validOffers,
        items: variants.map((v) => {
          const regularPrice = Number(v.sellingPrice);
          const discountPrice = v.discountPrice !== null ? Number(v.discountPrice) : null;
          return {
            variantId: v.id,
            productId: v.product.id,
            productName: v.product.name,
            variantName: v.variantName,
            categoryName: v.product.category.name,
            sku: v.sku,
            barcodes: v.barcodes.map((b) => b.barcode),
            imageUrl: v.images[0]?.url ?? v.product.images[0]?.url ?? null,
            mrp: Number(v.mrp),
            regularPrice,
            discountPrice,
            sellingPrice: discountPrice ?? regularPrice,
            gstRatePercent: Number(v.product.gstSlab.ratePercent),
            hsnCode: v.product.gstSlab.hsnCode,
            isTaxInclusive: v.product.isTaxInclusive,
            availableQty: v.inventoryBalances.reduce((s, b) => s + Number(b.availableQty), 0),
          };
        }),
      };
    });

    return {
      ...cached,
      syncedAt: new Date().toISOString(),
    };
  },

  async openCashSession(input: OpenCashSessionInput, actor: AccessTokenPayload, ip?: string | null) {
    const existingOpen = await prisma.cashSession.findFirst({
      where: { registerId: input.registerId, status: 'OPEN' },
    });
    if (existingOpen) {
      throw new AppError(
        'This cash register already has an open session',
        409,
        ErrorCodes.CONFLICT
      );
    }

    const session = await prisma.cashSession.create({
      data: {
        registerId: input.registerId,
        branchId: input.branchId,
        openedByUserId: actor.sub,
        status: 'OPEN',
        openingFloat: new Prisma.Decimal(input.openingFloat),
        expectedCash: new Prisma.Decimal(input.openingFloat),
      },
    });

    await AuditService.record({
      actorUserId: actor.sub,
      branchId: input.branchId,
      action: 'CASH_SESSION_OPENED',
      entityType: 'CashSession',
      entityId: session.id,
      afterState: session,
      ipAddress: ip,
    });

    return session;
  },

  async getActiveSession(branchId: string) {
    return prisma.cashSession.findFirst({
      where: { branchId, status: 'OPEN' },
      include: {
        register: true,
        openedBy: { select: { id: true, fullName: true } },
        cashMovements: { orderBy: { createdAt: 'desc' } },
      },
    });
  },

  async recordCashMovement(
    sessionId: string,
    input: CashMovementInput,
    actor: AccessTokenPayload
  ) {
    const session = await prisma.cashSession.findUnique({ where: { id: sessionId } });
    if (!session || session.status !== 'OPEN') {
      throw new AppError('Open cash session not found', 404, ErrorCodes.NOT_FOUND);
    }

    const delta = input.type === 'CASH_IN' ? input.amount : -input.amount;

    return prisma.$transaction(async (tx) => {
      const movement = await tx.cashMovement.create({
        data: {
          cashSessionId: sessionId,
          type: input.type,
          amount: new Prisma.Decimal(input.amount),
          reason: input.reason,
          createdByUserId: actor.sub,
        },
      });

      const updatedSession = await tx.cashSession.update({
        where: { id: sessionId },
        data: { expectedCash: { increment: new Prisma.Decimal(delta) } },
      });

      return { movement, expectedCash: updatedSession.expectedCash };
    });
  },

  async closeCashSession(
    sessionId: string,
    input: CloseCashSessionInput,
    actor: AccessTokenPayload,
    ip?: string | null
  ) {
    const session = await prisma.cashSession.findUnique({
      where: { id: sessionId },
      include: { cashMovements: true },
    });
    if (!session || session.status !== 'OPEN') {
      throw new AppError('Open cash session not found', 404, ErrorCodes.NOT_FOUND);
    }

    let expected = Number(session.openingFloat);
    for (const m of session.cashMovements) {
      const amt = Number(m.amount);
      if (m.type === 'CASH_IN' || m.type === 'SALE') {
        expected += amt;
      } else {
        expected -= amt;
      }
    }
    expected = Number(expected.toFixed(2));
    const variance = Number((input.countedCash - expected).toFixed(2));

    const closed = await prisma.cashSession.update({
      where: { id: sessionId },
      data: {
        status: 'CLOSED',
        closedByUserId: actor.sub,
        expectedCash: new Prisma.Decimal(expected),
        countedCash: new Prisma.Decimal(input.countedCash),
        varianceAmount: new Prisma.Decimal(variance),
        notes: input.notes,
        closedAt: new Date(),
      },
    });

    await AuditService.record({
      actorUserId: actor.sub,
      branchId: session.branchId,
      action: 'CASH_SESSION_CLOSED',
      entityType: 'CashSession',
      entityId: sessionId,
      afterState: { expectedCash: expected, countedCash: input.countedCash, variance },
      ipAddress: ip,
    });

    return closed;
  },

  async checkout(
    input: PosCheckoutInput,
    actor: AccessTokenPayload,
    options: { isOfflineSync?: boolean; ipAddress?: string | null } = {}
  ) {
    // 1. Idempotency check
    const existingOrder = await prisma.order.findUnique({
      where: { idempotencyKey: input.clientTxId },
      include: { items: true, payments: true, invoice: true },
    });
    if (existingOrder) {
      return {
        duplicateSkipped: true,
        hasStockConflict: existingOrder.hasStockConflict,
        conflictDetails: [] as Array<{ variantId: string; sku: string; requestedQty: number }>,
        order: existingOrder,
      };
    }

    const branch = await prisma.branch.findUnique({ where: { id: input.branchId } });
    if (!branch) {
      throw new AppError('Branch not found', 404, ErrorCodes.NOT_FOUND);
    }

    const variantIds = Array.from(new Set(input.items.map((i) => i.variantId)));
    const variants = await prisma.productVariant.findMany({
      where: { id: { in: variantIds }, deletedAt: null },
      include: {
        product: { include: { gstSlab: true } },
      },
    });
    const variantMap = new Map(variants.map((v) => [v.id, v]));

    // 2. Calculate GST & Totals server-side
    let subtotal = 0;
    let discountTotal = input.orderDiscountAmount;
    let cgstTotal = 0;
    let sgstTotal = 0;
    let igstTotal = 0;
    let rawGrandTotal = 0;

    const preparedLines = input.items.map((item) => {
      const variant = variantMap.get(item.variantId);
      if (!variant) {
        throw new AppError(`Variant ${item.variantId} not found`, 404, ErrorCodes.NOT_FOUND);
      }

      const unitPrice = Number(variant.discountPrice ?? variant.sellingPrice);
      const gst = calculateGstLine({
        unitPrice,
        quantity: item.quantity,
        discountAmount: item.discountAmount,
        gstRatePercent: Number(variant.product.gstSlab.ratePercent),
        isTaxInclusive: variant.product.isTaxInclusive,
        originStateCode: branch.stateCode,
        destinationStateCode: branch.stateCode,
      });

      subtotal += gst.grossAmount;
      discountTotal += gst.discountAmount;
      cgstTotal += gst.cgstAmount;
      sgstTotal += gst.sgstAmount;
      igstTotal += gst.igstAmount;
      rawGrandTotal += gst.lineTotal;

      return {
        item,
        variant,
        unitPrice,
        gst,
      };
    });

    const netBeforeRound = Math.max(0, rawGrandTotal - input.orderDiscountAmount);
    const grandTotal = Math.round(netBeforeRound);
    const roundOff = Number((grandTotal - netBeforeRound).toFixed(2));

    const paidTotal = input.payments.reduce((sum, p) => sum + p.amount, 0);
    if (Math.abs(paidTotal - grandTotal) > 0.01) {
      throw new AppError(
        `Payment total (${paidTotal}) must equal bill grand total (${grandTotal})`,
        400,
        ErrorCodes.VALIDATION_ERROR
      );
    }

    const canOverrideNegative =
      options.isOfflineSync === true ||
      (input.allowNegativeStock &&
        actor.permissions.includes(PERMISSIONS.INVENTORY_ALLOW_NEGATIVE));

    const orderNumber = `POS-${branch.code}-${Date.now().toString(36).toUpperCase()}`;
    const invoiceNumber = `INV-${branch.code}-${Date.now().toString(36).toUpperCase()}`;

    // 3. Atomic transaction: Customer lookup/create + Order + Ledger + Payments + Invoice + Financials
    const result = await prisma.$transaction(async (tx) => {
      let customerId: string | null = null;
      if (input.customerPhone) {
        const existingCustomer = await tx.customerProfile.findFirst({
          where: { phone: input.customerPhone },
        });
        if (existingCustomer) {
          customerId = existingCustomer.id;
        } else {
          const createdCust = await tx.customerProfile.create({
            data: {
              fullName: input.customerName.trim(),
              phone: input.customerPhone.trim(),
            },
          });
          customerId = createdCust.id;
        }
      }

      const order = await tx.order.create({
        data: {
          orderNumber,
          channel: 'POS',
          branchId: input.branchId,
          warehouseId: input.warehouseId,
          cashSessionId: input.cashSessionId ?? null,
          customerId,
          guestPhone: input.customerPhone.trim(),
          shippingAddress: {
            label: 'POS Counter',
            recipientName: input.customerName.trim(),
            phone: input.customerPhone.trim(),
            line1: input.customerAddress.trim(),
          },
          status: 'DELIVERED',
          paymentStatus: 'PAID',
          paymentMode: 'POS_COUNTER',
          subtotal: new Prisma.Decimal(subtotal.toFixed(2)),
          discountTotal: new Prisma.Decimal(discountTotal.toFixed(2)),
          couponCode: input.couponCode?.trim().toUpperCase() || null,
          cgstTotal: new Prisma.Decimal(cgstTotal.toFixed(2)),
          sgstTotal: new Prisma.Decimal(sgstTotal.toFixed(2)),
          igstTotal: new Prisma.Decimal(igstTotal.toFixed(2)),
          roundOff: new Prisma.Decimal(roundOff),
          grandTotal: new Prisma.Decimal(grandTotal.toFixed(2)),
          idempotencyKey: input.clientTxId,
          posOfflineCreatedAt: input.posOfflineCreatedAt ?? null,
          notes: input.notes,
          createdByUserId: actor.sub,
        },
      });

      let cogsTotal = 0;
      let hasStockConflict = false;
      const conflictDetails: Array<{ variantId: string; sku: string; requestedQty: number }> = [];

      const sortedLines = [...preparedLines].sort((a, b) =>
        a.variant.id.localeCompare(b.variant.id)
      );

      for (const line of sortedLines) {
        let movement;
        try {
          movement = await InventoryLedgerService.postMovement(tx, {
            branchId: input.branchId,
            warehouseId: input.warehouseId,
            variantId: line.variant.id,
            transactionType: 'SALE_POS_OUT',
            onHandDelta: -line.item.quantity,
            referenceType: 'ORDER',
            referenceId: order.id,
            referenceCode: orderNumber,
            allowNegativeStock: false,
            notes: `POS Bill ${orderNumber}`,
            createdByUserId: actor.sub,
          });
        } catch (err) {
          if (
            err instanceof AppError &&
            err.code === ErrorCodes.INSUFFICIENT_STOCK &&
            canOverrideNegative
          ) {
            movement = await InventoryLedgerService.postMovement(tx, {
              branchId: input.branchId,
              warehouseId: input.warehouseId,
              variantId: line.variant.id,
              transactionType: 'SALE_POS_OUT',
              onHandDelta: -line.item.quantity,
              referenceType: 'ORDER',
              referenceId: order.id,
              referenceCode: orderNumber,
              allowNegativeStock: true,
              notes: options.isOfflineSync
                ? `OFFLINE_CONFLICT: POS Bill ${orderNumber}`
                : `Authorized Negative Override: POS Bill ${orderNumber}`,
              createdByUserId: actor.sub,
            });
            hasStockConflict = true;
            conflictDetails.push({
              variantId: line.variant.id,
              sku: line.variant.sku,
              requestedQty: line.item.quantity,
            });
          } else {
            throw err;
          }
        }

        const unitCogs = movement.unitCostUsed;
        cogsTotal += unitCogs * line.item.quantity;

        await tx.orderItem.create({
          data: {
            orderId: order.id,
            variantId: line.variant.id,
            skuSnapshot: line.variant.sku,
            productNameSnapshot: `${line.variant.product.name} (${line.variant.variantName})`,
            hsnSnapshot: line.variant.product.gstSlab.hsnCode,
            quantity: new Prisma.Decimal(line.item.quantity),
            unitMrp: line.variant.mrp,
            unitSellingPrice: new Prisma.Decimal(line.unitPrice.toFixed(2)),
            discountAmount: new Prisma.Decimal(line.gst.discountAmount.toFixed(2)),
            taxableAmount: new Prisma.Decimal(line.gst.taxableAmount.toFixed(2)),
            gstRate: line.variant.product.gstSlab.ratePercent,
            cgstAmount: new Prisma.Decimal(line.gst.cgstAmount.toFixed(2)),
            sgstAmount: new Prisma.Decimal(line.gst.sgstAmount.toFixed(2)),
            igstAmount: new Prisma.Decimal(line.gst.igstAmount.toFixed(2)),
            lineTotal: new Prisma.Decimal(line.gst.lineTotal.toFixed(2)),
            unitCogsSnapshot: new Prisma.Decimal(unitCogs.toFixed(4)),
          },
        });
      }

      const finalOrder = await tx.order.update({
        where: { id: order.id },
        data: {
          cogsTotal: new Prisma.Decimal(cogsTotal.toFixed(2)),
          hasStockConflict,
        },
        include: { items: true },
      });

      // Split payments
      for (let i = 0; i < input.payments.length; i++) {
        const part = input.payments[i]!;
        const gateway: PaymentGateway =
          part.method === 'CASH'
            ? 'CASH'
            : part.method === 'CARD'
              ? 'CARD'
              : 'UPI_DIRECT';

        await tx.payment.create({
          data: {
            orderId: order.id,
            gateway,
            method: part.method as PaymentMethod,
            amount: new Prisma.Decimal(part.amount.toFixed(2)),
            status: 'CAPTURED',
            idempotencyKey: `${input.clientTxId}-P${i + 1}`,
            paidAt: input.posOfflineCreatedAt ?? new Date(),
            rawPayload: part.reference ? { reference: part.reference } : undefined,
          },
        });

        if (part.method === 'CASH' && input.cashSessionId) {
          await tx.cashMovement.create({
            data: {
              cashSessionId: input.cashSessionId,
              type: 'SALE',
              amount: new Prisma.Decimal(part.amount.toFixed(2)),
              reason: `POS Sale ${orderNumber}`,
              referenceOrderId: order.id,
              createdByUserId: actor.sub,
            },
          });
          await tx.cashSession.update({
            where: { id: input.cashSessionId },
            data: { expectedCash: { increment: new Prisma.Decimal(part.amount.toFixed(2)) } },
          });
        }
      }

      const invoice = await tx.invoice.create({
        data: {
          invoiceNumber,
          orderId: order.id,
          branchId: input.branchId,
          financialYear: getFinancialYear(),
          qrPayload: `GSO|${invoiceNumber}|${grandTotal}`,
        },
      });

      // Auditable financial transactions (Revenue, GST Output, COGS)
      const totalGst = cgstTotal + sgstTotal + igstTotal;
      const netRevenue = Math.max(0, grandTotal - totalGst);

      await tx.financialTransaction.createMany({
        data: [
          {
            txNumber: `FT-${orderNumber}-REV`,
            branchId: input.branchId,
            txType: 'SALE_REVENUE',
            accountBucket: 'REVENUE',
            direction: 'CREDIT',
            amount: new Prisma.Decimal(netRevenue.toFixed(2)),
            referenceType: 'ORDER',
            referenceId: order.id,
            createdByUserId: actor.sub,
          },
          ...(totalGst > 0
            ? [
                {
                  txNumber: `FT-${orderNumber}-GST`,
                  branchId: input.branchId,
                  txType: 'SALE_REVENUE' as const,
                  accountBucket: 'GST_OUTPUT' as const,
                  direction: 'CREDIT' as const,
                  amount: new Prisma.Decimal(totalGst.toFixed(2)),
                  referenceType: 'ORDER',
                  referenceId: order.id,
                  createdByUserId: actor.sub,
                },
              ]
            : []),
          {
            txNumber: `FT-${orderNumber}-COGS`,
            branchId: input.branchId,
            txType: 'COGS',
            accountBucket: 'COGS_EXPENSE',
            direction: 'DEBIT',
            amount: new Prisma.Decimal(cogsTotal.toFixed(2)),
            referenceType: 'ORDER',
            referenceId: order.id,
            createdByUserId: actor.sub,
          },
        ],
      });

      return {
        duplicateSkipped: false,
        hasStockConflict,
        conflictDetails,
        order: { ...finalOrder, invoice },
      };
    });

    await AuditService.record({
      actorUserId: actor.sub,
      branchId: input.branchId,
      action: result.hasStockConflict ? 'POS_SALE_CONFLICT_FLAGGED' : 'POS_SALE_COMPLETED',
      entityType: 'Order',
      entityId: result.order.id,
      afterState: { orderNumber, grandTotal, hasStockConflict: result.hasStockConflict },
      ipAddress: options.ipAddress,
    });

    if (!result.duplicateSkipped) {
      ResponseCache.invalidateCatalogAndInventory();
    }

    return result;
  },

  async syncOfflineBatch(
    input: PosBatchSyncInput,
    actor: AccessTokenPayload,
    ipAddress?: string | null
  ) {
    const results: Array<{
      clientTxId: string;
      syncStatus: 'APPLIED' | 'DUPLICATE_SKIPPED' | 'CONFLICT_FLAGGED' | 'REJECTED';
      orderNumber?: string;
      conflictDetails?: unknown;
      error?: string;
    }> = [];

    for (const txPayload of input.transactions) {
      const existingSync = await prisma.posOfflineSyncLog.findUnique({
        where: { clientTxId: txPayload.clientTxId },
      });
      if (existingSync) {
        results.push({
          clientTxId: txPayload.clientTxId,
          syncStatus: 'DUPLICATE_SKIPPED',
        });
        continue;
      }

      try {
        const outcome = await this.checkout(txPayload, actor, {
          isOfflineSync: true,
          ipAddress,
        });

        const syncStatus = outcome.duplicateSkipped
          ? 'DUPLICATE_SKIPPED'
          : outcome.hasStockConflict
            ? 'CONFLICT_FLAGGED'
            : 'APPLIED';

        await prisma.posOfflineSyncLog.create({
          data: {
            clientTxId: txPayload.clientTxId,
            registerId: input.registerId,
            branchId: input.branchId,
            orderId: outcome.order.id,
            syncStatus,
            conflictDetails:
              outcome.hasStockConflict && outcome.conflictDetails
                ? (outcome.conflictDetails as Prisma.InputJsonValue)
                : undefined,
            clientCreatedAt: txPayload.posOfflineCreatedAt ?? new Date(),
          },
        });

        results.push({
          clientTxId: txPayload.clientTxId,
          syncStatus,
          orderNumber: outcome.order.orderNumber,
          conflictDetails: outcome.conflictDetails,
        });
      } catch (err) {
        results.push({
          clientTxId: txPayload.clientTxId,
          syncStatus: 'REJECTED',
          error: err instanceof Error ? err.message : 'Sync failed',
        });
      }
    }

    return {
      processed: results.length,
      results,
    };
  },

  async listPosSales(branchId: string, limit = 50) {
    return prisma.order.findMany({
      where: { branchId, channel: 'POS' },
      include: {
        items: true,
        payments: true,
        invoice: true,
        customer: { select: { fullName: true, phone: true } },
      },
      orderBy: { createdAt: 'desc' },
      take: limit,
    });
  },

  async processPosReturn(input: PosReturnInput, actor: AccessTokenPayload, ip?: string | null) {
    const order = await prisma.order.findUnique({
      where: { id: input.orderId },
      include: { items: true, payments: true },
    });
    if (!order || order.channel !== 'POS') {
      throw new AppError('POS sale order not found', 404, ErrorCodes.NOT_FOUND);
    }

    const itemMap = new Map(order.items.map((i) => [i.id, i]));
    let totalReturnAmount = 0;

    const prepared = input.items.map((reqItem) => {
      const orig = itemMap.get(reqItem.orderItemId);
      if (!orig) {
        throw new AppError('Order item not found', 404, ErrorCodes.NOT_FOUND);
      }
      if (reqItem.quantity > Number(orig.quantity)) {
        throw new AppError('Return qty exceeds purchased qty', 400, ErrorCodes.VALIDATION_ERROR);
      }
      const perUnit = Number(orig.lineTotal) / Number(orig.quantity);
      const refundAmount = Number((perUnit * reqItem.quantity).toFixed(2));
      totalReturnAmount += refundAmount;
      return { orig, quantity: reqItem.quantity, refundAmount };
    });

    totalReturnAmount = Number(totalReturnAmount.toFixed(2));
    const returnNumber = `RET-${Date.now().toString(36).toUpperCase()}`;
    const creditNoteNo = `CN-${Date.now().toString(36).toUpperCase()}`;
    const primaryPayment = order.payments[0];

    const createdReturn = await prisma.$transaction(async (tx) => {
      const ret = await tx.orderReturn.create({
        data: {
          returnNumber,
          orderId: order.id,
          type: 'RETURN_REFUND',
          status: 'COMPLETED',
          reason: input.reason,
          restockCondition: input.restockCondition,
          totalReturnAmount: new Prisma.Decimal(totalReturnAmount),
          creditNoteNo,
          processedByUserId: actor.sub,
          items: {
            create: prepared.map((p) => ({
              orderItemId: p.orig.id,
              quantity: new Prisma.Decimal(p.quantity),
              refundAmount: new Prisma.Decimal(p.refundAmount),
            })),
          },
        },
        include: { items: true },
      });

      for (const p of prepared) {
        await InventoryLedgerService.postMovement(tx, {
          branchId: order.branchId,
          warehouseId: order.warehouseId,
          variantId: p.orig.variantId,
          transactionType: 'CUSTOMER_RETURN_IN',
          onHandDelta: input.restockCondition === 'RESELLABLE' ? p.quantity : 0,
          damagedDelta: input.restockCondition === 'DAMAGED' ? p.quantity : 0,
          unitCost: Number(p.orig.unitCogsSnapshot),
          referenceType: 'ORDER_RETURN',
          referenceId: ret.id,
          referenceCode: returnNumber,
          notes: `POS Return (${input.restockCondition}): ${input.reason}`,
          createdByUserId: actor.sub,
        });
      }

      if (primaryPayment) {
        await tx.refund.create({
          data: {
            orderId: order.id,
            orderReturnId: ret.id,
            paymentId: primaryPayment.id,
            amount: new Prisma.Decimal(totalReturnAmount),
            method: input.refundMethod,
            status: 'PROCESSED',
            processedByUserId: actor.sub,
          },
        });
      }

      await tx.financialTransaction.create({
        data: {
          txNumber: `FT-${returnNumber}`,
          branchId: order.branchId,
          txType: 'SALES_RETURN',
          accountBucket: 'REVENUE',
          direction: 'DEBIT',
          amount: new Prisma.Decimal(totalReturnAmount),
          referenceType: 'ORDER_RETURN',
          referenceId: ret.id,
          createdByUserId: actor.sub,
        },
      });

      return ret;
    });

    await AuditService.record({
      actorUserId: actor.sub,
      branchId: order.branchId,
      action: 'POS_RETURN_PROCESSED',
      entityType: 'OrderReturn',
      entityId: createdReturn.id,
      afterState: { returnNumber, totalReturnAmount },
      ipAddress: ip,
    });

    ResponseCache.invalidateCatalogAndInventory();
    return createdReturn;
  },
};
