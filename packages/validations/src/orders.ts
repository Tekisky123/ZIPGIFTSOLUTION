import { z } from 'zod';
import { ORDER_STATUSES } from '@gso/shared';
import { moneyAmountSchema, uuidSchema } from './common.js';

export const transitionOrderStatusSchema = z.object({
  toStatus: z.enum(ORDER_STATUSES),
  note: z.string().trim().max(300).optional(),
});

export const initiatePaymentSchema = z.object({
  orderId: uuidSchema,
  gateway: z.enum(['RAZORPAY', 'CASHFREE', 'UPI_DIRECT']),
});

export const createShipmentSchema = z.object({
  orderId: uuidSchema,
  provider: z.enum(['SHIPROCKET', 'LOCAL_DELIVERY', 'SELF_PICKUP']).default('SHIPROCKET'),
  courierName: z.string().trim().max(80).optional(),
  awbCode: z.string().trim().max(80).optional(),
  shippingCostActual: moneyAmountSchema.optional(),
});

export const processRefundSchema = z.object({
  amount: z.coerce.number().positive(),
  reason: z.string().trim().min(2).max(300),
  method: z.enum(['GATEWAY_REVERSAL', 'UPI', 'BANK_TRANSFER', 'CASH']).default('GATEWAY_REVERSAL'),
  restockItems: z.boolean().default(false),
});

export type TransitionOrderStatusInput = z.infer<typeof transitionOrderStatusSchema>;
export type InitiatePaymentInput = z.infer<typeof initiatePaymentSchema>;
export type CreateShipmentInput = z.infer<typeof createShipmentSchema>;
export type ProcessRefundInput = z.infer<typeof processRefundSchema>;
