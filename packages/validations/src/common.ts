import { z } from 'zod';

export const uuidSchema = z.string().uuid('Invalid UUID format');

export const indianPhoneSchema = z
  .string()
  .trim()
  .regex(/^(\+91)?[6-9]\d{9}$/, 'Must be a valid 10-digit Indian mobile number');

export const indianPincodeSchema = z
  .string()
  .trim()
  .regex(/^[1-9][0-9]{5}$/, 'Must be a valid 6-digit Indian pincode');

export const gstinSchema = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/, 'Invalid 15-character GSTIN');

export const paginationQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  search: z.string().trim().max(120).optional(),
});

export const moneyAmountSchema = z
  .union([z.number(), z.string()])
  .transform((val) => Number(val))
  .refine((num) => Number.isFinite(num) && num >= 0, 'Amount must be a non-negative number');
