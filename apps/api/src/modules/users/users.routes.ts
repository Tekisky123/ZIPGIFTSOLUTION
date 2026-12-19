import { Router } from 'express';
import { z } from 'zod';
import { PERMISSIONS, PORTALS } from '@gso/shared';
import {
  createStaffSchema,
  paginationQuerySchema,
  updateStaffSchema,
  uuidSchema,
} from '@gso/validations';
import {
  authenticate,
  enforceBranchScope,
  requirePermission,
  requirePortal,
} from '../../middleware/auth.js';
import { validateRequest } from '../../middleware/validate.js';
import { UsersService } from './users.service.js';

export const usersRouter: Router = Router();

usersRouter.use(authenticate, requirePortal(PORTALS.ADMIN));

usersRouter.get(
  '/',
  requirePermission(PERMISSIONS.USERS_READ),
  enforceBranchScope,
  validateRequest({ query: paginationQuerySchema }),
  async (req, res, next) => {
    try {
      const { page, limit, search } = req.query as unknown as {
        page: number;
        limit: number;
        search?: string;
      };
      const result = await UsersService.listStaff({
        page,
        limit,
        search,
        branchId: req.branchScopeId,
      });
      res.status(200).json({ success: true, data: result.items, meta: result.meta });
    } catch (err) {
      next(err);
    }
  }
);

usersRouter.post(
  '/',
  requirePermission(PERMISSIONS.USERS_MANAGE),
  validateRequest({ body: createStaffSchema }),
  async (req, res, next) => {
    try {
      const created = await UsersService.createStaff(req.body, req.auth!, req.ip);
      res.status(201).json({ success: true, data: created });
    } catch (err) {
      next(err);
    }
  }
);

usersRouter.patch(
  '/:id',
  requirePermission(PERMISSIONS.USERS_MANAGE),
  validateRequest({ params: z.object({ id: uuidSchema }), body: updateStaffSchema }),
  async (req, res, next) => {
    try {
      const updated = await UsersService.updateStaff(String(req.params.id), req.body, req.auth!, req.ip);
      res.status(200).json({ success: true, data: updated });
    } catch (err) {
      next(err);
    }
  }
);

usersRouter.post(
  '/:id/revoke-sessions',
  requirePermission(PERMISSIONS.USERS_MANAGE),
  validateRequest({ params: z.object({ id: uuidSchema }) }),
  async (req, res, next) => {
    try {
      const result = await UsersService.revokeAllUserSessions(
        String(req.params.id),
        req.auth!.sub,
        req.ip
      );
      res.status(200).json({ success: true, data: result });
    } catch (err) {
      next(err);
    }
  }
);

usersRouter.get(
  '/:id/login-history',
  requirePermission(PERMISSIONS.USERS_READ),
  validateRequest({ params: z.object({ id: uuidSchema }), query: paginationQuerySchema }),
  async (req, res, next) => {
    try {
      const { page, limit } = req.query as unknown as { page: number; limit: number };
      const result = await UsersService.getLoginHistory(String(req.params.id), page, limit);
      res.status(200).json({ success: true, data: result.items, meta: result.meta });
    } catch (err) {
      next(err);
    }
  }
);
