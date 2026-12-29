import express, { Router } from 'express';
import { z } from 'zod';
import { canViewPurchaseCost, PERMISSIONS, PORTALS } from '@gso/shared';
import {
  barcodeLabelsPdfSchema,
  bulkCreateProductsSchema,
  bulkPriceUpdateSchema,
  catalogFilterQuerySchema,
  createBrandSchema,
  createCategorySchema,
  createGstSlabSchema,
  createProductSchema,
  quickAddProductSchema,
  quickDuplicatesQuerySchema,
  quickSuggestSchema,
  updateCategorySchema,
  updateProductSchema,
  updateVariantSchema,
  uuidSchema,
} from '@gso/validations';
import { MediaStorageService } from '../../integrations/storage.js';
import {
  authenticate,
  optionalAuthenticate,
  requirePermission,
  requirePortal,
} from '../../middleware/auth.js';
import { validateRequest } from '../../middleware/validate.js';
import { CatalogBulkService } from './catalog.bulk.js';
import { CatalogQuickService, sanitizeProductCostFields } from './catalog.quick.service.js';
import { CatalogService } from './catalog.service.js';

export const catalogRouter: Router = Router();

// Public/Authenticated read endpoints (storefront + admin + pos)
catalogRouter.get('/categories', async (_req, res, next) => {
  try {
    const data = await CatalogService.listCategories();
    res.setHeader('Cache-Control', 'public, max-age=30, stale-while-revalidate=120');
    res.status(200).json({ success: true, data });
  } catch (err) {
    next(err);
  }
});

catalogRouter.get('/brands', async (_req, res, next) => {
  try {
    const data = await CatalogService.listBrands();
    res.setHeader('Cache-Control', 'public, max-age=30, stale-while-revalidate=120');
    res.status(200).json({ success: true, data });
  } catch (err) {
    next(err);
  }
});

catalogRouter.get('/gst-slabs', async (_req, res, next) => {
  try {
    const data = await CatalogService.listGstSlabs();
    res.setHeader('Cache-Control', 'public, max-age=30, stale-while-revalidate=120');
    res.status(200).json({ success: true, data });
  } catch (err) {
    next(err);
  }
});

catalogRouter.get(
  '/products',
  optionalAuthenticate,
  validateRequest({ query: catalogFilterQuerySchema }),
  async (req, res, next) => {
    try {
      const q = req.query as unknown as z.infer<typeof catalogFilterQuerySchema>;
      const result = await CatalogService.listProducts(q);
      const allowCost = Boolean(
        req.auth && canViewPurchaseCost(req.auth.permissions, req.auth.roles)
      );
      if (!req.auth) {
        res.setHeader('Cache-Control', 'public, max-age=15, stale-while-revalidate=60');
      } else {
        res.setHeader('Cache-Control', 'private, no-store');
      }
      const safeItems = result.items.map((item) =>
        sanitizeProductCostFields(item as unknown as { variants?: Array<Record<string, unknown>> }, allowCost)
      );
      res.status(200).json({ success: true, data: safeItems, meta: result.meta });
    } catch (err) {
      next(err);
    }
  }
);

catalogRouter.get(
  '/products/:id',
  optionalAuthenticate,
  validateRequest({ params: z.object({ id: uuidSchema }) }),
  async (req, res, next) => {
    try {
      const product = await CatalogService.getProductById(String(req.params.id));
      const allowCost = Boolean(
        req.auth && canViewPurchaseCost(req.auth.permissions, req.auth.roles)
      );
      res.status(200).json({
        success: true,
        data: sanitizeProductCostFields(
          product as unknown as { variants?: Array<Record<string, unknown>> },
          allowCost
        ),
      });
    } catch (err) {
      next(err);
    }
  }
);

catalogRouter.get('/barcodes/lookup/:code', optionalAuthenticate, async (req, res, next) => {
  try {
    const data = await CatalogService.lookupBarcode(String(req.params.code));
    const allowCost = Boolean(
      req.auth && canViewPurchaseCost(req.auth.permissions, req.auth.roles)
    );
    if (!allowCost && data.variant) {
      const sanitizedVariant = { ...(data.variant as unknown as Record<string, unknown>) };
      delete sanitizedVariant.purchasePrice;
      res.status(200).json({ success: true, data: { ...data, variant: sanitizedVariant } });
      return;
    }
    res.status(200).json({ success: true, data });
  } catch (err) {
    next(err);
  }
});

// Protected Staff Catalog Operations
catalogRouter.post(
  '/categories',
  authenticate,
  requirePortal(PORTALS.ADMIN),
  requirePermission(PERMISSIONS.CATALOG_WRITE),
  validateRequest({ body: createCategorySchema }),
  async (req, res, next) => {
    try {
      const created = await CatalogService.createCategory(req.body, req.auth!.sub, req.ip);
      res.status(201).json({ success: true, data: created });
    } catch (err) {
      next(err);
    }
  }
);

catalogRouter.patch(
  '/categories/:id',
  authenticate,
  requirePortal(PORTALS.ADMIN),
  requirePermission(PERMISSIONS.CATALOG_WRITE),
  validateRequest({ params: z.object({ id: uuidSchema }), body: updateCategorySchema }),
  async (req, res, next) => {
    try {
      const updated = await CatalogService.updateCategory(
        String(req.params.id),
        req.body,
        req.auth!.sub,
        req.ip
      );
      res.status(200).json({ success: true, data: updated });
    } catch (err) {
      next(err);
    }
  }
);

catalogRouter.delete(
  '/categories/:id',
  authenticate,
  requirePortal(PORTALS.ADMIN),
  requirePermission(PERMISSIONS.CATALOG_WRITE),
  validateRequest({ params: z.object({ id: uuidSchema }) }),
  async (req, res, next) => {
    try {
      const deleted = await CatalogService.deleteCategory(String(req.params.id), req.auth!.sub, req.ip);
      res.status(200).json({ success: true, data: deleted });
    } catch (err) {
      next(err);
    }
  }
);

catalogRouter.post(
  '/brands',
  authenticate,
  requirePortal(PORTALS.ADMIN),
  requirePermission(PERMISSIONS.CATALOG_WRITE),
  validateRequest({ body: createBrandSchema }),
  async (req, res, next) => {
    try {
      const created = await CatalogService.createBrand(req.body, req.auth!.sub, req.ip);
      res.status(201).json({ success: true, data: created });
    } catch (err) {
      next(err);
    }
  }
);

catalogRouter.post(
  '/gst-slabs',
  authenticate,
  requirePortal(PORTALS.ADMIN),
  requirePermission(PERMISSIONS.CATALOG_WRITE),
  validateRequest({ body: createGstSlabSchema }),
  async (req, res, next) => {
    try {
      const created = await CatalogService.createGstSlab(req.body);
      res.status(201).json({ success: true, data: created });
    } catch (err) {
      next(err);
    }
  }
);

catalogRouter.post(
  '/quick-suggest',
  authenticate,
  requirePortal(PORTALS.ADMIN, PORTALS.POS),
  requirePermission(PERMISSIONS.CATALOG_WRITE),
  validateRequest({ body: quickSuggestSchema }),
  async (req, res, next) => {
    try {
      const data = await CatalogQuickService.suggestFromPhoto(req.body);
      res.status(200).json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }
);

catalogRouter.get(
  '/quick-duplicates',
  authenticate,
  requirePortal(PORTALS.ADMIN, PORTALS.POS),
  requirePermission(PERMISSIONS.CATALOG_WRITE, PERMISSIONS.INVENTORY_ADJUST),
  validateRequest({ query: quickDuplicatesQuerySchema }),
  async (req, res, next) => {
    try {
      const q = req.query as unknown as z.infer<typeof quickDuplicatesQuerySchema>;
      const allowCost = canViewPurchaseCost(req.auth!.permissions, req.auth!.roles);
      const data = await CatalogQuickService.findDuplicates(q, allowCost);
      res.status(200).json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }
);

catalogRouter.post(
  '/quick-add',
  authenticate,
  requirePortal(PORTALS.ADMIN, PORTALS.POS),
  requirePermission(PERMISSIONS.CATALOG_WRITE),
  validateRequest({ body: quickAddProductSchema }),
  async (req, res, next) => {
    try {
      const allowCost = canViewPurchaseCost(req.auth!.permissions, req.auth!.roles);
      const data = await CatalogQuickService.quickAddProduct(
        req.body,
        req.auth!.sub,
        allowCost,
        req.ip
      );
      res.status(data.duplicateSkipped ? 200 : 201).json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }
);

catalogRouter.post(
  '/products',
  authenticate,
  requirePortal(PORTALS.ADMIN),
  requirePermission(PERMISSIONS.CATALOG_WRITE),
  validateRequest({ body: createProductSchema }),
  async (req, res, next) => {
    try {
      const created = await CatalogService.createProduct(req.body, req.auth!.sub, req.ip);
      res.status(201).json({ success: true, data: created });
    } catch (err) {
      next(err);
    }
  }
);

catalogRouter.post(
  '/products/bulk',
  authenticate,
  requirePortal(PORTALS.ADMIN),
  requirePermission(PERMISSIONS.CATALOG_WRITE),
  validateRequest({ body: bulkCreateProductsSchema }),
  async (req, res, next) => {
    try {
      const result = await CatalogService.bulkCreateProducts(req.body, req.auth!.sub, req.ip);
      res.status(201).json({ success: true, data: result });
    } catch (err) {
      next(err);
    }
  }
);

catalogRouter.patch(
  '/products/:id',
  authenticate,
  requirePortal(PORTALS.ADMIN),
  requirePermission(PERMISSIONS.CATALOG_WRITE),
  validateRequest({ params: z.object({ id: uuidSchema }), body: updateProductSchema }),
  async (req, res, next) => {
    try {
      const updated = await CatalogService.updateProduct(
        String(req.params.id),
        req.body,
        req.auth!.sub,
        req.ip
      );
      res.status(200).json({ success: true, data: updated });
    } catch (err) {
      next(err);
    }
  }
);

catalogRouter.delete(
  '/products/:id',
  authenticate,
  requirePortal(PORTALS.ADMIN),
  requirePermission(PERMISSIONS.CATALOG_WRITE),
  validateRequest({ params: z.object({ id: uuidSchema }) }),
  async (req, res, next) => {
    try {
      const deleted = await CatalogService.deleteProduct(
        String(req.params.id),
        req.auth!.sub,
        req.ip
      );
      res.status(200).json({ success: true, data: deleted });
    } catch (err) {
      next(err);
    }
  }
);

catalogRouter.patch(
  '/variants/:id',
  authenticate,
  requirePortal(PORTALS.ADMIN),
  requirePermission(PERMISSIONS.CATALOG_WRITE, PERMISSIONS.CATALOG_PRICE_UPDATE),
  validateRequest({ params: z.object({ id: uuidSchema }), body: updateVariantSchema }),
  async (req, res, next) => {
    try {
      const updated = await CatalogService.updateVariant(
        String(req.params.id),
        req.body,
        req.auth!.sub,
        req.ip
      );
      res.status(200).json({ success: true, data: updated });
    } catch (err) {
      next(err);
    }
  }
);

catalogRouter.post(
  '/bulk-price-update',
  authenticate,
  requirePortal(PORTALS.ADMIN),
  requirePermission(PERMISSIONS.CATALOG_PRICE_UPDATE),
  validateRequest({ body: bulkPriceUpdateSchema }),
  async (req, res, next) => {
    try {
      const result = await CatalogService.bulkPriceUpdate(req.body, req.auth!.sub, req.ip);
      res.status(200).json({ success: true, data: result });
    } catch (err) {
      next(err);
    }
  }
);

catalogRouter.post(
  '/media/sign',
  authenticate,
  validateRequest({
    body: z.object({
      folder: z.enum(['products', 'custom-gifts', 'custom-quotes', 'receipts', 'samples']),
    }),
  }),
  (req, res) => {
    const signed = MediaStorageService.createSignedUpload(req.body.folder);
    res.status(200).json({ success: true, data: signed });
  }
);

catalogRouter.post(
  '/media/upload',
  authenticate,
  requirePortal(PORTALS.ADMIN, PORTALS.POS),
  requirePermission(PERMISSIONS.CATALOG_WRITE),
  validateRequest({
    body: z.object({
      dataUrl: z.string().min(20),
      folder: z.enum(['products', 'categories', 'receipts']).default('products'),
    }),
  }),
  async (req, res, next) => {
    try {
      const origin = `${req.protocol}://${req.get('host')}`;
      const saved = await MediaStorageService.saveBase64Image(
        req.body.dataUrl,
        origin,
        req.body.folder
      );
      res.status(201).json({ success: true, data: saved });
    } catch (err) {
      next(err);
    }
  }
);

catalogRouter.post(
  '/import',
  authenticate,
  requirePortal(PORTALS.ADMIN),
  requirePermission(PERMISSIONS.CATALOG_WRITE),
  express.raw({ type: ['text/csv', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'], limit: '10mb' }),
  async (req, res, next) => {
    try {
      const format = req.query.format === 'xlsx' ? 'xlsx' : 'csv';
      const summary = await CatalogBulkService.importCsvOrExcel(
        req.body as Buffer,
        format,
        req.auth!.sub
      );
      res.status(200).json({ success: true, data: summary });
    } catch (err) {
      next(err);
    }
  }
);

catalogRouter.get(
  '/import-template',
  authenticate,
  requirePortal(PORTALS.ADMIN),
  requirePermission(PERMISSIONS.CATALOG_READ),
  (_req, res) => {
    const csv = CatalogBulkService.generateImportTemplateCsv();
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="giftsolutiononline-import-template.csv"');
    res.status(200).send(csv);
  }
);

catalogRouter.get(
  '/export',
  authenticate,
  requirePortal(PORTALS.ADMIN),
  requirePermission(PERMISSIONS.CATALOG_READ),
  async (_req, res, next) => {
    try {
      const csv = await CatalogBulkService.exportCatalogCsv();
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', 'attachment; filename="giftsolutiononline-catalog.csv"');
      res.status(200).send(csv);
    } catch (err) {
      next(err);
    }
  }
);

catalogRouter.post(
  '/labels/pdf',
  authenticate,
  requirePortal(PORTALS.ADMIN, PORTALS.POS),
  requirePermission(PERMISSIONS.CATALOG_READ, PERMISSIONS.POS_OPERATE),
  validateRequest({ body: barcodeLabelsPdfSchema }),
  async (req, res, next) => {
    try {
      const pdf = await CatalogBulkService.generateBarcodeLabelsPdf(req.body);
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', 'inline; filename="barcode-labels.pdf"');
      res.status(200).send(pdf);
    } catch (err) {
      next(err);
    }
  }
);
