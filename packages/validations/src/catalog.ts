import { z } from 'zod';
import { moneyAmountSchema, paginationQuerySchema, uuidSchema } from './common.js';

export const createCategorySchema = z.object({
  parentId: uuidSchema.nullable().optional(),
  name: z.string().trim().min(2).max(100),
  slug: z.string().trim().min(2).max(120).optional(),
  description: z.string().trim().max(500).optional(),
  imageUrl: z
    .string()
    .trim()
    .min(1)
    .refine(
      (v) => v.startsWith('http://') || v.startsWith('https://') || v.startsWith('/'),
      'Must be a valid image URL or path'
    )
    .nullable()
    .optional(),
  sortOrder: z.coerce.number().int().min(0).default(0),
  isActive: z.boolean().default(true),
});

export const updateCategorySchema = createCategorySchema.partial();

export const createBrandSchema = z.object({
  name: z.string().trim().min(2).max(100),
  slug: z.string().trim().min(2).max(120).optional(),
  logoUrl: z.string().url().optional(),
  isActive: z.boolean().default(true),
});

export const updateBrandSchema = createBrandSchema.partial();

export const createGstSlabSchema = z.object({
  name: z.string().trim().min(2).max(50),
  hsnCode: z.string().trim().min(4).max(12),
  ratePercent: z.coerce.number().min(0).max(28),
});

export const productVariantInputSchema = z.object({
  sku: z.string().trim().toUpperCase().min(2).max(64).optional(),
  variantName: z.string().trim().min(1).max(120).default('Standard'),
  color: z.string().trim().max(50).optional(),
  size: z.string().trim().max(50).optional(),
  attributes: z.record(z.unknown()).optional(),
  purchasePrice: moneyAmountSchema,
  mrp: moneyAmountSchema,
  sellingPrice: moneyAmountSchema,
  discountPrice: moneyAmountSchema.nullable().optional(),
  openingStock: z.coerce.number().min(0).default(0),
  weightGrams: z.coerce.number().min(0).optional(),
  lengthCm: z.coerce.number().min(0).optional(),
  widthCm: z.coerce.number().min(0).optional(),
  heightCm: z.coerce.number().min(0).optional(),
  lowStockThreshold: z.coerce.number().min(0).default(5),
  barcode: z.string().trim().min(4).max(64).optional(),
  barcodeFormat: z.enum(['EAN13', 'CODE128', 'UPC', 'CUSTOM']).default('EAN13'),
});

export const createProductSchema = z.object({
  categoryId: uuidSchema,
  brandId: uuidSchema.nullable().optional(),
  gstSlabId: uuidSchema,
  openingStockBranchId: uuidSchema.optional(),
  name: z.string().trim().min(2).max(200),
  slug: z.string().trim().min(2).max(220).optional(),
  shortDescription: z.string().trim().max(500).optional(),
  description: z.string().trim().max(5000).optional(),
  status: z.enum(['DRAFT', 'ACTIVE', 'ARCHIVED']).default('ACTIVE'),
  isCustomizable: z.boolean().default(false),
  customizationConfig: z
    .object({
      allowMessage: z.boolean().default(true),
      maxMessageChars: z.number().int().min(10).max(500).default(150),
      allowCustomName: z.boolean().default(false),
      allowPhotoUpload: z.boolean().default(false),
      giftWrapFee: z.number().min(0).default(0),
    })
    .optional(),
  isTaxInclusive: z.boolean().default(true),
  hasVariants: z.boolean().default(false),
  tags: z.array(z.string().trim().max(40)).default([]),
  images: z
    .array(
      z.object({
        url: z
          .string()
          .trim()
          .min(1)
          .refine(
            (v) => v.startsWith('http://') || v.startsWith('https://') || v.startsWith('/'),
            'Must be a valid URL or path'
          ),
        publicId: z.string().optional(),
        altText: z.string().max(200).optional(),
        sortOrder: z.number().int().default(0),
        isPrimary: z.boolean().default(false),
      })
    )
    .default([]),
  variants: z.array(productVariantInputSchema).min(1, 'At least one variant is required'),
});

export const bulkCreateProductsSchema = z.object({
  items: z.array(createProductSchema).min(1, 'Add at least one product row').max(100),
});

export const updateProductSchema = createProductSchema
  .omit({ variants: true, openingStockBranchId: true })
  .partial();

export const updateVariantSchema = productVariantInputSchema.partial().extend({
  isActive: z.boolean().optional(),
  priceChangeReason: z.string().trim().max(200).optional(),
});

export const bulkPriceUpdateSchema = z.object({
  reason: z.string().trim().min(2).max(200),
  items: z
    .array(
      z.object({
        variantId: uuidSchema.optional(),
        sku: z.string().trim().optional(),
        purchasePrice: moneyAmountSchema.optional(),
        sellingPrice: moneyAmountSchema.optional(),
        discountPrice: moneyAmountSchema.nullable().optional(),
      })
    )
    .min(1)
    .max(500),
});

export const catalogFilterQuerySchema = paginationQuerySchema.extend({
  categoryId: uuidSchema.optional(),
  brandId: uuidSchema.optional(),
  status: z.enum(['DRAFT', 'ACTIVE', 'ARCHIVED']).optional(),
  minPrice: z.coerce.number().min(0).optional(),
  maxPrice: z.coerce.number().min(0).optional(),
  inStockOnly: z
    .union([z.boolean(), z.enum(['true', 'false', '1', '0'])])
    .transform((v) => v === true || v === 'true' || v === '1')
    .optional(),
});

export const quickSuggestSchema = z.object({
  fileName: z.string().trim().max(260).optional(),
  imageUrl: z.string().trim().max(1000).optional(),
  dataUrl: z.string().max(6_000_000).optional(),
});

export const quickDuplicatesQuerySchema = z.object({
  name: z.string().trim().min(1).max(200),
  color: z.string().trim().max(50).optional(),
  size: z.string().trim().max(50).optional(),
  sku: z.string().trim().max(64).optional(),
  barcode: z.string().trim().max(64).optional(),
});

export const quickVariantInputSchema = z.object({
  variantName: z.string().trim().min(1).max(120).optional(),
  color: z.string().trim().max(50).optional(),
  size: z.string().trim().max(50).optional(),
  design: z.string().trim().max(60).optional(),
  attributes: z.record(z.unknown()).optional(),
  purchasePrice: moneyAmountSchema.default(0),
  mrp: moneyAmountSchema.optional(),
  sellingPrice: z.coerce.number().positive('Selling price must be greater than zero'),
  quantity: z.coerce.number().int().min(0).max(100000).default(0),
  lowStockThreshold: z.coerce.number().min(0).default(5),
});

export const quickAddProductSchema = z.object({
  name: z.string().trim().min(2).max(200),
  categoryId: uuidSchema,
  gstSlabId: uuidSchema.optional(),
  openingStockBranchId: uuidSchema.optional(),
  shortDescription: z.string().trim().max(500).optional(),
  imageUrl: z
    .string()
    .trim()
    .min(1)
    .refine(
      (v) => v.startsWith('http://') || v.startsWith('https://') || v.startsWith('/'),
      'Must be a valid image URL or path'
    )
    .optional(),
  isCustomizable: z.boolean().default(false),
  allowDuplicate: z.boolean().default(false),
  idempotencyKey: z.string().trim().min(4).max(80).optional(),
  variants: z.array(quickVariantInputSchema).min(1).max(50),
});

export const LABEL_PRINT_PRESETS = [
  'A4_3X8',
  'A4_4X10',
  'A4_5X13',
  'A4_CUSTOM',
  'THERMAL_50X25',
  'THERMAL_38X25',
] as const;

export const barcodeLabelsPdfSchema = z
  .object({
    variantIds: z.array(uuidSchema).min(1).max(100).optional(),
    copies: z.coerce.number().int().min(1).max(500).default(1),
    items: z
      .array(
        z.object({
          variantId: uuidSchema,
          copies: z.coerce.number().int().min(1).max(500).default(1),
        })
      )
      .min(1)
      .max(100)
      .optional(),
    preset: z.enum(LABEL_PRINT_PRESETS).default('A4_3X8'),
    showPrice: z.boolean().default(true),
    priceType: z.enum(['SELLING', 'MRP']).default('SELLING'),
    showCutLines: z.boolean().default(true),
    columns: z.coerce.number().int().min(1).max(6).optional(),
    rows: z.coerce.number().int().min(1).max(16).optional(),
  })
  .refine(
    (v) => (v.variantIds && v.variantIds.length > 0) || (v.items && v.items.length > 0),
    'Specify variantIds or items to print'
  );

export type CreateCategoryInput = z.infer<typeof createCategorySchema>;
export type CreateBrandInput = z.infer<typeof createBrandSchema>;
export type CreateProductInput = z.infer<typeof createProductSchema>;
export type BulkCreateProductsInput = z.infer<typeof bulkCreateProductsSchema>;
export type UpdateProductInput = z.infer<typeof updateProductSchema>;
export type UpdateVariantInput = z.infer<typeof updateVariantSchema>;
export type BulkPriceUpdateInput = z.infer<typeof bulkPriceUpdateSchema>;
export type QuickSuggestInput = z.infer<typeof quickSuggestSchema>;
export type QuickDuplicatesQuery = z.infer<typeof quickDuplicatesQuerySchema>;
export type QuickAddProductInput = z.infer<typeof quickAddProductSchema>;
export type BarcodeLabelsPdfInput = z.infer<typeof barcodeLabelsPdfSchema>;
