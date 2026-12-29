import { prisma, Prisma, type OrderStatus as PrismaOrderStatus } from '@gso/database';
import {
  AppError,
  canTransitionOrderStatus,
  ErrorCodes,
  type OrderStatus,
} from '@gso/shared';
import type { CreateShipmentInput, ProcessRefundInput } from '@gso/validations';
import { ResponseCache } from '../../config/cache.js';
import { ShiprocketAdapter } from '../../integrations/shiprocket.adapter.js';
import { generateGstInvoicePdf, generateShippingLabelPdf } from '../../pdf/documents.js';
import { AuditService } from '../audit/audit.service.js';
import type { AccessTokenPayload } from '../auth/auth.crypto.js';
import { InventoryLedgerService } from '../inventory/inventory.ledger.js';
import {
  NotificationsService,
  type OrderNotificationEvent,
} from '../notifications/notifications.service.js';

const STATUS_NOTIFICATION_MAP: Partial<Record<OrderStatus, OrderNotificationEvent>> = {
  ORDER_CONFIRMED: 'ORDER_CONFIRMED',
  PACKING: 'PACKING',
  DISPATCHED: 'DISPATCHED',
  OUT_FOR_DELIVERY: 'OUT_FOR_DELIVERY',
  DELIVERED: 'DELIVERED',
  CANCELLED: 'CANCELLED',
};

export const OrdersService = {
  async listOrders(params: {
    branchId?: string | null;
    channel?: 'ONLINE' | 'POS';
    status?: PrismaOrderStatus;
    page: number;
    limit: number;
  }) {
    const where: Prisma.OrderWhereInput = {
      ...(params.branchId ? { branchId: params.branchId } : {}),
      ...(params.channel ? { channel: params.channel } : {}),
      ...(params.status ? { status: params.status } : {}),
    };

    const [items, total] = await Promise.all([
      prisma.order.findMany({
        where,
        include: {
          branch: { select: { code: true, name: true } },
          customer: { select: { fullName: true, phone: true } },
          items: true,
          payments: true,
          shipments: true,
          invoice: true,
        },
        orderBy: { createdAt: 'desc' },
        skip: (params.page - 1) * params.limit,
        take: params.limit,
      }),
      prisma.order.count({ where }),
    ]);

    return {
      items,
      meta: {
        page: params.page,
        limit: params.limit,
        total,
        totalPages: Math.ceil(total / params.limit),
      },
    };
  },

  async transitionStatus(
    orderId: string,
    toStatus: OrderStatus,
    note: string | undefined,
    actor: AccessTokenPayload,
    ip?: string | null
  ) {
    const order = await prisma.order.findUnique({
      where: { id: orderId },
      include: { items: true, branch: true, invoice: true },
    });
    if (!order) {
      throw new AppError('Order not found', 404, ErrorCodes.NOT_FOUND);
    }

    const fromStatus = order.status as OrderStatus;
    if (!canTransitionOrderStatus(fromStatus, toStatus)) {
      throw new AppError(
        `Invalid order transition from ${fromStatus} to ${toStatus}`,
        409,
        ErrorCodes.INVALID_STATE_TRANSITION
      );
    }

    const updated = await prisma.$transaction(async (tx) => {
      const sortedItems = [...order.items].sort((a, b) => a.variantId.localeCompare(b.variantId));

      // Dispatch converts reserved stock into physical deduction + generates invoice & financial entries
      if (toStatus === 'DISPATCHED' && order.channel === 'ONLINE') {
        for (const item of sortedItems) {
          await InventoryLedgerService.postMovement(tx, {
            branchId: order.branchId,
            warehouseId: order.warehouseId,
            variantId: item.variantId,
            transactionType: 'SALE_ONLINE_OUT',
            onHandDelta: -Number(item.quantity),
            reservedDelta: -Number(item.quantity),
            referenceType: 'ORDER',
            referenceId: order.id,
            referenceCode: order.orderNumber,
            notes: `Online order dispatched (${order.orderNumber})`,
            createdByUserId: actor.sub,
          });
        }

        if (!order.invoice) {
          const invoiceNumber = `INV-${order.branch.code}-${Date.now().toString(36).toUpperCase()}`;
          await tx.invoice.create({
            data: {
              invoiceNumber,
              orderId: order.id,
              branchId: order.branchId,
              financialYear: `${new Date().getFullYear()}-${String(new Date().getFullYear() + 1).slice(-2)}`,
              qrPayload: `GSO|${invoiceNumber}|${order.grandTotal.toString()}`,
            },
          });
        }

        const totalGst =
          Number(order.cgstTotal) + Number(order.sgstTotal) + Number(order.igstTotal);
        const netRevenue = Math.max(0, Number(order.grandTotal) - totalGst);

        await tx.financialTransaction.createMany({
          data: [
            {
              txNumber: `FT-${order.orderNumber}-REV`,
              branchId: order.branchId,
              txType: 'SALE_REVENUE',
              accountBucket: 'REVENUE',
              direction: 'CREDIT',
              amount: new Prisma.Decimal(netRevenue.toFixed(2)),
              referenceType: 'ORDER',
              referenceId: order.id,
              createdByUserId: actor.sub,
            },
            {
              txNumber: `FT-${order.orderNumber}-COGS`,
              branchId: order.branchId,
              txType: 'COGS',
              accountBucket: 'COGS_EXPENSE',
              direction: 'DEBIT',
              amount: order.cogsTotal,
              referenceType: 'ORDER',
              referenceId: order.id,
              createdByUserId: actor.sub,
            },
          ],
        });
      }

      // Cancellation releases reserved stock if not yet dispatched
      if (
        toStatus === 'CANCELLED' &&
        order.channel === 'ONLINE' &&
        ['ORDER_PLACED', 'PAYMENT_VERIFICATION', 'ORDER_CONFIRMED', 'PROCESSING', 'PACKING'].includes(
          fromStatus
        )
      ) {
        for (const item of sortedItems) {
          await InventoryLedgerService.postMovement(tx, {
            branchId: order.branchId,
            warehouseId: order.warehouseId,
            variantId: item.variantId,
            transactionType: 'SALE_RESERVE_RELEASE',
            onHandDelta: 0,
            reservedDelta: -Number(item.quantity),
            referenceType: 'ORDER',
            referenceId: order.id,
            referenceCode: order.orderNumber,
            notes: `Reservation released on order cancellation (${order.orderNumber})`,
            createdByUserId: actor.sub,
          });
        }
      }

      const next = await tx.order.update({
        where: { id: order.id },
        data: { status: toStatus },
        include: { items: true, statusHistory: true, invoice: true },
      });

      await tx.orderStatusHistory.create({
        data: {
          orderId: order.id,
          fromStatus,
          toStatus,
          note: note ?? `Status updated to ${toStatus}`,
          changedByUserId: actor.sub,
        },
      });

      return next;
    });

    await AuditService.record({
      actorUserId: actor.sub,
      branchId: order.branchId,
      action: 'ORDER_STATUS_UPDATED',
      entityType: 'Order',
      entityId: order.id,
      beforeState: { status: fromStatus },
      afterState: { status: toStatus },
      ipAddress: ip,
    });

    const notifyEvent = STATUS_NOTIFICATION_MAP[toStatus];
    if (notifyEvent) {
      await NotificationsService.sendOrderEvent(updated.id, notifyEvent).catch(() => undefined);
    }

    ResponseCache.invalidateCatalogAndInventory();
    return updated;
  },

  async createShipment(input: CreateShipmentInput, actor: AccessTokenPayload, ip?: string | null) {
    const order = await prisma.order.findUnique({ where: { id: input.orderId } });
    if (!order) {
      throw new AppError('Order not found', 404, ErrorCodes.NOT_FOUND);
    }

    const booked = await ShiprocketAdapter.createShipment({
      orderNumber: order.orderNumber,
      courierName: input.courierName,
      awbCode: input.awbCode,
    });

    const shipment = await prisma.shipment.create({
      data: {
        orderId: order.id,
        provider: input.provider,
        providerOrderId: booked.providerOrderId,
        awbCode: booked.awbCode,
        courierName: booked.courierName,
        trackingUrl: booked.trackingUrl,
        status: 'BOOKED',
        shippingCostActual:
          input.shippingCostActual !== undefined
            ? new Prisma.Decimal(input.shippingCostActual)
            : null,
      },
    });

    await AuditService.record({
      actorUserId: actor.sub,
      branchId: order.branchId,
      action: 'SHIPMENT_BOOKED',
      entityType: 'Shipment',
      entityId: shipment.id,
      afterState: shipment,
      ipAddress: ip,
    });

    await NotificationsService.sendOrderEvent(order.id, 'DISPATCHED').catch(() => undefined);

    return shipment;
  },

  async processRefund(
    orderId: string,
    input: ProcessRefundInput,
    actor: AccessTokenPayload,
    ip?: string | null
  ) {
    const order = await prisma.order.findUnique({
      where: { id: orderId },
      include: { payments: true, items: true },
    });
    if (!order) {
      throw new AppError('Order not found', 404, ErrorCodes.NOT_FOUND);
    }

    const capturedPayment = order.payments.find((p) => p.status === 'CAPTURED');
    if (!capturedPayment) {
      throw new AppError('No captured payment found for refund', 400, ErrorCodes.VALIDATION_ERROR);
    }

    if (input.amount > Number(order.grandTotal)) {
      throw new AppError('Refund amount exceeds order grand total', 400, ErrorCodes.VALIDATION_ERROR);
    }

    const isFullRefund = Math.abs(input.amount - Number(order.grandTotal)) < 0.01;

    const refund = await prisma.$transaction(async (tx) => {
      const created = await tx.refund.create({
        data: {
          orderId: order.id,
          paymentId: capturedPayment.id,
          amount: new Prisma.Decimal(input.amount.toFixed(2)),
          method: input.method,
          status: 'PROCESSED',
          processedByUserId: actor.sub,
        },
      });

      await tx.order.update({
        where: { id: order.id },
        data: {
          paymentStatus: isFullRefund ? 'REFUNDED' : 'PARTIAL_REFUNDED',
        },
      });

      await tx.financialTransaction.create({
        data: {
          txNumber: `FT-REF-${Date.now().toString(36).toUpperCase()}`,
          branchId: order.branchId,
          txType: 'REFUND',
          accountBucket: 'REVENUE',
          direction: 'DEBIT',
          amount: new Prisma.Decimal(input.amount.toFixed(2)),
          referenceType: 'REFUND',
          referenceId: created.id,
          createdByUserId: actor.sub,
        },
      });

      return created;
    });

    await AuditService.record({
      actorUserId: actor.sub,
      branchId: order.branchId,
      action: 'ORDER_REFUND_PROCESSED',
      entityType: 'Refund',
      entityId: refund.id,
      afterState: { orderId, amount: input.amount, reason: input.reason },
      ipAddress: ip,
    });

    ResponseCache.invalidatePrefix('analytics:');
    return refund;
  },

  async getInvoicePdfBuffer(orderId: string): Promise<Buffer> {
    const order = await prisma.order.findUnique({
      where: { id: orderId },
      include: {
        branch: true,
        customer: true,
        items: true,
        invoice: true,
      },
    });
    if (!order) {
      throw new AppError('Order not found', 404, ErrorCodes.NOT_FOUND);
    }

    const shippingAddr = order.shippingAddress as { recipientName?: string; phone?: string } | null;

    return generateGstInvoicePdf({
      invoiceNumber: order.invoice?.invoiceNumber ?? `DRAFT-${order.orderNumber}`,
      orderNumber: order.orderNumber,
      issuedAt: order.invoice?.issuedAt ?? order.createdAt,
      branchName: order.branch.name,
      branchAddress: `${order.branch.addressLine1}, ${order.branch.city}, ${order.branch.state} ${order.branch.pincode}`,
      branchGstin: order.branch.gstin,
      customerName:
        order.customer?.fullName ?? shippingAddr?.recipientName ?? 'Walk-in Customer',
      customerPhone: order.customer?.phone ?? shippingAddr?.phone ?? order.guestPhone,
      items: order.items.map((i) => ({
        name: i.productNameSnapshot,
        hsn: i.hsnSnapshot,
        qty: Number(i.quantity),
        unitPrice: Number(i.unitSellingPrice),
        taxable: Number(i.taxableAmount),
        cgst: Number(i.cgstAmount),
        sgst: Number(i.sgstAmount),
        igst: Number(i.igstAmount),
        total: Number(i.lineTotal),
      })),
      subtotal: Number(order.subtotal),
      discountTotal: Number(order.discountTotal),
      couponCode: order.couponCode,
      giftWrapTotal: Number(order.giftWrapTotal),
      shippingFee: Number(order.shippingFee),
      cgstTotal: Number(order.cgstTotal),
      sgstTotal: Number(order.sgstTotal),
      igstTotal: Number(order.igstTotal),
      grandTotal: Number(order.grandTotal),
      qrPayload: order.invoice?.qrPayload ?? `GSO|${order.orderNumber}|${order.grandTotal.toString()}`,
    });
  },

  async getShippingLabelPdfBuffer(orderId: string): Promise<Buffer> {
    const order = await prisma.order.findUnique({
      where: { id: orderId },
      include: { shipments: { take: 1, orderBy: { createdAt: 'desc' } }, items: true },
    });
    if (!order) {
      throw new AppError('Order not found', 404, ErrorCodes.NOT_FOUND);
    }
    const addr = (order.shippingAddress ?? {}) as {
      recipientName?: string;
      phone?: string;
      line1?: string;
      city?: string;
      state?: string;
      pincode?: string;
    };
    const shipment = order.shipments[0];

    return generateShippingLabelPdf({
      orderNumber: order.orderNumber,
      awbCode: shipment?.awbCode ?? order.orderNumber,
      courierName: shipment?.courierName ?? 'Standard Courier',
      recipientName: addr.recipientName ?? 'Customer',
      phone: addr.phone ?? order.guestPhone ?? '',
      address: `${addr.line1 ?? ''}, ${addr.city ?? ''}, ${addr.state ?? ''}`,
      pincode: addr.pincode ?? '',
      codAmount: order.paymentMode === 'COD' ? Number(order.grandTotal) : 0,
      hasGiftWrap: Number(order.giftWrapTotal) > 0,
    });
  },
};
