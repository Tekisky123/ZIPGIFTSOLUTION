import { Router } from 'express';
import { z } from 'zod';
import { PERMISSIONS, PORTALS } from '@gso/shared';
import {
  authenticate,
  enforceBranchScope,
  requirePermission,
  requirePortal,
} from '../../middleware/auth.js';
import { validateRequest } from '../../middleware/validate.js';
import { AnalyticsService, type DatePreset } from './analytics.service.js';

export const analyticsRouter: Router = Router();

const ownerAnalyticsQuerySchema = z.object({
  preset: z
    .enum([
      'today',
      'yesterday',
      'last_7_days',
      'last_30_days',
      'this_month',
      'previous_month',
      'custom',
    ])
    .default('last_30_days'),
  fromDate: z.coerce.date().optional(),
  toDate: z.coerce.date().optional(),
});

analyticsRouter.get(
  '/owner-dashboard',
  authenticate,
  requirePortal(PORTALS.ADMIN),
  requirePermission(PERMISSIONS.ANALYTICS_OWNER, PERMISSIONS.FINANCE_VIEW_PROFIT),
  enforceBranchScope,
  validateRequest({ query: ownerAnalyticsQuerySchema }),
  async (req, res, next) => {
    try {
      const q = req.query as unknown as {
        preset: DatePreset;
        fromDate?: Date;
        toDate?: Date;
      };
      const data = await AnalyticsService.getOwnerDashboard({
        branchId: req.branchScopeId,
        preset: q.preset,
        fromDate: q.fromDate,
        toDate: q.toDate,
      });
      res.status(200).json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }
);
