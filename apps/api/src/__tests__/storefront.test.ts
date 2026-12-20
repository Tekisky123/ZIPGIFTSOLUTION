import { beforeEach, describe, expect, it, vi } from 'vitest';
import { prisma, Prisma } from '@gso/database';
import { StorefrontService } from '../modules/storefront/storefront.service.js';

describe('Phase 7: Customer Storefront Checkout Auth, Personalisation & Stock Reservation', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('blocks unauthenticated checkout unless signed in or registered', async () => {
    await expect(
      StorefrontService.checkout({
        idempotencyKey: 'guest-checkout-blocked-1',
        guestEmail: 'buyer@example.com',
        guestPhone: '+919876543210',
        paymentMode: 'ONLINE',
        shippingAddress: {
          label: 'Home',
          recipientName: 'Aarav Kulkarni',
          phone: '+919876543210',
          line1: '12 MG Road',
          city: 'Bengaluru',
          state: 'Karnataka',
          stateCode: '29',
          pincode: '560001',
          isDefault: false,
        },
        items: [{ variantId: 'var-frame-1', quantity: 1, giftWrapRequired: false }],
      })
    ).rejects.toMatchObject({ statusCode: 401 });
  });

  it('reserves inventory, computes inter-state IGST & gift wrap fee on authenticated checkout', async () => {
    vi.spyOn(prisma.order, 'findUnique').mockResolvedValueOnce(null);
    vi.spyOn(prisma.customerAddress, 'findMany').mockResolvedValueOnce([
      { line1: '12 MG Road', pincode: '560001' },
    ] as never);
    vi.spyOn(prisma.customerProfile, 'findUnique').mockResolvedValueOnce({
      id: 'cust-prof-1',
      userId: 'user-cust-1',
      phone: '+919876543210',
      user: { email: 'buyer@example.com' },
    } as never);
    vi.spyOn(prisma.branch, 'findFirst').mockResolvedValueOnce({
      id: 'branch-nnd',
      stateCode: '27', // Maharashtra
      warehouses: [{ id: 'wh-nnd' }],
    } as never);
    vi.spyOn(prisma.productVariant, 'findMany').mockResolvedValueOnce([
      {
        id: 'var-frame-1',
        sku: 'FRM-CUST-01',
        variantName: '8x12 Wood',
        mrp: new Prisma.Decimal(1200),
        sellingPrice: new Prisma.Decimal(1000),
        discountPrice: null,
        product: {
          name: 'Personalised Photo Frame',
          isTaxInclusive: false,
          customizationConfig: { giftWrapFee: 50 },
          gstSlab: { hsnCode: '4414', ratePercent: new Prisma.Decimal(18) },
        },
      },
    ] as never);

    let reservedQty = 0;
    let createdOrderPayload: Record<string, unknown> | null = null;
    let createdItemPayload: Record<string, unknown> | null = null;

    vi.spyOn(prisma, '$transaction').mockImplementation(async (fn: unknown) => {
      const tx = {
        order: {
          create: vi.fn().mockImplementation(async ({ data }: { data: Record<string, unknown> }) => {
            createdOrderPayload = data;
            return { id: 'ord-online-1', ...data };
          }),
          update: vi.fn().mockResolvedValue({}),
          findUniqueOrThrow: vi.fn().mockResolvedValue({
            id: 'ord-online-1',
            orderNumber: createdOrderPayload?.['orderNumber'],
            items: [createdItemPayload],
          }),
        },
        inventoryBalance: {
          findUnique: vi.fn().mockResolvedValue({
            id: 'bal-1',
            onHandQty: new Prisma.Decimal(5),
            reservedQty: new Prisma.Decimal(0),
            damagedQty: new Prisma.Decimal(0),
            availableQty: new Prisma.Decimal(5),
            avgLandedCost: new Prisma.Decimal(400),
            version: 1,
          }),
          findUniqueOrThrow: vi.fn().mockResolvedValue({
            id: 'bal-1',
            onHandQty: new Prisma.Decimal(5),
            reservedQty: new Prisma.Decimal(0),
            damagedQty: new Prisma.Decimal(0),
            availableQty: new Prisma.Decimal(5),
            avgLandedCost: new Prisma.Decimal(400),
            version: 1,
          }),
          update: vi.fn().mockImplementation(async ({ data }: { data: { reservedQty: Prisma.Decimal } }) => {
            reservedQty = Number(data.reservedQty);
            return { id: 'bal-1', ...data };
          }),
        },
        stockTransaction: { create: vi.fn().mockResolvedValue({}) },
        orderItem: {
          create: vi.fn().mockImplementation(async ({ data }: { data: Record<string, unknown> }) => {
            createdItemPayload = data;
            return data;
          }),
        },
        orderStatusHistory: { create: vi.fn().mockResolvedValue({}) },
      };
      return (fn as (t: typeof tx) => Promise<unknown>)(tx);
    });

    await StorefrontService.checkout(
      {
        idempotencyKey: 'auth-checkout-uuid-1234',
        guestEmail: 'buyer@example.com',
        guestPhone: '+919876543210',
        paymentMode: 'ONLINE',
        scheduledDeliveryDate: new Date('2026-12-20'),
        shippingAddress: {
          label: 'Home',
          recipientName: 'Aarav Kulkarni',
          phone: '+919876543210',
          line1: '12 MG Road',
          city: 'Bengaluru',
          state: 'Karnataka',
          stateCode: '29', // Inter-state -> IGST!
          pincode: '560001',
          isDefault: false,
        },
        items: [
          {
            variantId: 'var-frame-1',
            quantity: 1,
            giftMessage: 'Happy Anniversary!',
            customNameText: 'Aarav & Meera',
            giftWrapRequired: true,
          },
        ],
      },
      'user-cust-1'
    );

    expect(reservedQty).toBe(1);
    expect(Number(createdOrderPayload?.['igstTotal'])).toBe(180);
    expect(Number(createdOrderPayload?.['cgstTotal'])).toBe(0);
    expect(Number(createdOrderPayload?.['giftWrapTotal'])).toBe(50);
    // 1000 + 180 IGST + 50 giftWrap = 1230 (>= 999 free shipping)
    expect(Number(createdOrderPayload?.['grandTotal'])).toBe(1230);
    expect(createdItemPayload?.['giftMessage']).toBe('Happy Anniversary!');
    expect(createdItemPayload?.['customNameText']).toBe('Aarav & Meera');
  });
});
