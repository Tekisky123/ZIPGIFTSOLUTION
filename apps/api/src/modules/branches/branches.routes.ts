import { Router } from 'express';
import { prisma } from '@gso/database';
import { PERMISSIONS, PORTALS } from '@gso/shared';
import { createBranchSchema } from '@gso/validations';
import {
  authenticate,
  enforceBranchScope,
  requirePermission,
  requirePortal,
} from '../../middleware/auth.js';
import { validateRequest } from '../../middleware/validate.js';
import { ResponseCache } from '../../config/cache.js';
import { AuditService } from '../audit/audit.service.js';

export const branchesRouter: Router = Router();

branchesRouter.use(authenticate, requirePortal(PORTALS.ADMIN, PORTALS.POS));

branchesRouter.get(
  '/',
  requirePermission(PERMISSIONS.BRANCHES_READ, PERMISSIONS.POS_OPERATE),
  enforceBranchScope,
  async (req, res, next) => {
    try {
      const branches = await ResponseCache.getOrSet(
        `branches:${req.branchScopeId ?? 'ALL'}`,
        60_000,
        () =>
          prisma.branch.findMany({
            where: {
              deletedAt: null,
              isActive: true,
              ...(req.branchScopeId ? { id: req.branchScopeId } : {}),
            },
            include: {
              warehouses: { where: { isActive: true } },
              cashRegisters: { where: { isActive: true } },
            },
            orderBy: [{ isDefault: 'desc' }, { name: 'asc' }],
          })
      );
      res.status(200).json({ success: true, data: branches });
    } catch (err) {
      next(err);
    }
  }
);

branchesRouter.post(
  '/',
  requirePortal(PORTALS.ADMIN),
  requirePermission(PERMISSIONS.BRANCHES_MANAGE),
  validateRequest({ body: createBranchSchema }),
  async (req, res, next) => {
    try {
      const created = await prisma.$transaction(async (tx) => {
        const branch = await tx.branch.create({
          data: req.body,
        });
        await tx.warehouse.create({
          data: {
            branchId: branch.id,
            code: `${branch.code}-MAIN`,
            name: `${branch.name} Primary Stock`,
            isPrimaryForBranch: true,
          },
        });
        await tx.cashRegister.create({
          data: {
            branchId: branch.id,
            code: `${branch.code}-REG01`,
            name: 'Counter Register 1',
          },
        });
        return branch;
      });

      await AuditService.record({
        actorUserId: req.auth!.sub,
        branchId: created.id,
        action: 'BRANCH_CREATED',
        entityType: 'Branch',
        entityId: created.id,
        afterState: created,
        ipAddress: req.ip,
      });
      ResponseCache.invalidatePrefix('branches:');

      res.status(201).json({ success: true, data: created });
    } catch (err) {
      next(err);
    }
  }
);
