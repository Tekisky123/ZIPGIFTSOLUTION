import { Router } from 'express';
import { z } from 'zod';
import { PERMISSIONS, PORTALS } from '@gso/shared';
import {
  createCouponSchema,
  spinWheelSchema,
  updateCouponSchema,
  uuidSchema,
  validateCouponSchema,
} from '@gso/validations';
import { authenticate, requirePermission, requirePortal } from '../../middleware/auth.js';
import { validateRequest } from '../../middleware/validate.js';
import { OffersService } from './offers.service.js';

export const offersRouter: Router = Router();

// Public storefront endpoints
offersRouter.get('/wheel', async (_req, res, next) => {
  try {
    const slices = await OffersService.getPublicWheelSlices();
    res.status(200).json({ success: true, data: slices });
  } catch (err) {
    next(err);
  }
});

offersRouter.post(
  '/spin',
  validateRequest({ body: spinWheelSchema }),
  async (req, res, next) => {
    try {
      let userId: string | undefined;
      if (req.header('authorization')?.startsWith('Bearer ')) {
        await new Promise<void>((resolve) => {
          authenticate(req, res, () => {
            userId = req.auth?.sub;
            resolve();
          });
        });
      }
      const result = await OffersService.spinWheel({
        sessionKey: req.body.sessionKey,
        userId,
      });
      res.status(200).json({ success: true, data: result });
    } catch (err) {
      next(err);
    }
  },
);

offersRouter.post(
  '/validate',
  validateRequest({ body: validateCouponSchema }),
  async (req, res, next) => {
    try {
      const { prisma } = await import('@gso/database');
      const result = await OffersService.evaluateCouponDiscount(prisma, req.body);
      res.status(200).json({ success: true, data: result });
    } catch (err) {
      next(err);
    }
  },
);

// Admin ERP Offer & Coupon Management
offersRouter.get(
  '/admin',
  authenticate,
  requirePortal(PORTALS.ADMIN),
  requirePermission(PERMISSIONS.CATALOG_READ),
  async (_req, res, next) => {
    try {
      const data = await OffersService.listAdminCoupons();
      res.status(200).json({ success: true, data });
    } catch (err) {
      next(err);
    }
  },
);

offersRouter.post(
  '/admin',
  authenticate,
  requirePortal(PORTALS.ADMIN),
  requirePermission(PERMISSIONS.CATALOG_WRITE),
  validateRequest({ body: createCouponSchema }),
  async (req, res, next) => {
    try {
      const created = await OffersService.createCoupon(req.body, req.auth!.sub, req.ip);
      res.status(201).json({ success: true, data: created });
    } catch (err) {
      next(err);
    }
  },
);

offersRouter.patch(
  '/admin/:id',
  authenticate,
  requirePortal(PORTALS.ADMIN),
  requirePermission(PERMISSIONS.CATALOG_WRITE),
  validateRequest({ params: z.object({ id: uuidSchema }), body: updateCouponSchema }),
  async (req, res, next) => {
    try {
      const updated = await OffersService.updateCoupon(
        String(req.params.id),
        req.body,
        req.auth!.sub,
        req.ip,
      );
      res.status(200).json({ success: true, data: updated });
    } catch (err) {
      next(err);
    }
  },
);
