import { prisma, Prisma } from '@gso/database';
import { AppError, ErrorCodes } from '@gso/shared';
import type {
  CreatePurchaseOrderInput,
  CreatePurchaseReceiptInput,
  CreatePurchaseReturnInput,
  CreateSupplierInput,
  CreateSupplierPaymentInput,
} from '@gso/validations';
import { AuditService } from '../audit/audit.service.js';
import type { AccessTokenPayload } from '../auth/auth.crypto.js';
import { InventoryLedgerService } from '../inventory/inventory.ledger.js';

export interface LandedCostLineInput {
  variantId: string;
  receivedQty: number;
  baseUnitCost: number;
  gstRate: number;
}

export interface AllocatedReceiptLine extends LandedCostLineInput {
  baseLineValue: number;
  gstAmount: number;
  allocatedFreightPerUnit: number;
  allocatedOtherPerUnit: number;
  effectiveLandedUnitCost: number;
  lineTotal: number;
}

/**
 * Allocates freight & other attributable expenses proportionally by line merchandise value,
 * returning exact 4-decimal per-unit landed cost for inventory valuation (WAC).
 */
export function allocateLandedCosts(
  items: LandedCostLineInput[],
  freightCost: number,
  otherLandedCosts: number,
  discountReceived: number
): {
  lines: AllocatedReceiptLine[];
  subtotal: number;
  gstTotal: number;
  grandTotal: number;
} {
  const baseValues = items.map((i) => Number((i.receivedQty * i.baseUnitCost).toFixed(2)));
  const subtotal = baseValues.reduce((acc, v) => acc + v, 0);

  let gstTotal = 0;
  const lines: AllocatedReceiptLine[] = items.map((item, idx) => {
    const baseLineValue = baseValues[idx]!;
    const share = subtotal > 0 ? baseLineValue / subtotal : 1 / items.length;
    const lineFreight = freightCost * share;
    const lineOther = otherLandedCosts * share;
    const lineDiscount = discountReceived * share;

    const allocatedFreightPerUnit = Number((lineFreight / item.receivedQty).toFixed(4));
    const allocatedOtherPerUnit = Number((lineOther / item.receivedQty).toFixed(4));
    const discountPerUnit = lineDiscount / item.receivedQty;

    const effectiveLandedUnitCost = Number(
      Math.max(
        0,
        item.baseUnitCost - discountPerUnit + allocatedFreightPerUnit + allocatedOtherPerUnit
      ).toFixed(4)
    );

    const netTaxable = Math.max(0, baseLineValue - lineDiscount);
    const gstAmount = Number(((netTaxable * item.gstRate) / 100).toFixed(2));
    gstTotal += gstAmount;

    return {
      ...item,
      baseLineValue,
      gstAmount,
      allocatedFreightPerUnit,
      allocatedOtherPerUnit,
      effectiveLandedUnitCost,
      lineTotal: Number((netTaxable + gstAmount).toFixed(2)),
    };
  });

  const grandTotal = Number(
    (subtotal - discountReceived + gstTotal + freightCost + otherLandedCosts).toFixed(2)
  );

  return {
    lines,
    subtotal: Number(subtotal.toFixed(2)),
    gstTotal: Number(gstTotal.toFixed(2)),
    grandTotal,
  };
}

export const PurchasesService = {
  async listSuppliers(search?: string) {
    return prisma.supplier.findMany({
      where: {
        deletedAt: null,
        ...(search
          ? {
              OR: [
                { name: { contains: search, mode: 'insensitive' } },
                { code: { contains: search, mode: 'insensitive' } },
                { phone: { contains: search } },
              ],
            }
          : {}),
      },
      orderBy: { name: 'asc' },
    });
  },

  async createSupplier(input: CreateSupplierInput, actor: AccessTokenPayload, ip?: string | null) {
    const code = input.code ?? `SUP-${Date.now().toString(36).toUpperCase()}`;
    const created = await prisma.supplier.create({
      data: {
        code,
        name: input.name,
        contactPerson: input.contactPerson,
        phone: input.phone,
        email: input.email,
        gstin: input.gstin,
        pan: input.pan,
        address: input.address ? (input.address as Prisma.InputJsonValue) : undefined,
        paymentTermsDays: input.paymentTermsDays,
        openingBalance: new Prisma.Decimal(input.openingBalance),
        currentPayableBalance: new Prisma.Decimal(input.openingBalance),
      },
    });
    await AuditService.record({
      actorUserId: actor.sub,
      action: 'SUPPLIER_CREATED',
      entityType: 'Supplier',
      entityId: created.id,
      afterState: created,
      ipAddress: ip,
    });
    return created;
  },

  async listPurchaseOrders(branchId?: string | null) {
    return prisma.purchaseOrder.findMany({
      where: branchId ? { branchId } : {},
      include: {
        supplier: { select: { id: true, code: true, name: true } },
        branch: { select: { code: true, name: true } },
        items: {
          include: { variant: { select: { sku: true, variantName: true, product: { select: { name: true } } } } },
        },
      },
      orderBy: { createdAt: 'desc' },
    });
  },

  async createPurchaseOrder(
    input: CreatePurchaseOrderInput,
    actor: AccessTokenPayload,
    ip?: string | null
  ) {
    const poNumber = `PO-${Date.now().toString(36).toUpperCase()}`;
    let subtotal = 0;
    let taxTotal = 0;

    const preparedItems = input.items.map((item) => {
      const lineBase = Number((item.orderedQty * item.unitPrice).toFixed(2));
      const taxAmount = Number(((lineBase * item.gstRate) / 100).toFixed(2));
      subtotal += lineBase;
      taxTotal += taxAmount;
      return {
        variantId: item.variantId,
        orderedQty: new Prisma.Decimal(item.orderedQty),
        unitPrice: new Prisma.Decimal(item.unitPrice),
        gstRate: new Prisma.Decimal(item.gstRate),
        taxAmount: new Prisma.Decimal(taxAmount),
        lineTotal: new Prisma.Decimal((lineBase + taxAmount).toFixed(2)),
      };
    });

    const totalAmount = Number((subtotal + taxTotal).toFixed(2));

    const po = await prisma.purchaseOrder.create({
      data: {
        poNumber,
        supplierId: input.supplierId,
        branchId: input.branchId,
        warehouseId: input.warehouseId,
        status: 'ISSUED',
        orderDate: input.orderDate,
        expectedDate: input.expectedDate,
        subtotal: new Prisma.Decimal(subtotal.toFixed(2)),
        taxTotal: new Prisma.Decimal(taxTotal.toFixed(2)),
        totalAmount: new Prisma.Decimal(totalAmount),
        notes: input.notes,
        createdByUserId: actor.sub,
        items: { create: preparedItems },
      },
      include: { items: true, supplier: true },
    });

    await AuditService.record({
      actorUserId: actor.sub,
      branchId: input.branchId,
      action: 'PURCHASE_ORDER_CREATED',
      entityType: 'PurchaseOrder',
      entityId: po.id,
      afterState: { poNumber, totalAmount },
      ipAddress: ip,
    });

    return po;
  },

  async listReceipts(branchId?: string | null) {
    return prisma.purchaseReceipt.findMany({
      where: branchId ? { branchId } : {},
      include: {
        supplier: { select: { id: true, code: true, name: true } },
        items: {
          include: { variant: { select: { sku: true, product: { select: { name: true } } } } },
        },
      },
      orderBy: { createdAt: 'desc' },
    });
  },

  async postPurchaseReceipt(
    input: CreatePurchaseReceiptInput,
    actor: AccessTokenPayload,
    ip?: string | null
  ) {
    const grnNumber = `GRN-${Date.now().toString(36).toUpperCase()}`;
    const allocation = allocateLandedCosts(
      input.items,
      input.freightCost,
      input.otherLandedCosts,
      input.discountReceived
    );

    const receipt = await prisma.$transaction(async (tx) => {
      const grn = await tx.purchaseReceipt.create({
        data: {
          grnNumber,
          poId: input.poId ?? null,
          supplierId: input.supplierId,
          branchId: input.branchId,
          warehouseId: input.warehouseId,
          supplierInvoiceNo: input.supplierInvoiceNo,
          supplierInvoiceDate: input.supplierInvoiceDate,
          subtotal: new Prisma.Decimal(allocation.subtotal),
          gstAmount: new Prisma.Decimal(allocation.gstTotal),
          freightCost: new Prisma.Decimal(input.freightCost),
          otherLandedCosts: new Prisma.Decimal(input.otherLandedCosts),
          discountReceived: new Prisma.Decimal(input.discountReceived),
          grandTotal: new Prisma.Decimal(allocation.grandTotal),
          status: 'POSTED',
          createdByUserId: actor.sub,
          postedAt: new Date(),
          items: {
            create: allocation.lines.map((line) => ({
              variantId: line.variantId,
              receivedQty: new Prisma.Decimal(line.receivedQty),
              baseUnitCost: new Prisma.Decimal(line.baseUnitCost),
              gstRate: new Prisma.Decimal(line.gstRate),
              gstAmount: new Prisma.Decimal(line.gstAmount),
              allocatedFreightPerUnit: new Prisma.Decimal(line.allocatedFreightPerUnit),
              allocatedOtherPerUnit: new Prisma.Decimal(line.allocatedOtherPerUnit),
              effectiveLandedUnitCost: new Prisma.Decimal(line.effectiveLandedUnitCost),
              lineTotal: new Prisma.Decimal(line.lineTotal),
            })),
          },
        },
        include: { items: true },
      });

      const sortedLines = [...allocation.lines].sort((a, b) =>
        a.variantId.localeCompare(b.variantId)
      );

      for (const line of sortedLines) {
        await InventoryLedgerService.postMovement(tx, {
          branchId: input.branchId,
          warehouseId: input.warehouseId,
          variantId: line.variantId,
          transactionType: 'PURCHASE_IN',
          onHandDelta: line.receivedQty,
          unitCost: line.effectiveLandedUnitCost,
          referenceType: 'PURCHASE_RECEIPT',
          referenceId: grn.id,
          referenceCode: grnNumber,
          notes: `GRN ${grnNumber} (Supplier Inv: ${input.supplierInvoiceNo})`,
          createdByUserId: actor.sub,
        });
      }

      if (input.poId) {
        for (const line of allocation.lines) {
          await tx.purchaseOrderItem.updateMany({
            where: { poId: input.poId, variantId: line.variantId },
            data: { receivedQty: { increment: new Prisma.Decimal(line.receivedQty) } },
          });
        }
        await tx.purchaseOrder.update({
          where: { id: input.poId },
          data: { status: 'RECEIVED' },
        });
      }

      await tx.supplier.update({
        where: { id: input.supplierId },
        data: {
          currentPayableBalance: { increment: new Prisma.Decimal(allocation.grandTotal) },
        },
      });

      await tx.financialTransaction.create({
        data: {
          txNumber: `FT-${grnNumber}`,
          branchId: input.branchId,
          txType: 'PURCHASE',
          accountBucket: 'INVENTORY_ASSET',
          direction: 'DEBIT',
          amount: new Prisma.Decimal(allocation.grandTotal),
          referenceType: 'PURCHASE_RECEIPT',
          referenceId: grn.id,
          createdByUserId: actor.sub,
        },
      });

      return grn;
    });

    await AuditService.record({
      actorUserId: actor.sub,
      branchId: input.branchId,
      action: 'PURCHASE_RECEIPT_POSTED',
      entityType: 'PurchaseReceipt',
      entityId: receipt.id,
      afterState: { grnNumber, grandTotal: allocation.grandTotal },
      ipAddress: ip,
    });

    return receipt;
  },

  async postPurchaseReturn(
    input: CreatePurchaseReturnInput,
    actor: AccessTokenPayload,
    ip?: string | null
  ) {
    const receipt = await prisma.purchaseReceipt.findUnique({
      where: { id: input.receiptId },
      include: { items: true },
    });
    if (!receipt) {
      throw new AppError('Purchase receipt not found', 404, ErrorCodes.NOT_FOUND);
    }

    const itemByVariant = new Map(receipt.items.map((i) => [i.variantId, i]));
    const returnNo = `PR-${Date.now().toString(36).toUpperCase()}`;

    let totalReturnAmount = 0;
    const preparedItems = input.items.map((item) => {
      const orig = itemByVariant.get(item.variantId);
      if (!orig) {
        throw new AppError(
          `Variant ${item.variantId} was not received on GRN ${receipt.grnNumber}`,
          400,
          ErrorCodes.VALIDATION_ERROR
        );
      }
      if (item.returnQty > Number(orig.receivedQty)) {
        throw new AppError('Return quantity exceeds received quantity', 400, ErrorCodes.VALIDATION_ERROR);
      }
      const unitCost = Number(orig.effectiveLandedUnitCost);
      const base = item.returnQty * unitCost;
      const gstRate = Number(orig.gstRate);
      const taxAmount = Number(((base * gstRate) / 100).toFixed(2));
      const lineTotal = Number((base + taxAmount).toFixed(2));
      totalReturnAmount += lineTotal;
      return {
        variantId: item.variantId,
        returnQty: item.returnQty,
        unitCost,
        taxAmount,
        lineTotal,
      };
    });

    totalReturnAmount = Number(totalReturnAmount.toFixed(2));

    const purchaseReturn = await prisma.$transaction(async (tx) => {
      const pr = await tx.purchaseReturn.create({
        data: {
          returnNo,
          receiptId: receipt.id,
          supplierId: receipt.supplierId,
          branchId: receipt.branchId,
          warehouseId: receipt.warehouseId,
          totalAmount: new Prisma.Decimal(totalReturnAmount),
          reason: input.reason,
          status: 'POSTED',
          createdByUserId: actor.sub,
          postedAt: new Date(),
          items: {
            create: preparedItems.map((p) => ({
              variantId: p.variantId,
              returnQty: new Prisma.Decimal(p.returnQty),
              unitCost: new Prisma.Decimal(p.unitCost),
              taxAmount: new Prisma.Decimal(p.taxAmount),
              lineTotal: new Prisma.Decimal(p.lineTotal),
            })),
          },
        },
        include: { items: true },
      });

      const sorted = [...preparedItems].sort((a, b) => a.variantId.localeCompare(b.variantId));
      for (const line of sorted) {
        await InventoryLedgerService.postMovement(tx, {
          branchId: receipt.branchId,
          warehouseId: receipt.warehouseId,
          variantId: line.variantId,
          transactionType: 'PURCHASE_RETURN_OUT',
          onHandDelta: -line.returnQty,
          unitCost: line.unitCost,
          referenceType: 'PURCHASE_RETURN',
          referenceId: pr.id,
          referenceCode: returnNo,
          notes: input.reason,
          createdByUserId: actor.sub,
        });
      }

      await tx.supplier.update({
        where: { id: receipt.supplierId },
        data: {
          currentPayableBalance: { decrement: new Prisma.Decimal(totalReturnAmount) },
        },
      });

      return pr;
    });

    await AuditService.record({
      actorUserId: actor.sub,
      branchId: receipt.branchId,
      action: 'PURCHASE_RETURN_POSTED',
      entityType: 'PurchaseReturn',
      entityId: purchaseReturn.id,
      afterState: { returnNo, totalReturnAmount },
      ipAddress: ip,
    });

    return purchaseReturn;
  },

  async recordSupplierPayment(
    input: CreateSupplierPaymentInput,
    actor: AccessTokenPayload,
    ip?: string | null
  ) {
    const allocatedSum = input.allocations.reduce((s, a) => s + a.allocatedAmount, 0);
    if (allocatedSum > input.amount + 0.01) {
      throw new AppError(
        'Allocated amounts exceed total payment amount',
        400,
        ErrorCodes.VALIDATION_ERROR
      );
    }

    const paymentNo = `SPAY-${Date.now().toString(36).toUpperCase()}`;

    const payment = await prisma.$transaction(async (tx) => {
      const created = await tx.supplierPayment.create({
        data: {
          paymentNo,
          supplierId: input.supplierId,
          branchId: input.branchId,
          paymentMethod: input.paymentMethod,
          amount: new Prisma.Decimal(input.amount),
          referenceNo: input.referenceNo,
          paymentDate: input.paymentDate,
          notes: input.notes,
          createdByUserId: actor.sub,
        },
      });

      for (const alloc of input.allocations) {
        const receipt = await tx.purchaseReceipt.findUnique({ where: { id: alloc.receiptId } });
        if (!receipt || receipt.supplierId !== input.supplierId) {
          throw new AppError('Invalid receipt allocation for supplier', 400, ErrorCodes.VALIDATION_ERROR);
        }
        await tx.supplierPaymentAllocation.create({
          data: {
            paymentId: created.id,
            receiptId: alloc.receiptId,
            allocatedAmount: new Prisma.Decimal(alloc.allocatedAmount),
          },
        });
        const newPaid = Number(receipt.paidAmount) + alloc.allocatedAmount;
        const grand = Number(receipt.grandTotal);
        await tx.purchaseReceipt.update({
          where: { id: receipt.id },
          data: {
            paidAmount: new Prisma.Decimal(newPaid.toFixed(2)),
            paymentStatus: newPaid >= grand ? 'PAID' : 'PARTIAL',
          },
        });
      }

      await tx.supplier.update({
        where: { id: input.supplierId },
        data: {
          currentPayableBalance: { decrement: new Prisma.Decimal(input.amount) },
        },
      });

      await tx.financialTransaction.create({
        data: {
          txNumber: `FT-${paymentNo}`,
          branchId: input.branchId,
          txType: 'SUPPLIER_PAYMENT',
          accountBucket: input.paymentMethod === 'CASH' ? 'CASH' : 'BANK',
          direction: 'CREDIT',
          amount: new Prisma.Decimal(input.amount),
          referenceType: 'SUPPLIER_PAYMENT',
          referenceId: created.id,
          createdByUserId: actor.sub,
        },
      });

      return created;
    });

    await AuditService.record({
      actorUserId: actor.sub,
      branchId: input.branchId,
      action: 'SUPPLIER_PAYMENT_RECORDED',
      entityType: 'SupplierPayment',
      entityId: payment.id,
      afterState: payment,
      ipAddress: ip,
    });

    return payment;
  },

  async getSupplierPerformanceReport() {
    const suppliers = await prisma.supplier.findMany({
      where: { deletedAt: null },
      include: {
        purchaseReceipts: { select: { grandTotal: true, paidAmount: true } },
        purchaseReturns: { select: { totalAmount: true } },
      },
      orderBy: { name: 'asc' },
    });

    return suppliers.map((s) => {
      const totalPurchased = s.purchaseReceipts.reduce((sum, r) => sum + Number(r.grandTotal), 0);
      const totalPaid = s.purchaseReceipts.reduce((sum, r) => sum + Number(r.paidAmount), 0);
      const totalReturned = s.purchaseReturns.reduce((sum, r) => sum + Number(r.totalAmount), 0);
      return {
        supplierId: s.id,
        code: s.code,
        name: s.name,
        receiptCount: s.purchaseReceipts.length,
        totalPurchased: Number(totalPurchased.toFixed(2)),
        totalReturned: Number(totalReturned.toFixed(2)),
        totalPaid: Number(totalPaid.toFixed(2)),
        outstandingBalance: Number(s.currentPayableBalance),
      };
    });
  },
};
