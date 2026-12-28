import { z } from 'zod';
import { paginationQuerySchema, uuidSchema } from './common.js';

export const openingStockSchema = z.object({
  branchId: uuidSchema,
  warehouseId: uuidSchema,
  notes: z.string().trim().max(300).optional(),
  items: z
    .array(
      z.object({
        variantId: uuidSchema,
        quantity: z.coerce.number().positive('Quantity must be greater than zero'),
        unitCost: z.coerce.number().min(0),
      })
    )
    .min(1)
    .max(500),
});

export const createStockAdjustmentSchema = z.object({
  branchId: uuidSchema,
  warehouseId: uuidSchema,
  reason: z.enum([
    'PHYSICAL_COUNT',
    'DAMAGE',
    'THEFT_LOSS',
    'EXPIRED',
    'FOUND',
    'OPENING_CORRECTION',
  ]),
  notes: z.string().trim().max(500).optional(),
  items: z
    .array(
      z.object({
        variantId: uuidSchema,
        countedQty: z.coerce.number().min(0),
      })
    )
    .min(1),
});

export const createStockTransferSchema = z.object({
  fromBranchId: uuidSchema,
  fromWarehouseId: uuidSchema,
  toBranchId: uuidSchema,
  toWarehouseId: uuidSchema,
  notes: z.string().trim().max(500).optional(),
  items: z
    .array(
      z.object({
        variantId: uuidSchema,
        requestedQty: z.coerce.number().positive(),
      })
    )
    .min(1),
});

export const receiveStockTransferSchema = z.object({
  items: z
    .array(
      z.object({
        variantId: uuidSchema,
        receivedQty: z.coerce.number().min(0),
        damagedQty: z.coerce.number().min(0).default(0),
      })
    )
    .min(1),
});

export const inventoryQuerySchema = paginationQuerySchema.extend({
  branchId: uuidSchema.optional(),
  warehouseId: uuidSchema.optional(),
  lowStockOnly: z.coerce.boolean().optional(),
});

export const ledgerQuerySchema = paginationQuerySchema.extend({
  branchId: uuidSchema.optional(),
  warehouseId: uuidSchema.optional(),
  variantId: uuidSchema.optional(),
  transactionType: z
    .enum([
      'OPENING_STOCK',
      'PURCHASE_IN',
      'PURCHASE_RETURN_OUT',
      'SALE_POS_OUT',
      'SALE_ONLINE_OUT',
      'SALE_RESERVE',
      'SALE_RESERVE_RELEASE',
      'CUSTOMER_RETURN_IN',
      'TRANSFER_OUT',
      'TRANSFER_IN',
      'ADJUSTMENT_IN',
      'ADJUSTMENT_OUT',
      'DAMAGE_WRITE_OFF',
    ])
    .optional(),
});

export const quickReceiveStockSchema = z.object({
  branchId: uuidSchema.optional(),
  warehouseId: uuidSchema.optional(),
  variantId: uuidSchema,
  quantity: z.coerce.number().int().positive('Received quantity must be greater than zero').max(100000),
  unitCost: z.coerce.number().min(0).optional(),
  idempotencyKey: z.string().trim().min(4).max(80).optional(),
  notes: z.string().trim().max(300).optional(),
});

export type OpeningStockInput = z.infer<typeof openingStockSchema>;
export type CreateStockAdjustmentInput = z.infer<typeof createStockAdjustmentSchema>;
export type CreateStockTransferInput = z.infer<typeof createStockTransferSchema>;
export type ReceiveStockTransferInput = z.infer<typeof receiveStockTransferSchema>;
export type QuickReceiveStockInput = z.infer<typeof quickReceiveStockSchema>;
