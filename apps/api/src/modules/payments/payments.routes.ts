import { Router } from 'express';
import { prisma, Prisma } from '@gso/database';
import { AppError, ErrorCodes } from '@gso/shared';
import { initiatePaymentSchema } from '@gso/validations';
import { env } from '../../config/env.js';
import { PaymentGatewayAdapter, verifyHmacSha256 } from '../../integrations/payments.adapter.js';
import { ShiprocketAdapter } from '../../integrations/shiprocket.adapter.js';
import { validateRequest } from '../../middleware/validate.js';
import { NotificationsService } from '../notifications/notifications.service.js';

export const paymentsRouter: Router = Router();

export const PaymentsWebhookService = {
  async handleGatewayCaptureWebhook(params: {
    gateway: 'RAZORPAY' | 'CASHFREE';
    eventId: string;
    eventType: string;
    rawBody: string;
    signature: string | undefined;
    gatewayOrderId: string;
    gatewayPaymentId: string;
    amountPaidRupees: number;
  }) {
    const secret =
      params.gateway === 'RAZORPAY' ? env.RAZORPAY_WEBHOOK_SECRET : env.CASHFREE_WEBHOOK_SECRET;
    const signatureValid = verifyHmacSha256(params.rawBody, params.signature, secret);
    if (!signatureValid) {
      throw new AppError('Invalid payment webhook signature', 401, ErrorCodes.UNAUTHORIZED);
    }

    const existingEvent = await prisma.paymentWebhookEvent.findUnique({
      where: {
        gateway_eventId: {
          gateway: params.gateway,
          eventId: params.eventId,
        },
      },
    });
    if (existingEvent) {
      return { duplicateIgnored: true };
    }

    let capturedOrderId: string | null = null;

    await prisma.$transaction(async (tx) => {
      await tx.paymentWebhookEvent.create({
        data: {
          gateway: params.gateway,
          eventId: params.eventId,
          eventType: params.eventType,
          signatureValid: true,
          payload: JSON.parse(params.rawBody) as Prisma.InputJsonValue,
          processedAt: new Date(),
        },
      });

      const payment = await tx.payment.findFirst({
        where: { gatewayOrderId: params.gatewayOrderId },
      });
      if (!payment) return;

      capturedOrderId = payment.orderId;

      await tx.payment.update({
        where: { id: payment.id },
        data: {
          status: 'CAPTURED',
          gatewayPaymentId: params.gatewayPaymentId,
          paidAt: new Date(),
        },
      });

      await tx.order.update({
        where: { id: payment.orderId },
        data: {
          paymentStatus: 'PAID',
          status: 'ORDER_CONFIRMED',
        },
      });

      await tx.orderStatusHistory.create({
        data: {
          orderId: payment.orderId,
          fromStatus: 'PAYMENT_VERIFICATION',
          toStatus: 'ORDER_CONFIRMED',
          note: `Payment captured via ${params.gateway} (${params.gatewayPaymentId})`,
        },
      });
    });

    if (capturedOrderId) {
      await NotificationsService.sendOrderEvent(capturedOrderId, 'PAYMENT_CONFIRMED').catch(
        () => undefined
      );
    }

    return { duplicateIgnored: false, captured: true };
  },
};

paymentsRouter.post(
  '/initiate',
  validateRequest({ body: initiatePaymentSchema }),
  async (req, res, next) => {
    try {
      const order = await prisma.order.findUnique({ where: { id: req.body.orderId } });
      if (!order) {
        throw new AppError('Order not found', 404, ErrorCodes.NOT_FOUND);
      }
      const gatewayOrder = await PaymentGatewayAdapter.createGatewayOrder({
        gateway: req.body.gateway,
        orderNumber: order.orderNumber,
        amountInRupees: Number(order.grandTotal),
        customerPhone: order.guestPhone,
        customerEmail: order.guestEmail,
      });

      await prisma.payment.create({
        data: {
          orderId: order.id,
          gateway: req.body.gateway,
          method: req.body.gateway === 'UPI_DIRECT' ? 'UPI' : 'NETBANKING',
          amount: order.grandTotal,
          status: 'INITIATED',
          gatewayOrderId: gatewayOrder.gatewayOrderId,
          idempotencyKey: `PAY-${order.id}-${req.body.gateway}`,
        },
      });

      res.status(201).json({ success: true, data: gatewayOrder });
    } catch (err) {
      next(err);
    }
  }
);

paymentsRouter.post('/webhooks/razorpay', async (req, res, next) => {
  try {
    const rawBody = JSON.stringify(req.body);
    const eventId =
      req.header('x-razorpay-event-id') ??
      (req.body?.payload?.payment?.entity?.id as string | undefined) ??
      `rzp-${Date.now()}`;
    const paymentEntity = req.body?.payload?.payment?.entity;

    const result = await PaymentsWebhookService.handleGatewayCaptureWebhook({
      gateway: 'RAZORPAY',
      eventId,
      eventType: req.body?.event ?? 'payment.captured',
      rawBody,
      signature: req.header('x-razorpay-signature'),
      gatewayOrderId: paymentEntity?.order_id ?? '',
      gatewayPaymentId: paymentEntity?.id ?? '',
      amountPaidRupees: Number(paymentEntity?.amount ?? 0) / 100,
    });
    res.status(200).json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
});

paymentsRouter.post('/webhooks/cashfree', async (req, res, next) => {
  try {
    const rawBody = JSON.stringify(req.body);
    const eventId =
      req.header('x-webhook-id') ??
      (req.body?.data?.payment?.cf_payment_id as string | undefined) ??
      `cf-${Date.now()}`;

    const result = await PaymentsWebhookService.handleGatewayCaptureWebhook({
      gateway: 'CASHFREE',
      eventId,
      eventType: req.body?.type ?? 'PAYMENT_SUCCESS_WEBHOOK',
      rawBody,
      signature: req.header('x-webhook-signature'),
      gatewayOrderId: req.body?.data?.order?.order_id ?? '',
      gatewayPaymentId: String(req.body?.data?.payment?.cf_payment_id ?? ''),
      amountPaidRupees: Number(req.body?.data?.payment?.payment_amount ?? 0),
    });
    res.status(200).json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
});

paymentsRouter.post('/webhooks/shiprocket', async (req, res, next) => {
  try {
    if (!ShiprocketAdapter.verifyWebhookToken(req.header('x-api-key'))) {
      throw new AppError('Invalid Shiprocket webhook token', 401, ErrorCodes.UNAUTHORIZED);
    }
    const awb = req.body?.awb as string | undefined;
    const currentStatus = String(req.body?.current_status ?? '');
    if (awb) {
      await prisma.shipment.updateMany({
        where: { awbCode: awb },
        data: {
          status: currentStatus,
          ...(currentStatus.toUpperCase() === 'DELIVERED' ? { deliveredAt: new Date() } : {}),
        },
      });
    }
    res.status(200).json({ success: true });
  } catch (err) {
    next(err);
  }
});
