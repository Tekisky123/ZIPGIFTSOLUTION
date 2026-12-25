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

  it('paginates customer orders in descending order with cursor & hasMore metadata', async () => {
    vi.spyOn(prisma.customerProfile, 'findUnique').mockResolvedValueOnce({
      id: 'cust-prof-1',
    } as never);
    vi.spyOn(prisma.order, 'count').mockResolvedValueOnce(12);
    const mockOrders = Array.from({ length: 11 }, (_, idx) => ({
      id: `00000000-0000-4000-8000-${String(idx + 1).padStart(12, '0')}`,
      orderNumber: `GSO-PAGE-${idx + 1}`,
      status: 'ORDER_CONFIRMED',
      grandTotal: '999.00',
      createdAt: new Date(Date.UTC(2027, 0, 20 - idx)),
      items: [],
      statusHistory: [],
      shipments: [],
      invoice: null,
    }));
    const findManySpy = vi
      .spyOn(prisma.order, 'findMany')
      .mockResolvedValueOnce(mockOrders as never);

    const result = await StorefrontService.listCustomerOrdersPaginated('user-cust-1', {
      limit: 10,
    });

    expect(findManySpy).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { customerId: 'cust-prof-1', channel: 'ONLINE' },
        take: 11,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      }),
    );
    expect(result.items).toHaveLength(10);
    expect(result.meta.hasMore).toBe(true);
    expect(result.meta.nextCursor).toBe('00000000-0000-4000-8000-000000000010');
    expect(result.meta.total).toBe(12);
    expect(result.meta.totalPages).toBe(2);
  });

  it('continues cleanly from cursor and reports hasMore=false on last page', async () => {
    vi.spyOn(prisma.customerProfile, 'findUnique').mockResolvedValueOnce({
      id: 'cust-prof-1',
    } as never);
    vi.spyOn(prisma.order, 'count').mockResolvedValueOnce(12);
    const remaining = [
      { id: '00000000-0000-4000-8000-000000000011', orderNumber: 'GSO-PAGE-11', items: [] },
      { id: '00000000-0000-4000-8000-000000000012', orderNumber: 'GSO-PAGE-12', items: [] },
    ];
    const findManySpy = vi
      .spyOn(prisma.order, 'findMany')
      .mockResolvedValueOnce(remaining as never);

    const cursorId = '00000000-0000-4000-8000-000000000010';
    const result = await StorefrontService.listCustomerOrdersPaginated('user-cust-1', {
      limit: 10,
      cursor: cursorId,
    });

    expect(findManySpy).toHaveBeenCalledWith(
      expect.objectContaining({
        take: 11,
        cursor: { id: cursorId },
        skip: 1,
      }),
    );
    expect(result.items).toHaveLength(2);
    expect(result.meta.hasMore).toBe(false);
    expect(result.meta.nextCursor).toBeNull();
  });
});
