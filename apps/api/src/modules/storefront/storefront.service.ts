import { prisma, Prisma } from '@gso/database';
import { AppError, calculateGstLine, ErrorCodes } from '@gso/shared';
import type {
  CartItemInput,
  CustomerAddressInput,
  OnlineCheckoutInput,
  ReminderEventInput,
  UpdateCustomerProfileInput,
  UpsertProductReviewInput,
} from '@gso/validations';
import { ResponseCache } from '../../config/cache.js';
import { InventoryLedgerService } from '../inventory/inventory.ledger.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import { OffersService } from '../offers/offers.service.js';

const DEFAULT_GIFT_WRAP_FEE = 49;

export const StorefrontService = {
  async getProductBySlug(slug: string) {
    return ResponseCache.getOrSet(`storefront:slug:${slug}`, 20_000, async () => {
      const product = await prisma.product.findUnique({
        where: { slug },
        include: {
          category: true,
          brand: true,
          gstSlab: true,
          images: { orderBy: { sortOrder: 'asc' } },
          variants: {
            where: { deletedAt: null, isActive: true },
            include: {
              inventoryBalances: {
                where: {
                  branch: { isDefault: true, isActive: true, deletedAt: null },
                  warehouse: { isDamagedBin: false, isActive: true },
                },
                select: { availableQty: true },
              },
            },
          },
        },
      });
      if (!product || product.deletedAt || product.status !== 'ACTIVE') {
        throw new AppError('Product not found', 404, ErrorCodes.NOT_FOUND);
      }

      const [recommendations, reviews] = await Promise.all([
        prisma.product.findMany({
          where: {
            deletedAt: null,
            status: 'ACTIVE',
            categoryId: product.categoryId,
            id: { not: product.id },
          },
          include: {
            images: { take: 1, orderBy: { sortOrder: 'asc' } },
            variants: { where: { deletedAt: null, isActive: true }, take: 1 },
          },
          take: 4,
        }),
        prisma.productReview.findMany({
          where: { productId: product.id },
          include: { customer: { select: { fullName: true } } },
          orderBy: { createdAt: 'desc' },
          take: 30,
        }),
      ]);
      const avgRating =
        reviews.length > 0
          ? Number((reviews.reduce((s, r) => s + r.rating, 0) / reviews.length).toFixed(1))
          : 0;

      return {
        product: {
          ...product,
          variants: product.variants.map((v) => ({
            ...v,
            availableQty: v.inventoryBalances.reduce((s, b) => s + Number(b.availableQty), 0),
          })),
        },
        recommendations,
        reviews: reviews.map((r) => ({
          id: r.id,
          rating: r.rating,
          title: r.title,
          comment: r.comment,
          isVerifiedPurchase: r.isVerifiedPurchase,
          authorName: r.customer.fullName,
          createdAt: r.createdAt,
        })),
        reviewSummary: {
          averageRating: avgRating,
          reviewCount: reviews.length,
        },
      };
    });
  },

  async checkAvailability(variantIds: string[]) {
    const branch = await prisma.branch.findFirst({
      where: { isDefault: true, isActive: true, deletedAt: null },
      select: { id: true },
    });
    const variants = await prisma.productVariant.findMany({
      where: { id: { in: Array.from(new Set(variantIds)) }, deletedAt: null, isActive: true },
      include: {
        product: { select: { name: true, status: true, deletedAt: true } },
        inventoryBalances: {
          where: {
            ...(branch ? { branchId: branch.id } : {}),
            warehouse: { isDamagedBin: false, isActive: true },
          },
          select: { availableQty: true },
        },
      },
    });
    return variants.map((v) => {
      const active = !v.product.deletedAt && v.product.status === 'ACTIVE';
      const availableQty = active
        ? v.inventoryBalances.reduce((sum, b) => sum + Number(b.availableQty), 0)
        : 0;
      return {
        variantId: v.id,
        productName: v.product.name,
        variantName: v.variantName,
        availableQty: Math.max(0, availableQty),
        isAvailable: active && availableQty > 0,
      };
    });
  },

  async getCustomerProfileId(userId: string): Promise<string> {
    const profile = await prisma.customerProfile.findUnique({ where: { userId } });
    if (!profile) {
      throw new AppError('Customer profile not found', 404, ErrorCodes.NOT_FOUND);
    }
    return profile.id;
  },

  async listWishlist(userId: string) {
    const customerId = await this.getCustomerProfileId(userId);
    return prisma.wishlistItem.findMany({
      where: { customerId },
      include: {
        variant: {
          include: {
            product: {
              include: { images: { take: 1, orderBy: { sortOrder: 'asc' } } },
            },
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });
  },

  async toggleWishlist(userId: string, variantId: string) {
    const customerId = await this.getCustomerProfileId(userId);
    const existing = await prisma.wishlistItem.findUnique({
      where: { customerId_variantId: { customerId, variantId } },
    });
    if (existing) {
      await prisma.wishlistItem.delete({ where: { id: existing.id } });
      return { added: false };
    }
    await prisma.wishlistItem.create({ data: { customerId, variantId } });
    return { added: true };
  },

  async listAddresses(userId: string) {
    const customerId = await this.getCustomerProfileId(userId);
    return prisma.customerAddress.findMany({
      where: { customerId },
      orderBy: [{ isDefault: 'desc' }, { createdAt: 'desc' }],
    });
  },

  async createAddress(userId: string, input: CustomerAddressInput) {
    const customerId = await this.getCustomerProfileId(userId);
    if (input.isDefault) {
      await prisma.customerAddress.updateMany({
        where: { customerId },
        data: { isDefault: false },
      });
    }
    return prisma.customerAddress.create({
      data: {
        customerId,
        ...input,
      },
    });
  },

  async setDefaultAddress(userId: string, addressId: string) {
    const customerId = await this.getCustomerProfileId(userId);
    const addr = await prisma.customerAddress.findFirst({
      where: { id: addressId, customerId },
    });
    if (!addr) {
      throw new AppError('Address not found', 404, ErrorCodes.NOT_FOUND);
    }
    await prisma.$transaction([
      prisma.customerAddress.updateMany({
        where: { customerId },
        data: { isDefault: false },
      }),
      prisma.customerAddress.update({
        where: { id: addressId },
        data: { isDefault: true },
      }),
    ]);
    return { updated: true };
  },

  async deleteAddress(userId: string, addressId: string) {
    const customerId = await this.getCustomerProfileId(userId);
    const addr = await prisma.customerAddress.findFirst({
      where: { id: addressId, customerId },
    });
    if (!addr) {
      throw new AppError('Address not found', 404, ErrorCodes.NOT_FOUND);
    }
    await prisma.customerAddress.delete({ where: { id: addressId } });
    if (addr.isDefault) {
      const next = await prisma.customerAddress.findFirst({
        where: { customerId },
        orderBy: { createdAt: 'desc' },
      });
      if (next) {
        await prisma.customerAddress.update({
          where: { id: next.id },
          data: { isDefault: true },
        });
      }
    }
    return { deleted: true };
  },

  async getProfile(userId: string) {
    const profile = await prisma.customerProfile.findUnique({
      where: { userId },
      include: {
        user: { select: { id: true, email: true, phone: true, fullName: true, createdAt: true } },
        _count: {
          select: {
            orders: true,
            addresses: true,
            reviews: true,
            reminders: true,
            wishlistItems: true,
          },
        },
      },
    });
    if (!profile || !profile.user) {
      throw new AppError('Customer profile not found', 404, ErrorCodes.NOT_FOUND);
    }

    const confirmedSum = await prisma.order.aggregate({
      where: {
        customerId: profile.id,
        status: { notIn: ['ORDER_PLACED', 'PAYMENT_VERIFICATION', 'CANCELLED'] },
      },
      _sum: { grandTotal: true },
    });
    const earnedPoints = Math.floor(Number(confirmedSum._sum.grandTotal ?? 0) / 100);
    const loyaltyPoints = Math.max(profile.loyaltyPoints, earnedPoints);
    if (earnedPoints > profile.loyaltyPoints) {
      await prisma.customerProfile
        .update({ where: { id: profile.id }, data: { loyaltyPoints: earnedPoints } })
        .catch(() => undefined);
    }

    return {
      id: profile.user.id,
      fullName: profile.user.fullName,
      email: profile.user.email,
      phone: profile.user.phone,
      loyaltyPoints,
      memberSince: profile.user.createdAt,
      counts: profile._count,
    };
  },

  async updateProfile(userId: string, input: UpdateCustomerProfileInput) {
    const updated = await prisma.$transaction(async (tx) => {
      const user = await tx.user.update({
        where: { id: userId },
        data: {
          fullName: input.fullName,
        },
        select: { id: true, email: true, phone: true, fullName: true, userType: true },
      });
      await tx.customerProfile.updateMany({
        where: { userId },
        data: {
          fullName: input.fullName,
        },
      });
      return user;
    });

    return updated;
  },

  async listCustomerReviews(userId: string) {
    const customerId = await this.getCustomerProfileId(userId);
    const [myReviews, orderedItems] = await Promise.all([
      prisma.productReview.findMany({
        where: { customerId },
        include: {
          product: {
            select: {
              id: true,
              name: true,
              slug: true,
              images: { take: 1, orderBy: { sortOrder: 'asc' } },
            },
          },
        },
        orderBy: { updatedAt: 'desc' },
      }),
      prisma.orderItem.findMany({
        where: {
          order: { customerId, status: { not: 'CANCELLED' } },
        },
        select: {
          variant: {
            select: {
              product: {
                select: {
                  id: true,
                  name: true,
                  slug: true,
                  images: { take: 1, orderBy: { sortOrder: 'asc' } },
                },
              },
            },
          },
        },
        orderBy: { order: { createdAt: 'desc' } },
      }),
    ]);

    const reviewedProductIds = new Set(myReviews.map((r) => r.productId));
    const pendingMap = new Map<
      string,
      { id: string; name: string; slug: string; imageUrl: string | null }
    >();
    for (const item of orderedItems) {
      const prod = item.variant?.product;
      if (prod && !reviewedProductIds.has(prod.id) && !pendingMap.has(prod.id)) {
        pendingMap.set(prod.id, {
          id: prod.id,
          name: prod.name,
          slug: prod.slug,
          imageUrl: prod.images[0]?.url ?? null,
        });
      }
    }

    return {
      reviews: myReviews.map((r) => ({
        id: r.id,
        productId: r.productId,
        productName: r.product.name,
        productSlug: r.product.slug,
        productImage: r.product.images[0]?.url ?? null,
        rating: r.rating,
        title: r.title,
        comment: r.comment,
        isVerifiedPurchase: r.isVerifiedPurchase,
        createdAt: r.createdAt,
        updatedAt: r.updatedAt,
      })),
      pendingProducts: Array.from(pendingMap.values()),
    };
  },

  async upsertReview(userId: string, input: UpsertProductReviewInput) {
    const customerId = await this.getCustomerProfileId(userId);
    const product = await prisma.product.findFirst({
      where: { id: input.productId, deletedAt: null },
      select: { id: true },
    });
    if (!product) {
      throw new AppError('Product not found', 404, ErrorCodes.NOT_FOUND);
    }

    const purchaseMatch = await prisma.orderItem.findFirst({
      where: {
        variant: { productId: input.productId },
        order: { customerId, status: { not: 'CANCELLED' } },
      },
      select: { id: true },
    });

    const saved = await prisma.productReview.upsert({
      where: {
        productId_customerId: { productId: input.productId, customerId },
      },
      create: {
        productId: input.productId,
        customerId,
        rating: input.rating,
        title: input.title?.trim() || null,
        comment: input.comment.trim(),
        isVerifiedPurchase: Boolean(purchaseMatch),
      },
      update: {
        rating: input.rating,
        title: input.title?.trim() || null,
        comment: input.comment.trim(),
        isVerifiedPurchase: Boolean(purchaseMatch),
      },
    });
    ResponseCache.invalidatePrefix('storefront:slug:');
    return saved;
  },

  async listReminders(userId: string) {
    const customerId = await this.getCustomerProfileId(userId);
    return prisma.reminderEvent.findMany({
      where: { customerId, isActive: true },
      orderBy: { eventDate: 'asc' },
    });
  },

  async createReminder(userId: string, input: ReminderEventInput) {
    const customerId = await this.getCustomerProfileId(userId);
    const normalizedName = input.personName.trim();
    const startOfDay = new Date(input.eventDate);
    startOfDay.setUTCHours(0, 0, 0, 0);
    const endOfDay = new Date(input.eventDate);
    endOfDay.setUTCHours(23, 59, 59, 999);

    const existing = await prisma.reminderEvent.findFirst({
      where: {
        customerId,
        isActive: true,
        eventType: input.eventType,
        personName: { equals: normalizedName, mode: 'insensitive' },
        eventDate: { gte: startOfDay, lte: endOfDay },
      },
    });
    if (existing) {
      throw new AppError(
        `A ${input.eventType.toLowerCase()} reminder for ${normalizedName} on this date already exists.`,
        409,
        ErrorCodes.CONFLICT
      );
    }

    return prisma.reminderEvent.create({
      data: {
        customerId,
        ...input,
        personName: normalizedName,
      },
    });
  },

  async deleteReminder(userId: string, reminderId: string) {
    const customerId = await this.getCustomerProfileId(userId);
    await prisma.reminderEvent.deleteMany({
      where: { id: reminderId, customerId },
    });
    return { deleted: true };
  },

  async addToCart(
    identity: { userId?: string; guestToken?: string },
    input: CartItemInput
  ) {
    const branch = await prisma.branch.findFirst({
      where: { isDefault: true, isActive: true },
    });
    if (!branch) {
      throw new AppError('No default fulfillment branch configured', 500, ErrorCodes.INTERNAL_ERROR);
    }

    const customerId = identity.userId
      ? await this.getCustomerProfileId(identity.userId)
      : null;

    if (!customerId && !identity.guestToken) {
      throw new AppError('Guest token or login required for cart', 400, ErrorCodes.VALIDATION_ERROR);
    }

    const expiresAt = new Date(Date.now() + 14 * 24 * 60 * 60 * 1000);
    let cart = await prisma.cart.findFirst({
      where: customerId ? { customerId } : { guestToken: identity.guestToken },
    });

    if (!cart) {
      cart = await prisma.cart.create({
        data: {
          customerId,
          guestToken: customerId ? null : identity.guestToken,
          branchId: branch.id,
          expiresAt,
        },
      });
    }

    await prisma.cartItem.create({
      data: {
        cartId: cart.id,
        variantId: input.variantId,
        quantity: input.quantity,
        giftMessage: input.giftMessage,
        customNameText: input.customNameText,
        customPhotoUrl: input.customPhotoUrl,
        giftWrapRequired: input.giftWrapRequired,
      },
    });

    return prisma.cart.findUniqueOrThrow({
      where: { id: cart.id },
      include: { items: { include: { variant: { include: { product: true } } } } },
    });
  },

  async checkout(input: OnlineCheckoutInput, userId?: string) {
    if (!userId) {
      throw new AppError(
        'Please sign in or register before placing an order',
        401,
        ErrorCodes.UNAUTHORIZED
      );
    }

    const existing = await prisma.order.findUnique({
      where: { idempotencyKey: input.idempotencyKey },
      include: { items: true, statusHistory: true },
    });
    if (existing) {
      return {
        ...existing,
        trackingUrl: NotificationsService.buildTrackingUrl(existing.orderNumber),
        notifications: await NotificationsService.listOrderLogs(existing.id).catch(() => []),
      };
    }

    const customer = await prisma.customerProfile.findUnique({
      where: { userId },
      include: { user: { select: { email: true } } },
    });
    if (!customer) {
      throw new AppError(
        'Registered customer profile required before placing an order',
        403,
        ErrorCodes.FORBIDDEN
      );
    }

    const branch = await prisma.branch.findFirst({
      where: { isDefault: true, isActive: true, deletedAt: null },
      include: {
        warehouses: {
          where: { isDamagedBin: false, isActive: true },
          orderBy: { isPrimaryForBranch: 'desc' },
        },
      },
    });
    if (!branch || !branch.warehouses[0]) {
      throw new AppError('Fulfillment branch/warehouse not configured', 500, ErrorCodes.INTERNAL_ERROR);
    }
    const defaultWarehouse = branch.warehouses[0];

    const customerId = customer.id;

    const variantIds = Array.from(new Set(input.items.map((i) => i.variantId)));
    const variants = await prisma.productVariant.findMany({
      where: { id: { in: variantIds }, deletedAt: null, isActive: true },
      include: { product: { include: { gstSlab: true } } },
    });
    const variantMap = new Map(variants.map((v) => [v.id, v]));

    let subtotal = 0;
    let giftWrapTotal = 0;
    let cgstTotal = 0;
    let sgstTotal = 0;
    let igstTotal = 0;
    let linesTotal = 0;

    const prepared = input.items.map((item) => {
      const variant = variantMap.get(item.variantId);
      if (!variant) {
        throw new AppError(`Product variant ${item.variantId} unavailable`, 404, ErrorCodes.NOT_FOUND);
      }

      const unitPrice = Number(variant.discountPrice ?? variant.sellingPrice);
      const gst = calculateGstLine({
        unitPrice,
        quantity: item.quantity,
        gstRatePercent: Number(variant.product.gstSlab.ratePercent),
        isTaxInclusive: variant.product.isTaxInclusive,
        originStateCode: branch.stateCode,
        destinationStateCode: input.shippingAddress.stateCode,
      });

      const cfg = variant.product.customizationConfig as { giftWrapFee?: number } | null;
      const wrapFee = item.giftWrapRequired
        ? (cfg?.giftWrapFee ?? DEFAULT_GIFT_WRAP_FEE) * item.quantity
        : 0;

      subtotal += gst.grossAmount;
      giftWrapTotal += wrapFee;
      cgstTotal += gst.cgstAmount;
      sgstTotal += gst.sgstAmount;
      igstTotal += gst.igstAmount;
      linesTotal += gst.lineTotal + wrapFee;

      return { item, variant, unitPrice, gst, wrapFee };
    });

    const shippingFee = linesTotal >= 999 ? 0 : 79;
    const orderNumber = `GSO-${Date.now().toString(36).toUpperCase()}`;

    const initialStatus =
      input.paymentMode === 'COD' ? 'ORDER_CONFIRMED' : 'PAYMENT_VERIFICATION';

    const order = await prisma.$transaction(async (tx) => {
      let discountTotal = 0;
      let appliedCouponId: string | null = null;
      let appliedCouponCode: string | null = null;

      if (input.couponCode) {
        const evalRes = await OffersService.evaluateCouponDiscount(tx, {
          couponCode: input.couponCode,
          subtotal,
          giftWrapTotal,
        });
        discountTotal = evalRes.discountAmount;
        appliedCouponId = evalRes.coupon.id;
        appliedCouponCode = evalRes.coupon.code;
      }

      const grandTotal = Number(Math.max(0, linesTotal + shippingFee - discountTotal).toFixed(2));

      const created = await tx.order.create({
        data: {
          orderNumber,
          channel: 'ONLINE',
          branchId: branch.id,
          warehouseId: defaultWarehouse.id,
          customerId,
          guestEmail: input.guestEmail ?? customer.user?.email ?? null,
          guestPhone: input.guestPhone ?? input.shippingAddress.phone ?? customer.phone,
          shippingAddress: input.shippingAddress as unknown as Prisma.InputJsonValue,
          status: initialStatus,
          paymentStatus: 'PENDING',
          paymentMode: input.paymentMode,
          scheduledDeliveryDate: input.scheduledDeliveryDate ?? null,
          subtotal: new Prisma.Decimal(subtotal.toFixed(2)),
          discountTotal: new Prisma.Decimal(discountTotal.toFixed(2)),
          couponCode: appliedCouponCode,
          giftWrapTotal: new Prisma.Decimal(giftWrapTotal.toFixed(2)),
          shippingFee: new Prisma.Decimal(shippingFee.toFixed(2)),
          cgstTotal: new Prisma.Decimal(cgstTotal.toFixed(2)),
          sgstTotal: new Prisma.Decimal(sgstTotal.toFixed(2)),
          igstTotal: new Prisma.Decimal(igstTotal.toFixed(2)),
          grandTotal: new Prisma.Decimal(grandTotal.toFixed(2)),
          idempotencyKey: input.idempotencyKey,
          notes: input.notes,
        },
      });

      if (appliedCouponId) {
        await tx.coupon.update({
          where: { id: appliedCouponId },
          data: { usedCount: { increment: 1 } },
        });
      }

      // Reserve inventory deterministically
      const sorted = [...prepared].sort((a, b) => a.variant.id.localeCompare(b.variant.id));
      let cogsTotal = 0;

      for (const line of sorted) {
        let targetWarehouseId = defaultWarehouse.id;
        if (branch.warehouses.length > 1) {
          for (const wh of branch.warehouses) {
            const bal = await tx.inventoryBalance.findUnique({
              where: {
                warehouseId_variantId: {
                  warehouseId: wh.id,
                  variantId: line.variant.id,
                },
              },
            });
            if (bal && Number(bal.availableQty) >= line.item.quantity) {
              targetWarehouseId = wh.id;
              break;
            }
          }
        }

        let movement;
        try {
          movement = await InventoryLedgerService.postMovement(tx, {
            branchId: branch.id,
            warehouseId: targetWarehouseId,
            variantId: line.variant.id,
            transactionType: 'SALE_RESERVE',
            onHandDelta: 0,
            reservedDelta: line.item.quantity,
            referenceType: 'ORDER',
            referenceId: created.id,
            referenceCode: orderNumber,
            notes: `Online order reservation ${orderNumber}`,
            createdByUserId: userId ?? null,
          });
        } catch (err) {
          if (err instanceof AppError && err.code === ErrorCodes.INSUFFICIENT_STOCK) {
            const match = err.message.match(/available:\s*([-\d.]+)/i);
            const avail = match ? match[1] : '0';
            throw new AppError(
              `"${line.variant.product.name} (${line.variant.variantName})" does not have enough stock (available: ${avail}, requested: ${line.item.quantity}). Please remove it or lower the quantity in your cart.`,
              409,
              ErrorCodes.INSUFFICIENT_STOCK
            );
          }
          throw err;
        }

        cogsTotal += movement.unitCostUsed * line.item.quantity;

        await tx.orderItem.create({
          data: {
            orderId: created.id,
            variantId: line.variant.id,
            skuSnapshot: line.variant.sku,
            productNameSnapshot: `${line.variant.product.name} (${line.variant.variantName})`,
            hsnSnapshot: line.variant.product.gstSlab.hsnCode,
            quantity: new Prisma.Decimal(line.item.quantity),
            unitMrp: line.variant.mrp,
            unitSellingPrice: new Prisma.Decimal(line.unitPrice.toFixed(2)),
            taxableAmount: new Prisma.Decimal(line.gst.taxableAmount.toFixed(2)),
            gstRate: line.variant.product.gstSlab.ratePercent,
            cgstAmount: new Prisma.Decimal(line.gst.cgstAmount.toFixed(2)),
            sgstAmount: new Prisma.Decimal(line.gst.sgstAmount.toFixed(2)),
            igstAmount: new Prisma.Decimal(line.gst.igstAmount.toFixed(2)),
            lineTotal: new Prisma.Decimal((line.gst.lineTotal + line.wrapFee).toFixed(2)),
            unitCogsSnapshot: new Prisma.Decimal(movement.unitCostUsed.toFixed(4)),
            giftMessage: line.item.giftMessage,
            customNameText: line.item.customNameText,
            customPhotoUrl: line.item.customPhotoUrl,
            giftWrapFee: new Prisma.Decimal(line.wrapFee.toFixed(2)),
          },
        });
      }

      await tx.order.update({
        where: { id: created.id },
        data: { cogsTotal: new Prisma.Decimal(cogsTotal.toFixed(2)) },
      });

      await tx.orderStatusHistory.create({
        data: {
          orderId: created.id,
          fromStatus: null,
          toStatus: initialStatus,
          note:
            input.paymentMode === 'COD'
              ? 'Cash on Delivery order confirmed'
              : 'Order placed, awaiting payment verification',
          changedByUserId: userId ?? null,
        },
      });

      return tx.order.findUniqueOrThrow({
        where: { id: created.id },
        include: { items: true, statusHistory: true },
      });
    });

    try {
      const existingAddresses = await prisma.customerAddress.findMany({
        where: { customerId },
        select: { id: true, line1: true, pincode: true },
      });
      const normalizedLine1 = input.shippingAddress.line1.trim().toLowerCase();
      const alreadySaved = existingAddresses.some(
        (addr) =>
          addr.line1.trim().toLowerCase() === normalizedLine1 &&
          addr.pincode === input.shippingAddress.pincode,
      );
      if (!alreadySaved) {
        await prisma.customerAddress.create({
          data: {
            customerId,
            label: input.shippingAddress.label || 'Home',
            recipientName: input.shippingAddress.recipientName,
            phone: input.shippingAddress.phone,
            line1: input.shippingAddress.line1,
            line2: input.shippingAddress.line2,
            city: input.shippingAddress.city,
            state: input.shippingAddress.state,
            stateCode: input.shippingAddress.stateCode,
            pincode: input.shippingAddress.pincode,
            isDefault: existingAddresses.length === 0,
          },
        });
      }
    } catch {
      // Best-effort address save; never block order confirmation
    }

    let notificationSummary: {
      trackingUrl: string;
      channels: Array<{ channel: string; status: string; messageText?: string | null }>;
    } | null = null;
    try {
      const event = initialStatus === 'ORDER_CONFIRMED' ? 'ORDER_CONFIRMED' : 'ORDER_PLACED';
      const sent = await NotificationsService.sendOrderEvent(order.id, event);
      if (sent) {
        notificationSummary = {
          trackingUrl: sent.trackingUrl,
          channels: sent.channels.map((c) => ({
            channel: c.channel,
            status: c.status,
            messageText: c.messageText ?? null,
          })),
        };
      }
    } catch {
      // Notification gateway errors must never fail a committed order
    }

    ResponseCache.invalidateCatalogAndInventory();

    return {
      ...order,
      trackingUrl:
        notificationSummary?.trackingUrl ?? NotificationsService.buildTrackingUrl(order.orderNumber),
      notifications: notificationSummary?.channels ?? [],
    };
  },

  async listCustomerOrders(userId: string) {
    const customerId = await this.getCustomerProfileId(userId);
    return prisma.order.findMany({
      where: { customerId, channel: 'ONLINE' },
      include: {
        items: {
          include: {
            variant: {
              select: {
                product: {
                  select: {
                    slug: true,
                    images: { take: 1, orderBy: { sortOrder: 'asc' }, select: { url: true } },
                  },
                },
              },
            },
          },
        },
        statusHistory: true,
        shipments: true,
        invoice: true,
      },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    });
  },

  async listCustomerOrdersPaginated(
    userId: string,
    params: { limit?: number; cursor?: string; page?: number },
  ) {
    const customerId = await this.getCustomerProfileId(userId);
    const takeLimit = Math.min(Math.max(params.limit ?? 10, 1), 50);
    const page = Math.max(params.page ?? 1, 1);

    const [total, rows] = await Promise.all([
      prisma.order.count({ where: { customerId, channel: 'ONLINE' } }),
      prisma.order.findMany({
        where: { customerId, channel: 'ONLINE' },
        take: takeLimit + 1,
        ...(params.cursor
          ? { cursor: { id: params.cursor }, skip: 1 }
          : page > 1
            ? { skip: (page - 1) * takeLimit }
            : {}),
        include: {
          items: {
            include: {
              variant: {
                select: {
                  product: {
                    select: {
                      slug: true,
                      images: { take: 1, orderBy: { sortOrder: 'asc' }, select: { url: true } },
                    },
                  },
                },
              },
            },
          },
          statusHistory: true,
          shipments: true,
          invoice: true,
        },
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      }),
    ]);

    const hasMore = rows.length > takeLimit;
    const items = hasMore ? rows.slice(0, takeLimit) : rows;
    const nextCursor = hasMore && items.length > 0 ? items[items.length - 1]!.id : null;

    return {
      items,
      meta: {
        page,
        limit: takeLimit,
        total,
        totalPages: Math.max(1, Math.ceil(total / takeLimit)),
        hasMore,
        nextCursor,
      },
    };
  },

  async trackOrder(orderNumber: string, phone?: string, viewerUserId?: string) {
    const order = await prisma.order.findUnique({
      where: { orderNumber },
      include: {
        customer: { select: { userId: true, fullName: true, phone: true } },
        items: {
          select: {
            skuSnapshot: true,
            productNameSnapshot: true,
            quantity: true,
            unitMrp: true,
            unitSellingPrice: true,
            discountAmount: true,
            cgstAmount: true,
            sgstAmount: true,
            igstAmount: true,
            lineTotal: true,
            giftWrapFee: true,
            giftMessage: true,
            customNameText: true,
            variant: {
              select: {
                product: {
                  select: {
                    slug: true,
                    images: { take: 1, orderBy: { sortOrder: 'asc' }, select: { url: true } },
                  },
                },
              },
            },
          },
        },
        invoice: { select: { invoiceNumber: true, issuedAt: true } },
        statusHistory: { orderBy: { createdAt: 'asc' } },
        shipments: { orderBy: { createdAt: 'desc' } },
      },
    });
    if (!order) {
      throw new AppError('Order not found', 404, ErrorCodes.NOT_FOUND);
    }

    const isOwner = Boolean(viewerUserId && order.customer?.userId === viewerUserId);
    if (!isOwner) {
      const cleanPhone = phone?.replace(/[^\d]/g, '').slice(-10) ?? '';
      if (cleanPhone.length < 10) {
        throw new AppError(
          'Please sign in or enter the 10-digit mobile number registered on this order',
          403,
          ErrorCodes.FORBIDDEN
        );
      }
      const orderPhones = [order.guestPhone, order.customer?.phone].filter(Boolean) as string[];
      const matchesPhone = orderPhones.some((p) => p.replace(/[^\d]/g, '').endsWith(cleanPhone));
      if (!matchesPhone) {
        throw new AppError('Phone number does not match this order', 403, ErrorCodes.FORBIDDEN);
      }
    }

    const notifications = await NotificationsService.listOrderLogs(order.id).catch(() => []);
    return {
      ...order,
      notifications,
    };
  },
};
