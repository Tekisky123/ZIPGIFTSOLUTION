import { Router } from 'express';
import { z } from 'zod';
import { PERMISSIONS, PORTALS } from '@gso/shared';
import {
  cashMovementSchema,
  closeCashSessionSchema,
  openCashSessionSchema,
  posBatchSyncSchema,
  posCheckoutSchema,
  posReturnSchema,
  uuidSchema,
} from '@gso/validations';
import {
  authenticate,
  enforceBranchScope,
  requirePermission,
  requirePortal,
} from '../../middleware/auth.js';
import { validateRequest } from '../../middleware/validate.js';
import { PosService } from './pos.service.js';

export const posRouter: Router = Router();

posRouter.use(authenticate, requirePortal(PORTALS.POS, PORTALS.ADMIN));
posRouter.use(requirePermission(PERMISSIONS.POS_OPERATE));

posRouter.get('/sync/catalog', enforceBranchScope, async (req, res, next) => {
  try {
    const branchId = req.branchScopeId ?? (req.query.branchId as string);
    const data = await PosService.getCatalogSnapshot(branchId);
    res.status(200).json({ success: true, data });
  } catch (err) {
    next(err);
  }
});

posRouter.post(
  '/sync/batch',
  enforceBranchScope,
  validateRequest({ body: posBatchSyncSchema }),
  async (req, res, next) => {
    try {
      const data = await PosService.syncOfflineBatch(req.body, req.auth!, req.ip);
      res.status(200).json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }
);

posRouter.post(
  '/checkout',
  enforceBranchScope,
  validateRequest({ body: posCheckoutSchema }),
  async (req, res, next) => {
    try {
      const result = await PosService.checkout(req.body, req.auth!, { ipAddress: req.ip });
      res.status(201).json({ success: true, data: result });
    } catch (err) {
      next(err);
    }
  }
);

posRouter.get('/sales', enforceBranchScope, async (req, res, next) => {
  try {
    const branchId = req.branchScopeId ?? (req.query.branchId as string);
    const data = await PosService.listPosSales(branchId);
    res.status(200).json({ success: true, data });
  } catch (err) {
    next(err);
  }
});

posRouter.post(
  '/returns',
  enforceBranchScope,
  validateRequest({ body: posReturnSchema }),
  async (req, res, next) => {
    try {
      const data = await PosService.processPosReturn(req.body, req.auth!, req.ip);
      res.status(201).json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }
);

posRouter.get('/sessions/active', enforceBranchScope, async (req, res, next) => {
  try {
    const branchId = req.branchScopeId ?? (req.query.branchId as string);
    const data = await PosService.getActiveSession(branchId);
    res.status(200).json({ success: true, data });
  } catch (err) {
    next(err);
  }
});

posRouter.post(
  '/sessions/open',
  enforceBranchScope,
  validateRequest({ body: openCashSessionSchema }),
  async (req, res, next) => {
    try {
      const data = await PosService.openCashSession(req.body, req.auth!, req.ip);
      res.status(201).json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }
);

posRouter.post(
  '/sessions/:id/movement',
  validateRequest({ params: z.object({ id: uuidSchema }), body: cashMovementSchema }),
  async (req, res, next) => {
    try {
      const data = await PosService.recordCashMovement(String(req.params.id), req.body, req.auth!);
      res.status(201).json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }
);

posRouter.post(
  '/sessions/:id/close',
  requirePermission(PERMISSIONS.POS_CASH_CLOSE),
  validateRequest({ params: z.object({ id: uuidSchema }), body: closeCashSessionSchema }),
  async (req, res, next) => {
    try {
      const data = await PosService.closeCashSession(
        String(req.params.id),
        req.body,
        req.auth!,
        req.ip
      );
      res.status(200).json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }
);
