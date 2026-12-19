import { z } from 'zod';
import { moneyAmountSchema, uuidSchema } from './common.js';

export const createExpenseSchema = z.object({
  branchId: uuidSchema,
  categoryId: uuidSchema,
  amount: z.coerce.number().positive(),
  gstInputAmount: moneyAmountSchema.default(0),
  paymentMethod: z.enum(['CASH', 'UPI', 'CARD', 'NETBANKING']),
  vendorName: z.string().trim().max(120).optional(),
  receiptUrl: z.string().url().optional(),
  incurredDate: z.coerce.date(),
  notes: z.string().trim().max(400).optional(),
});

export const financePeriodQuerySchema = z.object({
  branchId: uuidSchema.optional(),
  fromDate: z.coerce.date().optional(),
  toDate: z.coerce.date().optional(),
});

export const dailyClosingSchema = z.object({
  branchId: uuidSchema,
  closingDate: z.coerce.date(),
});

export type CreateExpenseInput = z.infer<typeof createExpenseSchema>;
export type FinancePeriodQuery = z.infer<typeof financePeriodQuerySchema>;
export type DailyClosingInput = z.infer<typeof dailyClosingSchema>;
