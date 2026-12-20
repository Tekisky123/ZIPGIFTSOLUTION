import { z } from 'zod';
import { indianPhoneSchema, indianPincodeSchema, uuidSchema } from './common.js';

export const cartItemInputSchema = z.object({
  variantId: uuidSchema,
  quantity: z.coerce.number().int().min(1).max(50),
  giftMessage: z.string().trim().max(500).optional(),
  customNameText: z.string().trim().max(120).optional(),
  customPhotoUrl: z.string().url().optional(),
  giftWrapRequired: z.boolean().default(false),
});

export const customerAddressInputSchema = z.object({
  label: z.string().trim().min(1).max(40).default('Home'),
  recipientName: z.string().trim().min(2).max(120),
  phone: indianPhoneSchema,
  line1: z.string().trim().min(3).max(255),
  line2: z.string().trim().max(255).optional(),
  city: z.string().trim().min(2).max(80),
  state: z.string().trim().min(2).max(80),
  stateCode: z.string().trim().length(2),
  pincode: indianPincodeSchema,
  isDefault: z.boolean().default(false),
});

export const reminderEventInputSchema = z.object({
  eventType: z.enum(['BIRTHDAY', 'ANNIVERSARY', 'OTHER']),
  personName: z.string().trim().min(2).max(100),
  eventDate: z.coerce.date(),
  remindDaysBefore: z.coerce.number().int().min(1).max(30).default(3),
});

export const onlineCheckoutSchema = z.object({
  idempotencyKey: z.string().trim().min(8).max(100),
  guestEmail: z.string().trim().email().optional(),
  guestPhone: indianPhoneSchema.optional(),
  shippingAddress: customerAddressInputSchema,
  paymentMode: z.enum(['ONLINE', 'COD']).default('ONLINE'),
  couponCode: z.string().trim().toUpperCase().max(40).optional(),
  scheduledDeliveryDate: z.coerce.date().optional(),
  notes: z.string().trim().max(300).optional(),
  items: z.array(cartItemInputSchema).min(1),
});

export const uploadCustomQuoteImageSchema = z.object({
  dataUrl: z
    .string()
    .trim()
    .regex(/^data:image\/(?:jpeg|jpg|png|webp);base64,/i, 'Must be a valid JPG, PNG, or WebP image'),
});

export const createCustomQuoteSchema = z.object({
  recipientType: z.string().trim().min(2).max(120),
  contactPhone: indianPhoneSchema,
  deliveryAddress: z.string().trim().min(5, 'Please enter your delivery address').max(400),
  targetDeliveryDate: z.coerce.date().optional(),
  referenceImageUrls: z.array(z.string().trim().url()).max(5).default([]),
  instagramUrl: z
    .string()
    .trim()
    .url('Please enter a valid Instagram / video reference link')
    .max(500)
    .optional(),
  selectedItems: z
    .array(
      z.object({
        variantId: uuidSchema,
        productName: z.string().trim().min(1).max(200),
        quantity: z.coerce.number().int().min(1).max(20),
        unitPrice: z.coerce.number().nonnegative(),
      })
    )
    .optional(),
  customerNotes: z.string().trim().max(1000).optional(),
});

export const approveCustomQuoteSchema = z.object({
  approvedAmount: z.coerce.number().positive('Approved amount must be greater than 0').max(1000000),
  adminEstimateNote: z.string().trim().max(500).optional(),
});

export const confirmCustomQuoteOrderSchema = z.object({
  paymentMode: z.enum(['ONLINE', 'COD']).default('ONLINE'),
  shippingAddress: customerAddressInputSchema,
});

export const spinWheelSchema = z.object({
  sessionKey: z.string().trim().min(4).max(120),
});

export const validateCouponSchema = z.object({
  couponCode: z.string().trim().toUpperCase().min(2).max(40),
  subtotal: z.coerce.number().nonnegative(),
  giftWrapTotal: z.coerce.number().nonnegative().default(0),
});

export const createCouponSchema = z.object({
  code: z.string().trim().toUpperCase().min(3).max(40),
  title: z.string().trim().min(3).max(120),
  discountType: z.enum(['PERCENT', 'FLAT', 'FREE_GIFT_WRAP']),
  discountValue: z.coerce.number().min(0).max(50000),
  minOrderAmount: z.coerce.number().min(0).default(0),
  maxDiscountAmount: z.coerce.number().positive().nullable().optional(),
  spinWeight: z.coerce.number().int().min(1).max(100).default(10),
  showOnSpinner: z.boolean().default(true),
  maxUses: z.coerce.number().int().positive().nullable().optional(),
  isActive: z.boolean().default(true),
});

export const updateCouponSchema = createCouponSchema.partial();

export const updateCustomerProfileSchema = z.object({
  fullName: z.string().trim().min(2, 'Full name is required').max(120),
});

export const upsertProductReviewSchema = z.object({
  productId: uuidSchema,
  rating: z.coerce.number().int().min(1).max(5),
  title: z.string().trim().max(120).optional(),
  comment: z.string().trim().min(3, 'Please write a short review').max(1000),
});

export const giftFinderInputSchema = z
  .object({
    recipient: z.string().trim().min(2, 'Please choose or enter a recipient').max(60),
    occasion: z.string().trim().min(2, 'Please choose or enter an occasion').max(60),
    minBudget: z.coerce.number().min(0).max(500000).optional(),
    maxBudget: z.coerce.number().min(0).max(500000).optional(),
    preferences: z.string().trim().max(300).optional(),
    styleTags: z.array(z.string().trim().max(40)).max(8).default([]),
  })
  .refine(
    (d) =>
      d.minBudget === undefined ||
      d.maxBudget === undefined ||
      d.maxBudget >= d.minBudget,
    {
      message: 'Maximum budget must be greater than or equal to minimum budget',
      path: ['maxBudget'],
    },
  );

export const comboBuilderInputSchema = z.object({
  recipient: z.string().trim().min(2, 'Please choose a recipient').max(60),
  occasion: z.string().trim().min(2, 'Please choose an occasion').max(60),
  budget: z.coerce
    .number()
    .positive('Please enter a gift budget greater than ₹0')
    .max(500000),
  variationSeed: z.coerce.number().int().min(0).max(10000).default(0),
});

export type CartItemInput = z.infer<typeof cartItemInputSchema>;
export type CustomerAddressInput = z.infer<typeof customerAddressInputSchema>;
export type ReminderEventInput = z.infer<typeof reminderEventInputSchema>;
export type OnlineCheckoutInput = z.infer<typeof onlineCheckoutSchema>;
export type CreateCustomQuoteInput = z.infer<typeof createCustomQuoteSchema>;
export type ApproveCustomQuoteInput = z.infer<typeof approveCustomQuoteSchema>;
export type ConfirmCustomQuoteOrderInput = z.infer<typeof confirmCustomQuoteOrderSchema>;
export type CreateCouponInput = z.infer<typeof createCouponSchema>;
export type UpdateCouponInput = z.infer<typeof updateCouponSchema>;
export type UpdateCustomerProfileInput = z.infer<typeof updateCustomerProfileSchema>;
export type UpsertProductReviewInput = z.infer<typeof upsertProductReviewSchema>;
export type GiftFinderInput = z.infer<typeof giftFinderInputSchema>;
export type ComboBuilderInput = z.infer<typeof comboBuilderInputSchema>;
