import { Router } from 'express';
import { z } from 'zod';
import { PERMISSIONS, PORTALS } from '@gso/shared';
import { paginationQuerySchema, uuidSchema } from '@gso/validations';
import {
  authenticate,
  enforceBranchScope,
  requirePermission,
  requirePortal,
} from '../../middleware/auth.js';
import { validateRequest } from '../../middleware/validate.js';
import { AuditService } from '../audit/audit.service.js';

export const auditRouter: Router = Router();

const auditQuerySchema = paginationQuerySchema.extend({
  entityType: z.string().trim().max(60).optional(),
  actorUserId: uuidSchema.optional(),
});

auditRouter.get(
  '/',
  authenticate,
  requirePortal(PORTALS.ADMIN),
  requirePermission(PERMISSIONS.AUDIT_READ),
  enforceBranchScope,
  validateRequest({ query: auditQuerySchema }),
  async (req, res, next) => {
    try {
      const q = req.query as unknown as z.infer<typeof auditQuerySchema>;
      const result = await AuditService.list({
        page: q.page,
        limit: q.limit,
        entityType: q.entityType,
        actorUserId: q.actorUserId,
        branchId: req.branchScopeId ?? undefined,
      });
      res.status(200).json({ success: true, data: result.items, meta: result.meta });
    } catch (err) {
      next(err);
    }
  }
);
