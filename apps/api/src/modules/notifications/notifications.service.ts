import { prisma } from '@gso/database';
import { env } from '../../config/env.js';
import { SmsAdapter } from '../../integrations/sms.adapter.js';
import { WhatsAppAdapter } from '../../integrations/whatsapp.adapter.js';

export type OrderNotificationEvent =
  | 'ORDER_PLACED'
  | 'ORDER_CONFIRMED'
  | 'PAYMENT_CONFIRMED'
  | 'PACKING'
  | 'DISPATCHED'
  | 'OUT_FOR_DELIVERY'
  | 'DELIVERED'
  | 'CANCELLED';

const TEMPLATE_MAP: Record<OrderNotificationEvent, string> = {
  ORDER_PLACED: 'order_placed',
  ORDER_CONFIRMED: 'order_confirmation',
  PAYMENT_CONFIRMED: 'payment_confirmation',
  PACKING: 'order_packing',
  DISPATCHED: 'dispatch_notification',
  OUT_FOR_DELIVERY: 'out_for_delivery',
  DELIVERED: 'delivery_notification',
  CANCELLED: 'order_cancelled',
};

function buildOrderMessage(params: {
  orderNumber: string;
  customerName?: string | null;
  grandTotal: string;
  event: OrderNotificationEvent;
  trackingUrl: string;
  courierName?: string | null;
  awbCode?: string | null;
}): string {
  const greeting = params.customerName ? `Hi ${params.customerName}, ` : 'Hello, ';
  const amount = `Rs. ${params.grandTotal}`;
  const trackingLine = `Track live: ${params.trackingUrl}`;
  const shipmentInfo =
    params.courierName && params.awbCode
      ? ` Courier: ${params.courierName} (AWB: ${params.awbCode}).`
      : '';

  switch (params.event) {
    case 'ORDER_PLACED':
      return `${greeting}thank you for ordering from GiftSolutionOnline! Order ${params.orderNumber} (${amount}) is received and awaiting payment verification. ${trackingLine}`;
    case 'ORDER_CONFIRMED':
      return `${greeting}your gift order ${params.orderNumber} (${amount}) is CONFIRMED! We are preparing your order. ${trackingLine}`;
    case 'PAYMENT_CONFIRMED':
      return `${greeting}payment of ${amount} received for order ${params.orderNumber}. Your gift order is CONFIRMED! ${trackingLine}`;
    case 'PACKING':
      return `${greeting}good news! Your gift order ${params.orderNumber} is currently being carefully packed at our store. ${trackingLine}`;
    case 'DISPATCHED':
      return `${greeting}your gift order ${params.orderNumber} has been DISPATCHED!${shipmentInfo} ${trackingLine}`;
    case 'OUT_FOR_DELIVERY':
      return `${greeting}your GiftSolutionOnline order ${params.orderNumber} is OUT FOR DELIVERY today!${shipmentInfo} ${trackingLine}`;
    case 'DELIVERED':
      return `${greeting}your gift order ${params.orderNumber} (${amount}) has been DELIVERED. Thank you for celebrating with GiftSolutionOnline!`;
    case 'CANCELLED':
      return `${greeting}your order ${params.orderNumber} has been cancelled. Any eligible refund will be processed shortly. ${trackingLine}`;
  }
}

export const NotificationsService = {
  buildTrackingUrl(orderNumber: string): string {
    const base = env.STOREFRONT_URL.replace(/\/+$/, '');
    return `${base}/track?order=${encodeURIComponent(orderNumber)}`;
  },

  async sendOrderEvent(orderId: string, event: OrderNotificationEvent) {
    const order = await prisma.order.findUnique({
      where: { id: orderId },
      include: {
        customer: true,
        shipments: { orderBy: { createdAt: 'desc' }, take: 1 },
      },
    });
    if (!order) return null;

    const recipient = order.customer?.phone ?? order.guestPhone;
    if (!recipient) return null;

    const trackingUrl = this.buildTrackingUrl(order.orderNumber);
    const latestShipment = order.shipments?.[0];
    const messageText = buildOrderMessage({
      orderNumber: order.orderNumber,
      customerName: order.customer?.fullName ?? null,
      grandTotal: order.grandTotal.toString(),
      event,
      trackingUrl,
      courierName: latestShipment?.courierName ?? null,
      awbCode: latestShipment?.awbCode ?? null,
    });

    const templateName = TEMPLATE_MAP[event];

    const [waResult, smsResult] = await Promise.all([
      WhatsAppAdapter.sendTemplate({
        toPhone: recipient,
        templateName,
        bodyParams: [
          order.orderNumber,
          `Rs. ${order.grandTotal.toString()}`,
          trackingUrl,
        ],
      }),
      SmsAdapter.sendSms({
        toPhone: recipient,
        message: messageText,
      }),
    ]);

    const waLog = await prisma.notificationLog.create({
      data: {
        channel: 'WHATSAPP',
        recipient,
        templateName,
        messageText,
        referenceType: 'ORDER',
        referenceId: order.id,
        status: waResult.sent ? 'SENT' : 'FAILED',
        providerMessageId: waResult.providerMessageId ?? null,
        errorMessage: waResult.error ?? null,
      },
    });

    const smsLog = await prisma.notificationLog.create({
      data: {
        channel: 'SMS',
        recipient,
        templateName,
        messageText,
        referenceType: 'ORDER',
        referenceId: order.id,
        status: smsResult.sent ? 'SENT' : 'FAILED',
        providerMessageId: smsResult.providerMessageId ?? null,
        errorMessage: smsResult.error ?? null,
      },
    });

    return {
      ...waLog,
      trackingUrl,
      channels: [waLog, smsLog],
    };
  },

  async listOrderLogs(orderId: string) {
    return prisma.notificationLog.findMany({
      where: { referenceType: 'ORDER', referenceId: orderId },
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        channel: true,
        templateName: true,
        messageText: true,
        status: true,
        createdAt: true,
      },
    });
  },

  async processUpcomingReminders(now = new Date()) {
    const currentYear = now.getFullYear();
    const reminders = await prisma.reminderEvent.findMany({
      where: {
        isActive: true,
        OR: [{ lastNotifiedYear: null }, { lastNotifiedYear: { lt: currentYear } }],
      },
      include: {
        customer: { select: { id: true, fullName: true, phone: true } },
      },
    });

    let sentCount = 0;

    for (const r of reminders) {
      const targetThisYear = new Date(
        currentYear,
        r.eventDate.getMonth(),
        r.eventDate.getDate()
      );
      const diffMs =
        targetThisYear.getTime() -
        new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
      const diffDays = Math.round(diffMs / (24 * 60 * 60 * 1000));

      if (diffDays >= 0 && diffDays <= r.remindDaysBefore && r.customer.phone) {
        const reminderMsg = `Hi ${r.customer.fullName}, reminder: ${r.personName}'s ${r.eventType.toLowerCase()} is coming up! Shop gifts on GiftSolutionOnline.`;
        const res = await WhatsAppAdapter.sendTemplate({
          toPhone: r.customer.phone,
          templateName: 'celebration_reminder',
          bodyParams: [r.customer.fullName, r.eventType, r.personName],
        });

        await prisma.notificationLog.create({
          data: {
            channel: 'WHATSAPP',
            recipient: r.customer.phone,
            templateName: 'celebration_reminder',
            messageText: reminderMsg,
            referenceType: 'REMINDER',
            referenceId: r.id,
            status: res.sent ? 'SENT' : 'FAILED',
            providerMessageId: res.providerMessageId ?? null,
            errorMessage: res.error ?? null,
          },
        });

        if (res.sent) {
          await prisma.reminderEvent.update({
            where: { id: r.id },
            data: { lastNotifiedYear: currentYear },
          });
          sentCount++;
        }
      }
    }

    return { checked: reminders.length, sentCount };
  },

  async listLogs(limit = 50) {
    return prisma.notificationLog.findMany({
      orderBy: { createdAt: 'desc' },
      take: limit,
    });
  },
};
