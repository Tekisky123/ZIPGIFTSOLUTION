import { prisma, Prisma, type Coupon } from '@gso/database';
import { AppError, ErrorCodes } from '@gso/shared';
import type { CreateCouponInput, UpdateCouponInput } from '@gso/validations';
import { ResponseCache } from '../../config/cache.js';
import { AuditService } from '../audit/audit.service.js';

const DEFAULT_SPINNER_COUPONS: Array<{
  code: string;
  title: string;
  discountType: 'PERCENT' | 'FLAT' | 'FREE_GIFT_WRAP';
  discountValue: number;
  minOrderAmount: number;
  maxDiscountAmount: number | null;
  spinWeight: number;
}> = [
  {
    code: 'FREEWRAP',
    title: 'Free ₹49 Gift Wrap',
    discountType: 'FREE_GIFT_WRAP',
    discountValue: 49,
    minOrderAmount: 299,
    maxDiscountAmount: 199,
    spinWeight: 25,
  },
  {
    code: 'GIFT5',
    title: '5% OFF Gift Order',
    discountType: 'PERCENT',
    discountValue: 5,
    minOrderAmount: 499,
    maxDiscountAmount: 200,
    spinWeight: 25,
  },
  {
    code: 'SURPRISE50',
    title: 'Flat ₹50 OFF',
    discountType: 'FLAT',
    discountValue: 50,
    minOrderAmount: 399,
    maxDiscountAmount: null,
    spinWeight: 25,
  },
  {
    code: 'SAVE100',
    title: 'Flat ₹100 OFF',
    discountType: 'FLAT',
    discountValue: 100,
    minOrderAmount: 999,
    maxDiscountAmount: null,
    spinWeight: 20,
  },
  {
    code: 'HAMPER10',
    title: '10% OFF Combos',
    discountType: 'PERCENT',
    discountValue: 10,
    minOrderAmount: 1199,
    maxDiscountAmount: 300,
    spinWeight: 10,
  },
  {
    code: 'FESTIVE150',
    title: '₹150 Festive Saver',
    discountType: 'FLAT',
    discountValue: 150,
    minOrderAmount: 1499,
    maxDiscountAmount: null,
    spinWeight: 12,
  },
];

async function ensureDefaultCouponsSeeded() {
  const count = await prisma.coupon.count();
  if (count > 0) return;

  await prisma.coupon.createMany({
    data: DEFAULT_SPINNER_COUPONS.map((c) => ({
      code: c.code,
      title: c.title,
      discountType: c.discountType,
      discountValue: new Prisma.Decimal(c.discountValue),
      minOrderAmount: new Prisma.Decimal(c.minOrderAmount),
      maxDiscountAmount:
        c.maxDiscountAmount !== null ? new Prisma.Decimal(c.maxDiscountAmount) : null,
      spinWeight: c.spinWeight,
      showOnSpinner: true,
      isActive: true,
    })),
    skipDuplicates: true,
  });
}

function serializeCoupon(c: Coupon) {
  return {
    id: c.id,
    code: c.code,
    title: c.title,
    discountType: c.discountType,
    discountValue: Number(c.discountValue),
    minOrderAmount: Number(c.minOrderAmount),
    maxDiscountAmount: c.maxDiscountAmount ? Number(c.maxDiscountAmount) : null,
    spinWeight: c.spinWeight,
    showOnSpinner: c.showOnSpinner,
    usedCount: c.usedCount,
    maxUses: c.maxUses,
    isActive: c.isActive,
  };
}

export const OffersService = {
  async getPublicWheelSlices() {
    return ResponseCache.getOrSet('offers:wheel', 60_000, async () => {
      await ensureDefaultCouponsSeeded();
      const rows = await prisma.coupon.findMany({
        where: { isActive: true, showOnSpinner: true },
        orderBy: [{ createdAt: 'asc' }],
      });
      return rows.map((c) => ({
        id: c.id,
        code: c.code,
        title: c.title,
        discountType: c.discountType,
        discountValue: Number(c.discountValue),
        minOrderAmount: Number(c.minOrderAmount),
        maxDiscountAmount: c.maxDiscountAmount ? Number(c.maxDiscountAmount) : null,
      }));
    });
  },

  async spinWheel(params: { sessionKey: string; userId?: string }) {
    await ensureDefaultCouponsSeeded();
    const slices = await prisma.coupon.findMany({
      where: { isActive: true, showOnSpinner: true },
      orderBy: [{ createdAt: 'asc' }],
    });
    if (slices.length === 0) {
      throw new AppError('Offer wheel is currently paused by store admin.', 400, ErrorCodes.VALIDATION_ERROR);
    }

    let customerId: string | undefined;
    if (params.userId) {
      const cust = await prisma.customerProfile.findUnique({ where: { userId: params.userId } });
      customerId = cust?.id;
    }

    const since = new Date(Date.now() - 24 * 60 * 60 * 1000);
    const existingClaim = await prisma.spinOfferClaim.findFirst({
      where: {
        claimedAt: { gte: since },
        OR: [
          { sessionKey: params.sessionKey },
          ...(customerId ? [{ customerId }] : []),
        ],
      },
      include: { coupon: true },
      orderBy: { claimedAt: 'desc' },
    });

    if (existingClaim) {
      const idx = Math.max(
        0,
        slices.findIndex((s) => s.id === existingClaim.couponId),
      );
      return {
        alreadyClaimed: true,
        wonIndex: idx,
        coupon: serializeCoupon(existingClaim.coupon),
      };
    }

    const totalWeight = slices.reduce((sum, s) => sum + Math.max(1, s.spinWeight), 0);
    let roll = Math.random() * totalWeight;
    let wonIndex = 0;
    for (let i = 0; i < slices.length; i++) {
      roll -= Math.max(1, slices[i]!.spinWeight);
      if (roll <= 0) {
        wonIndex = i;
        break;
      }
    }

    const wonCoupon = slices[wonIndex]!;
    await prisma.spinOfferClaim.create({
      data: {
        couponId: wonCoupon.id,
        customerId: customerId ?? null,
        sessionKey: params.sessionKey,
      },
    });

    return {
      alreadyClaimed: false,
      wonIndex,
      coupon: serializeCoupon(wonCoupon),
    };
  },

  async evaluateCouponDiscount(
    db: Prisma.TransactionClient | typeof prisma,
    params: { couponCode: string; subtotal: number; giftWrapTotal: number },
  ) {
    const cleanCode = params.couponCode.trim().toUpperCase();
    const coupon = await db.coupon.findUnique({ where: { code: cleanCode } });
    if (!coupon || !coupon.isActive) {
      throw new AppError(`Coupon "${cleanCode}" is invalid or inactive.`, 400, ErrorCodes.VALIDATION_ERROR);
    }

    const now = new Date();
    if (coupon.validFrom && now < coupon.validFrom) {
      throw new AppError(`Coupon "${cleanCode}" is not active yet.`, 400, ErrorCodes.VALIDATION_ERROR);
    }
    if (coupon.validUntil && now > coupon.validUntil) {
      throw new AppError(`Coupon "${cleanCode}" has expired.`, 400, ErrorCodes.VALIDATION_ERROR);
    }
    if (coupon.maxUses !== null && coupon.usedCount >= coupon.maxUses) {
      throw new AppError(`Coupon "${cleanCode}" has reached its usage limit.`, 400, ErrorCodes.VALIDATION_ERROR);
    }

    const minOrder = Number(coupon.minOrderAmount);
    if (params.subtotal < minOrder) {
      throw new AppError(
        `Add ₹${(minOrder - params.subtotal).toFixed(0)} more to unlock ${coupon.code} (min. order ₹${minOrder}).`,
        400,
        ErrorCodes.VALIDATION_ERROR,
      );
    }

    let discountAmount = 0;
    if (coupon.discountType === 'FREE_GIFT_WRAP') {
      discountAmount = Number(params.giftWrapTotal.toFixed(2));
    } else if (coupon.discountType === 'FLAT') {
      discountAmount = Number(Math.min(params.subtotal, Number(coupon.discountValue)).toFixed(2));
    } else if (coupon.discountType === 'PERCENT') {
      const pctDiscount = (params.subtotal * Number(coupon.discountValue)) / 100;
      const capped = coupon.maxDiscountAmount
        ? Math.min(pctDiscount, Number(coupon.maxDiscountAmount))
        : pctDiscount;
      discountAmount = Number(Math.min(params.subtotal, capped).toFixed(2));
    }

    return {
      coupon: serializeCoupon(coupon),
      discountAmount,
      note:
        coupon.discountType === 'FREE_GIFT_WRAP' && params.giftWrapTotal <= 0
          ? 'Gift Wrap is free with this code — enable Gift Wrapping in Cart to save ₹49!'
          : `${coupon.title} applied (-₹${discountAmount})`,
    };
  },

  async listAdminCoupons() {
    await ensureDefaultCouponsSeeded();
    const rows = await prisma.coupon.findMany({
      orderBy: [{ showOnSpinner: 'desc' }, { createdAt: 'desc' }],
    });
    return rows.map(serializeCoupon);
  },

  async createCoupon(input: CreateCouponInput, actorUserId: string, ip?: string | null) {
    const code = input.code.trim().toUpperCase();
    const exists = await prisma.coupon.findUnique({ where: { code } });
    if (exists) {
      throw new AppError(`Coupon code "${code}" already exists`, 409, ErrorCodes.CONFLICT);
    }

    const created = await prisma.coupon.create({
      data: {
        code,
        title: input.title.trim(),
        discountType: input.discountType,
        discountValue: new Prisma.Decimal(input.discountValue),
        minOrderAmount: new Prisma.Decimal(input.minOrderAmount),
        maxDiscountAmount:
          input.maxDiscountAmount !== undefined && input.maxDiscountAmount !== null
            ? new Prisma.Decimal(input.maxDiscountAmount)
            : null,
        spinWeight: input.spinWeight,
        showOnSpinner: input.showOnSpinner,
        maxUses: input.maxUses ?? null,
        isActive: input.isActive,
      },
    });

    await AuditService.record({
      actorUserId,
      action: 'COUPON_CREATED',
      entityType: 'Coupon',
      entityId: created.id,
      afterState: serializeCoupon(created),
      ipAddress: ip,
    });
    ResponseCache.invalidatePrefix('offers:');
    ResponseCache.invalidatePrefix('pos:catalog:');

    return serializeCoupon(created);
  },

  async updateCoupon(id: string, input: UpdateCouponInput, actorUserId: string, ip?: string | null) {
    const existing = await prisma.coupon.findUnique({ where: { id } });
    if (!existing) {
      throw new AppError('Coupon not found', 404, ErrorCodes.NOT_FOUND);
    }

    const updated = await prisma.coupon.update({
      where: { id },
      data: {
        ...(input.title !== undefined ? { title: input.title.trim() } : {}),
        ...(input.discountType !== undefined ? { discountType: input.discountType } : {}),
        ...(input.discountValue !== undefined
          ? { discountValue: new Prisma.Decimal(input.discountValue) }
          : {}),
        ...(input.minOrderAmount !== undefined
          ? { minOrderAmount: new Prisma.Decimal(input.minOrderAmount) }
          : {}),
        ...(input.maxDiscountAmount !== undefined
          ? {
              maxDiscountAmount:
                input.maxDiscountAmount === null
                  ? null
                  : new Prisma.Decimal(input.maxDiscountAmount),
            }
          : {}),
        ...(input.spinWeight !== undefined ? { spinWeight: input.spinWeight } : {}),
        ...(input.showOnSpinner !== undefined ? { showOnSpinner: input.showOnSpinner } : {}),
        ...(input.maxUses !== undefined ? { maxUses: input.maxUses } : {}),
        ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
      },
    });

    await AuditService.record({
      actorUserId,
      action: 'COUPON_UPDATED',
      entityType: 'Coupon',
      entityId: id,
      beforeState: serializeCoupon(existing),
      afterState: serializeCoupon(updated),
      ipAddress: ip,
    });
    ResponseCache.invalidatePrefix('offers:');
    ResponseCache.invalidatePrefix('pos:catalog:');

    return serializeCoupon(updated);
  },
};
