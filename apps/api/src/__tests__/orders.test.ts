import crypto from 'node:crypto';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { prisma, Prisma } from '@gso/database';
import { canTransitionOrderStatus, PORTALS, ROLE_PERMISSIONS_MAP, ROLES } from '@gso/shared';
import { env } from '../config/env.js';
import { verifyHmacSha256 } from '../integrations/payments.adapter.js';
import type { AccessTokenPayload } from '../modules/auth/auth.crypto.js';
import { OrdersService } from '../modules/orders/orders.service.js';
import { PaymentsWebhookService } from '../modules/payments/payments.routes.js';
import { generateGstInvoicePdf, generateShippingLabelPdf } from '../pdf/documents.js';

const managerActor: AccessTokenPayload = {
  sub: 'user-mgr-1',
  sessionId: 'sess-mgr-1',
  userType: 'STAFF',
  portal: PORTALS.ADMIN,
  roles: [{ roleCode: ROLES.MANAGER, branchId: 'branch-nnd' }],
  permissions: ROLE_PERMISSIONS_MAP.MANAGER,
  isGlobalAccess: false,
};

describe('Phase 8: Orders Workflow, Idempotent Webhooks & PDF Documents', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('enforces valid 8-stage order transitions and rejects invalid jumps', () => {
    expect(canTransitionOrderStatus('ORDER_PLACED', 'PAYMENT_VERIFICATION')).toBe(true);
    expect(canTransitionOrderStatus('PACKING', 'DISPATCHED')).toBe(true);
    expect(canTransitionOrderStatus('DELIVERED', 'PACKING')).toBe(false);
    expect(canTransitionOrderStatus('CANCELLED', 'ORDER_CONFIRMED')).toBe(false);
  });

  it('verifies HMAC webhook signatures and prevents duplicate payment confirmation', async () => {
    const rawBody = JSON.stringify({
      event: 'payment.captured',
      payload: { payment: { entity: { id: 'pay_123', order_id: 'order_rzp_1', amount: 123000 } } },
    });
    const validSig = crypto
      .createHmac('sha256', env.RAZORPAY_WEBHOOK_SECRET)
      .update(rawBody)
      .digest('hex');

    expect(verifyHmacSha256(rawBody, validSig, env.RAZORPAY_WEBHOOK_SECRET)).toBe(true);
    expect(verifyHmacSha256(rawBody, 'tampered', env.RAZORPAY_WEBHOOK_SECRET)).toBe(false);

    // Duplicate webhook event returns duplicateIgnored: true without mutating order
    vi.spyOn(prisma.paymentWebhookEvent, 'findUnique').mockResolvedValueOnce({
      id: 'evt-1',
    } as never);

    const res = await PaymentsWebhookService.handleGatewayCaptureWebhook({
      gateway: 'RAZORPAY',
      eventId: 'evt-123',
      eventType: 'payment.captured',
      rawBody,
      signature: validSig,
      gatewayOrderId: 'order_rzp_1',
      gatewayPaymentId: 'pay_123',
      amountPaidRupees: 1230,
    });
    expect(res.duplicateIgnored).toBe(true);
  });

  it('releases reserved inventory when an unshipped online order is cancelled', async () => {
    vi.spyOn(prisma.order, 'findUnique').mockResolvedValueOnce({
      id: 'ord-can-1',
      orderNumber: 'GSO-CAN-1',
      channel: 'ONLINE',
      branchId: 'branch-nnd',
      warehouseId: 'wh-nnd',
      status: 'ORDER_CONFIRMED',
      grandTotal: new Prisma.Decimal(1000),
      cgstTotal: new Prisma.Decimal(0),
      sgstTotal: new Prisma.Decimal(0),
      igstTotal: new Prisma.Decimal(0),
      cogsTotal: new Prisma.Decimal(400),
      branch: { code: 'NND01' },
      invoice: null,
      items: [{ variantId: 'var-1', quantity: new Prisma.Decimal(2) }],
    } as never);

    let reservedQtyAfter = 2;
    vi.spyOn(prisma, '$transaction').mockImplementation(async (fn: unknown) => {
      const tx = {
        inventoryBalance: {
          findUnique: vi.fn().mockResolvedValue({
            id: 'bal-1',
            onHandQty: new Prisma.Decimal(10),
            reservedQty: new Prisma.Decimal(2),
            damagedQty: new Prisma.Decimal(0),
            availableQty: new Prisma.Decimal(8),
            avgLandedCost: new Prisma.Decimal(400),
            version: 1,
          }),
          findUniqueOrThrow: vi.fn().mockResolvedValue({
            id: 'bal-1',
            onHandQty: new Prisma.Decimal(10),
            reservedQty: new Prisma.Decimal(2),
            damagedQty: new Prisma.Decimal(0),
            availableQty: new Prisma.Decimal(8),
            avgLandedCost: new Prisma.Decimal(400),
            version: 1,
          }),
          update: vi.fn().mockImplementation(async ({ data }: { data: { reservedQty: Prisma.Decimal } }) => {
            reservedQtyAfter = Number(data.reservedQty);
            return { id: 'bal-1', ...data };
          }),
        },
        stockTransaction: { create: vi.fn().mockResolvedValue({}) },
        order: { update: vi.fn().mockResolvedValue({ id: 'ord-can-1', status: 'CANCELLED' }) },
        orderStatusHistory: { create: vi.fn().mockResolvedValue({}) },
      };
      return (fn as (t: typeof tx) => Promise<unknown>)(tx);
    });
    vi.spyOn(prisma.auditLog, 'create').mockResolvedValue({} as never);

    const cancelled = await OrdersService.transitionStatus(
      'ord-can-1',
      'CANCELLED',
      'Customer cancelled before packing',
      managerActor
    );
    expect(cancelled.status).toBe('CANCELLED');
    expect(reservedQtyAfter).toBe(0);
  });

  it('generates valid GST Invoice PDF and 4x6 Shipping Label PDF buffers', async () => {
    const invoicePdf = await generateGstInvoicePdf({
      invoiceNumber: 'INV-NND01-0001',
      orderNumber: 'GSO-0001',
      issuedAt: new Date(),
      branchName: 'GiftSolutionOnline Nanded',
      branchAddress: 'Vazirabad, Nanded, MH 431601',
      customerName: 'Priya Sharma',
      items: [
        {
          name: 'Teddy Bear',
          hsn: '9503',
          qty: 1,
          unitPrice: 500,
          taxable: 446.43,
          cgst: 26.79,
          sgst: 26.78,
          igst: 0,
          total: 500,
        },
      ],
      subtotal: 500,
      discountTotal: 0,
      cgstTotal: 26.79,
      sgstTotal: 26.78,
      igstTotal: 0,
      grandTotal: 500,
      qrPayload: 'GSO|INV-NND01-0001|500',
    });

    const labelPdf = await generateShippingLabelPdf({
      orderNumber: 'GSO-0001',
      awbCode: 'AWB1234567890',
      courierName: 'Delhivery',
      recipientName: 'Priya Sharma',
      phone: '+919876543210',
      address: 'MG Road, Pune, Maharashtra',
      pincode: '411001',
      hasGiftWrap: true,
    });

    expect(invoicePdf.subarray(0, 4).toString('ascii')).toBe('%PDF');
    expect(labelPdf.subarray(0, 4).toString('ascii')).toBe('%PDF');
  });
});
