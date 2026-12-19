import { Router } from 'express';
import { PERMISSIONS, PORTALS } from '@gso/shared';
import {
  createPurchaseOrderSchema,
  createPurchaseReceiptSchema,
  createPurchaseReturnSchema,
  createSupplierPaymentSchema,
  createSupplierSchema,
} from '@gso/validations';
import {
  authenticate,
  enforceBranchScope,
  requirePermission,
  requirePortal,
} from '../../middleware/auth.js';
import { validateRequest } from '../../middleware/validate.js';
import { PurchasesService } from './purchases.service.js';

export const purchasesRouter: Router = Router();

purchasesRouter.use(authenticate, requirePortal(PORTALS.ADMIN));

purchasesRouter.get(
  '/suppliers',
  requirePermission(PERMISSIONS.PURCHASES_READ, PERMISSIONS.SUPPLIERS_MANAGE),
  async (req, res, next) => {
    try {
      const search = typeof req.query.search === 'string' ? req.query.search : undefined;
      const data = await PurchasesService.listSuppliers(search);
      res.status(200).json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }
);

purchasesRouter.post(
  '/suppliers',
  requirePermission(PERMISSIONS.SUPPLIERS_MANAGE),
  validateRequest({ body: createSupplierSchema }),
  async (req, res, next) => {
    try {
      const created = await PurchasesService.createSupplier(req.body, req.auth!, req.ip);
      res.status(201).json({ success: true, data: created });
    } catch (err) {
      next(err);
    }
  }
);

purchasesRouter.get(
  '/orders',
  requirePermission(PERMISSIONS.PURCHASES_READ),
  enforceBranchScope,
  async (req, res, next) => {
    try {
      const data = await PurchasesService.listPurchaseOrders(req.branchScopeId);
      res.status(200).json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }
);

purchasesRouter.post(
  '/orders',
  requirePermission(PERMISSIONS.PURCHASES_WRITE),
  enforceBranchScope,
  validateRequest({ body: createPurchaseOrderSchema }),
  async (req, res, next) => {
    try {
      const created = await PurchasesService.createPurchaseOrder(req.body, req.auth!, req.ip);
      res.status(201).json({ success: true, data: created });
    } catch (err) {
      next(err);
    }
  }
);

purchasesRouter.get(
  '/receipts',
  requirePermission(PERMISSIONS.PURCHASES_READ),
  enforceBranchScope,
  async (req, res, next) => {
    try {
      const data = await PurchasesService.listReceipts(req.branchScopeId);
      res.status(200).json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }
);

purchasesRouter.post(
  '/receipts',
  requirePermission(PERMISSIONS.PURCHASES_WRITE),
  enforceBranchScope,
  validateRequest({ body: createPurchaseReceiptSchema }),
  async (req, res, next) => {
    try {
      const created = await PurchasesService.postPurchaseReceipt(req.body, req.auth!, req.ip);
      res.status(201).json({ success: true, data: created });
    } catch (err) {
      next(err);
    }
  }
);

purchasesRouter.post(
  '/returns',
  requirePermission(PERMISSIONS.PURCHASES_WRITE),
  validateRequest({ body: createPurchaseReturnSchema }),
  async (req, res, next) => {
    try {
      const created = await PurchasesService.postPurchaseReturn(req.body, req.auth!, req.ip);
      res.status(201).json({ success: true, data: created });
    } catch (err) {
      next(err);
    }
  }
);

purchasesRouter.post(
  '/payments',
  requirePermission(PERMISSIONS.PURCHASES_PAY),
  validateRequest({ body: createSupplierPaymentSchema }),
  async (req, res, next) => {
    try {
      const created = await PurchasesService.recordSupplierPayment(req.body, req.auth!, req.ip);
      res.status(201).json({ success: true, data: created });
    } catch (err) {
      next(err);
    }
  }
);

purchasesRouter.get(
  '/reports/suppliers',
  requirePermission(PERMISSIONS.PURCHASES_READ),
  async (_req, res, next) => {
    try {
      const data = await PurchasesService.getSupplierPerformanceReport();
      res.status(200).json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }
);
