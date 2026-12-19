import { z } from 'zod';
import { indianPhoneSchema, moneyAmountSchema, uuidSchema } from './common.js';

export const openCashSessionSchema = z.object({
  registerId: uuidSchema,
  branchId: uuidSchema,
  openingFloat: moneyAmountSchema,
});

export const cashMovementSchema = z.object({
  type: z.enum(['CASH_IN', 'CASH_OUT', 'DROP']),
  amount: z.coerce.number().positive(),
  reason: z.string().trim().min(2).max(255),
});

export const closeCashSessionSchema = z.object({
  countedCash: moneyAmountSchema,
  notes: z.string().trim().max(500).optional(),
});

export const posPaymentPartSchema = z.object({
  method: z.enum(['CASH', 'UPI', 'CARD']),
  amount: z.coerce.number().positive(),
  reference: z.string().trim().max(100).optional(),
});

export const posCheckoutSchema = z.object({
  clientTxId: uuidSchema,
  branchId: uuidSchema,
  warehouseId: uuidSchema,
  cashSessionId: uuidSchema.nullable().optional(),
  customerPhone: indianPhoneSchema,
  customerName: z.string().trim().min(2, 'Customer name is required').max(120),
  customerAddress: z.string().trim().min(5, 'Customer address is required').max(400),
  couponCode: z.string().trim().max(40).optional(),
  orderDiscountAmount: moneyAmountSchema.default(0),
  allowNegativeStock: z.boolean().default(false),
  posOfflineCreatedAt: z.coerce.date().optional(),
  notes: z.string().trim().max(300).optional(),
  items: z
    .array(
      z.object({
        variantId: uuidSchema,
        quantity: z.coerce.number().positive(),
        discountAmount: moneyAmountSchema.default(0),
      })
    )
    .min(1),
  payments: z.array(posPaymentPartSchema).min(1),
});

export const posBatchSyncSchema = z.object({
  registerId: uuidSchema,
  branchId: uuidSchema,
  transactions: z.array(posCheckoutSchema).min(1).max(100),
});

export const posReturnSchema = z.object({
  orderId: uuidSchema,
  reason: z.string().trim().min(2).max(300),
  restockCondition: z.enum(['RESELLABLE', 'DAMAGED']).default('RESELLABLE'),
  refundMethod: z.enum(['CASH', 'UPI', 'BANK_TRANSFER']).default('CASH'),
  items: z
    .array(
      z.object({
        orderItemId: uuidSchema,
        quantity: z.coerce.number().positive(),
      })
    )
    .min(1),
});

export type OpenCashSessionInput = z.infer<typeof openCashSessionSchema>;
export type CashMovementInput = z.infer<typeof cashMovementSchema>;
export type CloseCashSessionInput = z.infer<typeof closeCashSessionSchema>;
export type PosCheckoutInput = z.infer<typeof posCheckoutSchema>;
export type PosBatchSyncInput = z.infer<typeof posBatchSyncSchema>;
export type PosReturnInput = z.infer<typeof posReturnSchema>;
