import { Router } from 'express';
import { z } from 'zod';
import { canViewPurchaseCost, PERMISSIONS, PORTALS } from '@gso/shared';
import {
  createStockAdjustmentSchema,
  createStockTransferSchema,
  inventoryQuerySchema,
  ledgerQuerySchema,
  openingStockSchema,
  quickReceiveStockSchema,
  receiveStockTransferSchema,
  uuidSchema,
} from '@gso/validations';
import {
  authenticate,
  enforceBranchScope,
  requirePermission,
  requirePortal,
} from '../../middleware/auth.js';
import { validateRequest } from '../../middleware/validate.js';
import { InventoryService } from './inventory.service.js';

export const inventoryRouter: Router = Router();

inventoryRouter.use(authenticate, requirePortal(PORTALS.ADMIN, PORTALS.POS));

inventoryRouter.get(
  '/balances',
  requirePermission(PERMISSIONS.INVENTORY_READ, PERMISSIONS.POS_OPERATE),
  enforceBranchScope,
  validateRequest({ query: inventoryQuerySchema }),
  async (req, res, next) => {
    try {
      const q = req.query as unknown as z.infer<typeof inventoryQuerySchema>;
      const allowCost = canViewPurchaseCost(req.auth!.permissions, req.auth!.roles);
      const result = await InventoryService.listBalances({
        page: q.page,
        limit: q.limit,
        branchId: req.branchScopeId ?? q.branchId,
        warehouseId: q.warehouseId,
        search: q.search,
        lowStockOnly: q.lowStockOnly,
        includeCost: allowCost,
      });
      res.status(200).json({ success: true, data: result.items, meta: result.meta });
    } catch (err) {
      next(err);
    }
  }
);

inventoryRouter.get(
  '/ledger',
  requirePortal(PORTALS.ADMIN),
  requirePermission(PERMISSIONS.INVENTORY_READ),
  enforceBranchScope,
  validateRequest({ query: ledgerQuerySchema }),
  async (req, res, next) => {
    try {
      const q = req.query as unknown as z.infer<typeof ledgerQuerySchema>;
      const result = await InventoryService.listLedger({
        page: q.page,
        limit: q.limit,
        branchId: req.branchScopeId ?? q.branchId,
        warehouseId: q.warehouseId,
        variantId: q.variantId,
        transactionType: q.transactionType,
      });
      res.status(200).json({ success: true, data: result.items, meta: result.meta });
    } catch (err) {
      next(err);
    }
  }
);

inventoryRouter.get(
  '/valuation',
  requirePortal(PORTALS.ADMIN),
  requirePermission(PERMISSIONS.INVENTORY_READ),
  enforceBranchScope,
  async (req, res, next) => {
    try {
      const allowCost = canViewPurchaseCost(req.auth!.permissions, req.auth!.roles);
      const summary = await InventoryService.getValuationSummary(req.branchScopeId, allowCost);
      res.status(200).json({ success: true, data: summary });
    } catch (err) {
      next(err);
    }
  }
);

inventoryRouter.post(
  '/receive',
  requirePortal(PORTALS.ADMIN, PORTALS.POS),
  requirePermission(PERMISSIONS.INVENTORY_ADJUST, PERMISSIONS.PURCHASES_WRITE, PERMISSIONS.CATALOG_WRITE),
  enforceBranchScope,
  validateRequest({ body: quickReceiveStockSchema }),
  async (req, res, next) => {
    try {
      const result = await InventoryService.receiveQuickStock(
        {
          ...req.body,
          branchId: req.branchScopeId ?? req.body.branchId,
        },
        req.auth!,
        canViewPurchaseCost(req.auth!.permissions, req.auth!.roles),
        req.ip
      );
      res.status(result.duplicateSkipped ? 200 : 201).json({ success: true, data: result });
    } catch (err) {
      next(err);
    }
  }
);

inventoryRouter.post(
  '/opening-stock',
  requirePortal(PORTALS.ADMIN),
  requirePermission(PERMISSIONS.INVENTORY_ADJUST),
  enforceBranchScope,
  validateRequest({ body: openingStockSchema }),
  async (req, res, next) => {
    try {
      const result = await InventoryService.postOpeningStock(req.body, req.auth!, req.ip);
      res.status(201).json({ success: true, data: result });
    } catch (err) {
      next(err);
    }
  }
);

inventoryRouter.post(
  '/adjustments',
  requirePortal(PORTALS.ADMIN),
  requirePermission(PERMISSIONS.INVENTORY_ADJUST),
  enforceBranchScope,
  validateRequest({ body: createStockAdjustmentSchema }),
  async (req, res, next) => {
    try {
      const created = await InventoryService.createAndPostAdjustment(
        req.body,
        req.auth!,
        req.ip
      );
      res.status(201).json({ success: true, data: created });
    } catch (err) {
      next(err);
    }
  }
);

inventoryRouter.post(
  '/transfers',
  requirePortal(PORTALS.ADMIN),
  requirePermission(PERMISSIONS.INVENTORY_TRANSFER),
  validateRequest({ body: createStockTransferSchema }),
  async (req, res, next) => {
    try {
      const created = await InventoryService.createTransfer(req.body, req.auth!, req.ip);
      res.status(201).json({ success: true, data: created });
    } catch (err) {
      next(err);
    }
  }
);

inventoryRouter.post(
  '/transfers/:id/dispatch',
  requirePortal(PORTALS.ADMIN),
  requirePermission(PERMISSIONS.INVENTORY_TRANSFER),
  validateRequest({ params: z.object({ id: uuidSchema }) }),
  async (req, res, next) => {
    try {
      const updated = await InventoryService.dispatchTransfer(String(req.params.id), req.auth!, req.ip);
      res.status(200).json({ success: true, data: updated });
    } catch (err) {
      next(err);
    }
  }
);

inventoryRouter.post(
  '/transfers/:id/receive',
  requirePortal(PORTALS.ADMIN),
  requirePermission(PERMISSIONS.INVENTORY_TRANSFER),
  validateRequest({ params: z.object({ id: uuidSchema }), body: receiveStockTransferSchema }),
  async (req, res, next) => {
    try {
      const updated = await InventoryService.receiveTransfer(
        String(req.params.id),
        req.body,
        req.auth!,
        req.ip
      );
      res.status(200).json({ success: true, data: updated });
    } catch (err) {
      next(err);
    }
  }
);
