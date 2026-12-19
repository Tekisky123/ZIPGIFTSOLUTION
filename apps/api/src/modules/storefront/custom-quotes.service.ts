import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { prisma, Prisma } from '@gso/database';
import { AppError, ErrorCodes } from '@gso/shared';
import type {
  ApproveCustomQuoteInput,
  ConfirmCustomQuoteOrderInput,
  CreateCustomQuoteInput,
} from '@gso/validations';
import { env } from '../../config/env.js';
import { SmsAdapter } from '../../integrations/sms.adapter.js';
import { WhatsAppAdapter } from '../../integrations/whatsapp.adapter.js';
import { AuditService } from '../audit/audit.service.js';
import { NotificationsService } from '../notifications/notifications.service.js';

const UPLOAD_ROOT = path.resolve(process.cwd(), 'uploads', 'custom-quotes');
const MAX_UPLOAD_BYTES = 4 * 1024 * 1024; // 4 MB per reference photo

const MIME_EXT_MAP: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
};

async function sendDirectQuoteAlerts(params: {
  recipientPhone: string;
  templateName: string;
  messageText: string;
  bodyParams: string[];
  referenceId: string;
}) {
  const [waResult, smsResult] = await Promise.all([
    WhatsAppAdapter.sendTemplate({
      toPhone: params.recipientPhone,
      templateName: params.templateName,
      bodyParams: params.bodyParams,
    }),
    SmsAdapter.sendSms({
      toPhone: params.recipientPhone,
      message: params.messageText,
    }),
  ]);

  await Promise.all([
    prisma.notificationLog.create({
      data: {
        channel: 'WHATSAPP',
        recipient: params.recipientPhone,
        templateName: params.templateName,
        messageText: params.messageText,
        referenceType: 'CUSTOM_QUOTE',
        referenceId: params.referenceId,
        status: waResult.sent ? 'SENT' : 'FAILED',
        providerMessageId: waResult.providerMessageId ?? null,
        errorMessage: waResult.error ?? null,
      },
    }),
    prisma.notificationLog.create({
      data: {
        channel: 'SMS',
        recipient: params.recipientPhone,
        templateName: params.templateName,
        messageText: params.messageText,
        referenceType: 'CUSTOM_QUOTE',
        referenceId: params.referenceId,
        status: smsResult.sent ? 'SENT' : 'FAILED',
        providerMessageId: smsResult.providerMessageId ?? null,
        errorMessage: smsResult.error ?? null,
      },
    }),
  ]);
}

export const CustomQuotesService = {
  async saveReferenceImage(dataUrl: string, originUrl: string) {
    const match = /^data:(image\/(?:jpeg|jpg|png|webp));base64,([A-Za-z0-9+/=]+)$/i.exec(
      dataUrl.trim()
    );
    if (!match) {
      throw new AppError(
        'Only JPG, PNG, or WebP images are supported for upload',
        400,
        ErrorCodes.VALIDATION_ERROR
      );
    }

    const mime = match[1]!.toLowerCase();
    const ext = MIME_EXT_MAP[mime] ?? 'jpg';
    const buffer = Buffer.from(match[2]!, 'base64');
    if (buffer.length === 0 || buffer.length > MAX_UPLOAD_BYTES) {
      throw new AppError(
        'Each reference photo must be under 4 MB',
        400,
        ErrorCodes.VALIDATION_ERROR
      );
    }

    await fs.mkdir(UPLOAD_ROOT, { recursive: true });
    const fileName = `${crypto.randomUUID()}.${ext}`;
    await fs.writeFile(path.join(UPLOAD_ROOT, fileName), buffer);

    const cleanOrigin = originUrl.replace(/\/+$/, '');
    return {
      url: `${cleanOrigin}/uploads/custom-quotes/${fileName}`,
      relativePath: `/uploads/custom-quotes/${fileName}`,
      sizeBytes: buffer.length,
    };
  },

  async createQuoteRequest(userId: string, input: CreateCustomQuoteInput) {
    const customer = await prisma.customerProfile.findUnique({ where: { userId } });
    if (!customer) {
      throw new AppError('Customer profile not found', 404, ErrorCodes.NOT_FOUND);
    }

    const hasReference =
      input.referenceImageUrls.length > 0 ||
      Boolean(input.instagramUrl) ||
      Boolean(input.customerNotes?.trim()) ||
      (input.selectedItems?.length ?? 0) > 0;
    if (!hasReference) {
      throw new AppError(
        'Please attach a reference image, Instagram video link, or hamper instructions',
        400,
        ErrorCodes.VALIDATION_ERROR
      );
    }

    const quoteNumber = `CHQ-${Date.now().toString(36).toUpperCase()}`;
    const created = await prisma.customerProfile.findUniqueOrThrow({
      where: { id: customer.id },
      select: { id: true, fullName: true, phone: true },
    });

    const quote = await prisma.customHamperQuote.create({
      data: {
        quoteNumber,
        customerId: created.id,
        recipientType: input.recipientType,
        contactPhone: input.contactPhone,
        deliveryAddress: input.deliveryAddress,
        targetDeliveryDate: input.targetDeliveryDate ?? null,
        referenceImageUrls: input.referenceImageUrls,
        instagramUrl: input.instagramUrl ?? null,
        selectedItems: input.selectedItems
          ? (input.selectedItems as unknown as Prisma.InputJsonValue)
          : undefined,
        customerNotes: input.customerNotes ?? null,
        status: 'PENDING_QUOTE',
      },
    });

    const targetPhone = input.contactPhone || created.phone;
    if (targetPhone) {
      const msg = `Hi ${created.fullName}, we received your custom hamper request ${quoteNumber} (${input.recipientType}). Our Nanded team will check your photos/Instagram link and contact you via call/WhatsApp with the exact price estimate soon.`;
      await sendDirectQuoteAlerts({
        recipientPhone: targetPhone,
        templateName: 'custom_quote_received',
        messageText: msg,
        bodyParams: [created.fullName, quoteNumber, input.recipientType],
        referenceId: quote.id,
      }).catch(() => undefined);
    }

    return quote;
  },

  async listCustomerQuotes(userId: string) {
    const customer = await prisma.customerProfile.findUnique({ where: { userId } });
    if (!customer) {
      throw new AppError('Customer profile not found', 404, ErrorCodes.NOT_FOUND);
    }
    return prisma.customHamperQuote.findMany({
      where: { customerId: customer.id },
      include: {
        order: { select: { id: true, orderNumber: true, status: true, paymentStatus: true } },
      },
      orderBy: { createdAt: 'desc' },
    });
  },

  async confirmApprovedQuoteOrder(
    userId: string,
    quoteId: string,
    input: ConfirmCustomQuoteOrderInput
  ) {
    const customer = await prisma.customerProfile.findUnique({
      where: { userId },
      include: { user: { select: { email: true } } },
    });
    if (!customer) {
      throw new AppError('Customer profile not found', 404, ErrorCodes.NOT_FOUND);
    }

    const quote = await prisma.customHamperQuote.findUnique({
      where: { id: quoteId },
    });
    if (!quote || quote.customerId !== customer.id) {
      throw new AppError('Custom quote request not found', 404, ErrorCodes.NOT_FOUND);
    }
    if (quote.status === 'CONVERTED_TO_ORDER' && quote.orderId) {
      const existingOrder = await prisma.order.findUniqueOrThrow({ where: { id: quote.orderId } });
      return existingOrder;
    }
    if (quote.status !== 'QUOTED_APPROVED' || !quote.approvedAmount || Number(quote.approvedAmount) <= 0) {
      throw new AppError(
        'This custom quote has not been approved with a confirmed price by the store yet',
        409,
        ErrorCodes.INVALID_STATE_TRANSITION
      );
    }

    const branch = await prisma.branch.findFirst({
      where: { isDefault: true, isActive: true, deletedAt: null },
      include: {
        warehouses: { where: { isDamagedBin: false, isActive: true }, orderBy: { isPrimaryForBranch: 'desc' } },
      },
    });
    if (!branch || !branch.warehouses[0]) {
      throw new AppError('Fulfillment branch/warehouse not configured', 500, ErrorCodes.INTERNAL_ERROR);
    }
    const warehouse = branch.warehouses[0];

    const approvedTotal = Number(quote.approvedAmount);
    const orderNumber = `GSO-${Date.now().toString(36).toUpperCase()}`;
    const initialStatus = input.paymentMode === 'COD' ? 'ORDER_CONFIRMED' : 'PAYMENT_VERIFICATION';
    const noteLines = [
      `Approved Custom Quote ${quote.quoteNumber} (${quote.recipientType})`,
      quote.adminEstimateNote ? `Estimate Note: ${quote.adminEstimateNote}` : null,
      quote.instagramUrl ? `Ref Video: ${quote.instagramUrl}` : null,
      quote.customerNotes ? `Customer Note: ${quote.customerNotes}` : null,
    ]
      .filter(Boolean)
      .join(' | ');

    const order = await prisma.$transaction(async (tx) => {
      const created = await tx.order.create({
        data: {
          orderNumber,
          channel: 'ONLINE',
          branchId: branch.id,
          warehouseId: warehouse.id,
          customerId: customer.id,
          guestEmail: customer.user?.email ?? null,
          guestPhone: input.shippingAddress.phone || quote.contactPhone,
          shippingAddress: input.shippingAddress as unknown as Prisma.InputJsonValue,
          status: initialStatus,
          paymentStatus: 'PENDING',
          paymentMode: input.paymentMode,
          scheduledDeliveryDate: quote.targetDeliveryDate,
          subtotal: new Prisma.Decimal(approvedTotal.toFixed(2)),
          grandTotal: new Prisma.Decimal(approvedTotal.toFixed(2)),
          notes: noteLines.slice(0, 500),
          createdByUserId: userId,
        },
      });

      await tx.orderStatusHistory.create({
        data: {
          orderId: created.id,
          fromStatus: null,
          toStatus: initialStatus,
          note: `Confirmed from approved custom quote ${quote.quoteNumber} (Rs. ${approvedTotal})`,
          changedByUserId: userId,
        },
      });

      await tx.customHamperQuote.update({
        where: { id: quote.id },
        data: {
          status: 'CONVERTED_TO_ORDER',
          orderId: created.id,
        },
      });

      return created;
    });

    await NotificationsService.sendOrderEvent(
      order.id,
      initialStatus === 'ORDER_CONFIRMED' ? 'ORDER_CONFIRMED' : 'ORDER_PLACED'
    ).catch(() => undefined);

    return {
      ...order,
      trackingUrl: NotificationsService.buildTrackingUrl(order.orderNumber),
    };
  },

  // ---- ADMIN QUOTE MANAGEMENT ----
  async listAdminQuotes(status?: 'PENDING_QUOTE' | 'QUOTED_APPROVED' | 'CONVERTED_TO_ORDER' | 'REJECTED') {
    return prisma.customHamperQuote.findMany({
      where: status ? { status } : undefined,
      include: {
        customer: { select: { id: true, fullName: true, phone: true, email: true } },
        order: { select: { id: true, orderNumber: true, status: true } },
      },
      orderBy: [{ status: 'asc' }, { createdAt: 'desc' }],
    });
  },

  async approveQuoteWithAmount(
    quoteId: string,
    input: ApproveCustomQuoteInput,
    actorUserId: string,
    ip?: string | null
  ) {
    const existing = await prisma.customHamperQuote.findUnique({
      where: { id: quoteId },
      include: { customer: true },
    });
    if (!existing) {
      throw new AppError('Custom quote request not found', 404, ErrorCodes.NOT_FOUND);
    }
    if (existing.status === 'CONVERTED_TO_ORDER') {
      throw new AppError(
        'Cannot modify quote amount after customer has converted it into an order',
        409,
        ErrorCodes.INVALID_STATE_TRANSITION
      );
    }

    const updated = await prisma.customHamperQuote.update({
      where: { id: quoteId },
      data: {
        status: 'QUOTED_APPROVED',
        approvedAmount: new Prisma.Decimal(input.approvedAmount.toFixed(2)),
        adminEstimateNote: input.adminEstimateNote ?? null,
        approvedByUserId: actorUserId,
        approvedAt: new Date(),
      },
      include: {
        customer: { select: { id: true, fullName: true, phone: true, email: true } },
      },
    });

    await AuditService.record({
      actorUserId,
      action: 'CUSTOM_QUOTE_APPROVED',
      entityType: 'CustomHamperQuote',
      entityId: quoteId,
      beforeState: { status: existing.status, approvedAmount: existing.approvedAmount },
      afterState: { status: 'QUOTED_APPROVED', approvedAmount: input.approvedAmount },
      ipAddress: ip,
    });

    const recipient = existing.contactPhone || existing.customer.phone;
    if (recipient) {
      const portalUrl = `${env.STOREFRONT_URL.replace(/\/+$/, '')}/custom-hamper`;
      const msg = `Hi ${existing.customer.fullName}, your custom hamper quote ${existing.quoteNumber} is APPROVED at Rs. ${input.approvedAmount.toFixed(2)}!${
        input.adminEstimateNote ? ` Note: ${input.adminEstimateNote}.` : ''
      } Complete your payment & confirm delivery here: ${portalUrl}`;
      await sendDirectQuoteAlerts({
        recipientPhone: recipient,
        templateName: 'custom_quote_approved',
        messageText: msg,
        bodyParams: [existing.quoteNumber, `Rs. ${input.approvedAmount.toFixed(2)}`, portalUrl],
        referenceId: updated.id,
      }).catch(() => undefined);
    }

    return updated;
  },

  async rejectQuote(quoteId: string, reason: string, actorUserId: string, ip?: string | null) {
    const existing = await prisma.customHamperQuote.findUnique({ where: { id: quoteId } });
    if (!existing) {
      throw new AppError('Custom quote request not found', 404, ErrorCodes.NOT_FOUND);
    }
    const updated = await prisma.customHamperQuote.update({
      where: { id: quoteId },
      data: {
        status: 'REJECTED',
        adminEstimateNote: reason,
      },
    });
    await AuditService.record({
      actorUserId,
      action: 'CUSTOM_QUOTE_REJECTED',
      entityType: 'CustomHamperQuote',
      entityId: quoteId,
      afterState: { reason },
      ipAddress: ip,
    });
    return updated;
  },
};
