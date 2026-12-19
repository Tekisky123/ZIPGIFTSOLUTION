import { Router } from 'express';
import { z } from 'zod';
import { PERMISSIONS, PORTALS } from '@gso/shared';
import { uuidSchema } from '@gso/validations';
import { authenticate, requirePermission, requirePortal } from '../../middleware/auth.js';
import { validateRequest } from '../../middleware/validate.js';
import { NotificationsService } from './notifications.service.js';

export const notificationsRouter: Router = Router();

notificationsRouter.use(authenticate, requirePortal(PORTALS.ADMIN));

notificationsRouter.get(
  '/logs',
  requirePermission(PERMISSIONS.ORDERS_READ),
  async (_req, res, next) => {
    try {
      const data = await NotificationsService.listLogs();
      res.status(200).json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }
);

notificationsRouter.post(
  '/orders/:id/notify',
  requirePermission(PERMISSIONS.ORDERS_PROCESS, PERMISSIONS.ORDERS_DISPATCH),
  validateRequest({
    params: z.object({ id: uuidSchema }),
    body: z.object({
      event: z.enum([
        'ORDER_PLACED',
        'ORDER_CONFIRMED',
        'PAYMENT_CONFIRMED',
        'PACKING',
        'DISPATCHED',
        'OUT_FOR_DELIVERY',
        'DELIVERED',
        'CANCELLED',
      ]),
    }),
  }),
  async (req, res, next) => {
    try {
      const log = await NotificationsService.sendOrderEvent(String(req.params.id), req.body.event);
      res.status(200).json({ success: true, data: log });
    } catch (err) {
      next(err);
    }
  }
);

notificationsRouter.post(
  '/reminders/run',
  requirePermission(PERMISSIONS.ANALYTICS_OWNER),
  async (_req, res, next) => {
    try {
      const summary = await NotificationsService.processUpcomingReminders();
      res.status(200).json({ success: true, data: summary });
    } catch (err) {
      next(err);
    }
  }
);
