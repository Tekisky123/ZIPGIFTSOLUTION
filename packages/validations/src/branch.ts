import { z } from 'zod';
import { indianPhoneSchema, indianPincodeSchema, gstinSchema } from './common.js';

export const createBranchSchema = z.object({
  code: z.string().trim().toUpperCase().min(2).max(20),
  name: z.string().trim().min(2).max(120),
  type: z.enum(['RETAIL_SHOP', 'WAREHOUSE_HUB', 'HYBRID']).default('RETAIL_SHOP'),
  addressLine1: z.string().trim().min(3).max(255),
  city: z.string().trim().min(2).max(80),
  state: z.string().trim().min(2).max(80),
  stateCode: z.string().trim().length(2),
  pincode: indianPincodeSchema,
  gstin: gstinSchema.optional(),
  phone: indianPhoneSchema,
  email: z.string().trim().email().optional(),
  isDefault: z.boolean().optional(),
});

export type CreateBranchInput = z.infer<typeof createBranchSchema>;
