import { Router } from 'express';
import { PERMISSIONS, PORTALS } from '@gso/shared';
import {
  createExpenseSchema,
  dailyClosingSchema,
  financePeriodQuerySchema,
} from '@gso/validations';
import {
  authenticate,
  enforceBranchScope,
  requirePermission,
  requirePortal,
} from '../../middleware/auth.js';
import { validateRequest } from '../../middleware/validate.js';
import { FinanceService } from './finance.service.js';

export const financeRouter: Router = Router();

financeRouter.use(authenticate, requirePortal(PORTALS.ADMIN));

financeRouter.get(
  '/expense-categories',
  requirePermission(PERMISSIONS.FINANCE_READ),
  async (_req, res, next) => {
    try {
      const data = await FinanceService.listExpenseCategories();
      res.status(200).json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }
);

financeRouter.get(
  '/expenses',
  requirePermission(PERMISSIONS.FINANCE_READ),
  enforceBranchScope,
  validateRequest({ query: financePeriodQuerySchema }),
  async (req, res, next) => {
    try {
      const q = req.query as { fromDate?: Date; toDate?: Date };
      const data = await FinanceService.listExpenses({
        branchId: req.branchScopeId,
        fromDate: q.fromDate,
        toDate: q.toDate,
      });
      res.status(200).json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }
);

financeRouter.post(
  '/expenses',
  requirePermission(PERMISSIONS.FINANCE_WRITE),
  enforceBranchScope,
  validateRequest({ body: createExpenseSchema }),
  async (req, res, next) => {
    try {
      const created = await FinanceService.createExpense(req.body, req.auth!, req.ip);
      res.status(201).json({ success: true, data: created });
    } catch (err) {
      next(err);
    }
  }
);

financeRouter.get(
  '/ledger',
  requirePermission(PERMISSIONS.FINANCE_READ),
  enforceBranchScope,
  async (req, res, next) => {
    try {
      const data = await FinanceService.listFinancialLedger(req.branchScopeId);
      res.status(200).json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }
);

financeRouter.get(
  '/pnl',
  requirePermission(PERMISSIONS.FINANCE_VIEW_PROFIT),
  enforceBranchScope,
  validateRequest({ query: financePeriodQuerySchema }),
  async (req, res, next) => {
    try {
      const q = req.query as { fromDate?: Date; toDate?: Date };
      const data = await FinanceService.getProfitAndLoss({
        branchId: req.branchScopeId,
        fromDate: q.fromDate,
        toDate: q.toDate,
      });
      res.status(200).json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }
);

financeRouter.get(
  '/gst-report',
  requirePermission(PERMISSIONS.FINANCE_READ),
  enforceBranchScope,
  validateRequest({ query: financePeriodQuerySchema }),
  async (req, res, next) => {
    try {
      const q = req.query as { fromDate?: Date; toDate?: Date };
      const data = await FinanceService.getGstReport({
        branchId: req.branchScopeId,
        fromDate: q.fromDate,
        toDate: q.toDate,
      });
      res.status(200).json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }
);

financeRouter.post(
  '/daily-closing',
  requirePermission(PERMISSIONS.FINANCE_WRITE, PERMISSIONS.POS_CASH_CLOSE),
  enforceBranchScope,
  validateRequest({ body: dailyClosingSchema }),
  async (req, res, next) => {
    try {
      const report = await FinanceService.createDailyClosing(
        req.body.branchId,
        req.body.closingDate,
        req.auth!,
        req.ip
      );
      res.status(201).json({ success: true, data: report });
    } catch (err) {
      next(err);
    }
  }
);
