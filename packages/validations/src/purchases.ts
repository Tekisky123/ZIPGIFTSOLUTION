import { z } from 'zod';
import { gstinSchema, indianPhoneSchema, moneyAmountSchema, uuidSchema } from './common.js';

export const createSupplierSchema = z.object({
  code: z.string().trim().toUpperCase().min(2).max(30).optional(),
  name: z.string().trim().min(2).max(150),
  contactPerson: z.string().trim().max(100).optional(),
  phone: indianPhoneSchema,
  email: z.string().trim().email().optional(),
  gstin: gstinSchema.optional(),
  pan: z.string().trim().toUpperCase().length(10).optional(),
  address: z.record(z.unknown()).optional(),
  paymentTermsDays: z.coerce.number().int().min(0).max(365).default(0),
  openingBalance: moneyAmountSchema.default(0),
});

export const createPurchaseOrderSchema = z.object({
  supplierId: uuidSchema,
  branchId: uuidSchema,
  warehouseId: uuidSchema,
  orderDate: z.coerce.date(),
  expectedDate: z.coerce.date().optional(),
  notes: z.string().trim().max(500).optional(),
  items: z
    .array(
      z.object({
        variantId: uuidSchema,
        orderedQty: z.coerce.number().positive(),
        unitPrice: moneyAmountSchema,
        gstRate: z.coerce.number().min(0).max(28),
      })
    )
    .min(1),
});

export const createPurchaseReceiptSchema = z.object({
  poId: uuidSchema.optional(),
  supplierId: uuidSchema,
  branchId: uuidSchema,
  warehouseId: uuidSchema,
  supplierInvoiceNo: z.string().trim().min(1).max(60),
  supplierInvoiceDate: z.coerce.date(),
  freightCost: moneyAmountSchema.default(0),
  otherLandedCosts: moneyAmountSchema.default(0),
  discountReceived: moneyAmountSchema.default(0),
  items: z
    .array(
      z.object({
        variantId: uuidSchema,
        receivedQty: z.coerce.number().positive(),
        baseUnitCost: moneyAmountSchema,
        gstRate: z.coerce.number().min(0).max(28),
      })
    )
    .min(1),
});

export const createPurchaseReturnSchema = z.object({
  receiptId: uuidSchema,
  reason: z.string().trim().min(2).max(300),
  items: z
    .array(
      z.object({
        variantId: uuidSchema,
        returnQty: z.coerce.number().positive(),
      })
    )
    .min(1),
});

export const createSupplierPaymentSchema = z.object({
  supplierId: uuidSchema,
  branchId: uuidSchema,
  paymentMethod: z.enum(['BANK_TRANSFER', 'UPI', 'CASH', 'CHEQUE']),
  amount: z.coerce.number().positive(),
  referenceNo: z.string().trim().max(100).optional(),
  paymentDate: z.coerce.date(),
  notes: z.string().trim().max(300).optional(),
  allocations: z
    .array(
      z.object({
        receiptId: uuidSchema,
        allocatedAmount: z.coerce.number().positive(),
      })
    )
    .default([]),
});

export type CreateSupplierInput = z.infer<typeof createSupplierSchema>;
export type CreatePurchaseOrderInput = z.infer<typeof createPurchaseOrderSchema>;
export type CreatePurchaseReceiptInput = z.infer<typeof createPurchaseReceiptSchema>;
export type CreatePurchaseReturnInput = z.infer<typeof createPurchaseReturnSchema>;
export type CreateSupplierPaymentInput = z.infer<typeof createSupplierPaymentSchema>;
