import express, { Router } from 'express';
import { z } from 'zod';
import { ORDER_STATUSES, PERMISSIONS, PORTALS } from '@gso/shared';
import {
  approveCustomQuoteSchema,
  createCustomSampleSchema,
  createShipmentSchema,
  paginationQuerySchema,
  processRefundSchema,
  transitionOrderStatusSchema,
  updateCustomSampleSchema,
  uuidSchema,
} from '@gso/validations';
import { MediaStorageService } from '../../integrations/storage.js';
import {
  authenticate,
  enforceBranchScope,
  requirePermission,
  requirePortal,
} from '../../middleware/auth.js';
import { validateRequest } from '../../middleware/validate.js';
import { CustomQuotesService } from '../storefront/custom-quotes.service.js';
import { SamplesService } from '../storefront/samples.service.js';
import { OrdersService } from './orders.service.js';

export const ordersRouter: Router = Router();

ordersRouter.use(authenticate, requirePortal(PORTALS.ADMIN));

const listOrdersQuery = paginationQuerySchema.extend({
  channel: z.enum(['ONLINE', 'POS']).optional(),
  status: z.enum(ORDER_STATUSES).optional(),
});

ordersRouter.get(
  '/',
  requirePermission(PERMISSIONS.ORDERS_READ),
  enforceBranchScope,
  validateRequest({ query: listOrdersQuery }),
  async (req, res, next) => {
    try {
      const q = req.query as unknown as z.infer<typeof listOrdersQuery>;
      const result = await OrdersService.listOrders({
        branchId: req.branchScopeId,
        channel: q.channel,
        status: q.status,
        page: q.page,
        limit: q.limit,
      });
      res.status(200).json({ success: true, data: result.items, meta: result.meta });
    } catch (err) {
      next(err);
    }
  }
);

// Studio Sample Gallery Management (Admin upload photos/videos for Storefront Custom Hamper)
ordersRouter.get(
  '/custom-samples',
  requirePermission(PERMISSIONS.ORDERS_READ),
  async (_req, res, next) => {
    try {
      const data = await SamplesService.listAdminSamples();
      res.status(200).json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }
);

ordersRouter.post(
  '/custom-samples/upload',
  requirePermission(PERMISSIONS.CATALOG_WRITE),
  express.raw({
    type: [
      'image/jpeg',
      'image/jpg',
      'image/png',
      'image/webp',
      'video/mp4',
      'video/webm',
      'video/quicktime',
    ],
    limit: '30mb',
  }),
  async (req, res, next) => {
    try {
      const originUrl = `${req.protocol}://${req.get('host') ?? 'localhost:4000'}`;
      const mimeType = req.header('content-type') ?? '';
      const saved = await MediaStorageService.saveSampleMediaBuffer(
        req.body as Buffer,
        mimeType,
        originUrl
      );
      res.status(201).json({ success: true, data: saved });
    } catch (err) {
      next(err);
    }
  }
);

ordersRouter.post(
  '/custom-samples',
  requirePermission(PERMISSIONS.CATALOG_WRITE),
  validateRequest({ body: createCustomSampleSchema }),
  async (req, res, next) => {
    try {
      const data = await SamplesService.createSample(req.body, req.auth!.sub);
      res.status(201).json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }
);

ordersRouter.patch(
  '/custom-samples/:id',
  requirePermission(PERMISSIONS.CATALOG_WRITE),
  validateRequest({ params: z.object({ id: uuidSchema }), body: updateCustomSampleSchema }),
  async (req, res, next) => {
    try {
      const data = await SamplesService.updateSample(String(req.params.id), req.body);
      res.status(200).json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }
);

ordersRouter.delete(
  '/custom-samples/:id',
  requirePermission(PERMISSIONS.CATALOG_WRITE),
  validateRequest({ params: z.object({ id: uuidSchema }) }),
  async (req, res, next) => {
    try {
      const data = await SamplesService.deleteSample(String(req.params.id));
      res.status(200).json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }
);

ordersRouter.get(
  '/custom-quotes',
  requirePermission(PERMISSIONS.ORDERS_READ),
  async (req, res, next) => {
    try {
      const status =
        typeof req.query.status === 'string' &&
        ['PENDING_QUOTE', 'QUOTED_APPROVED', 'CONVERTED_TO_ORDER', 'REJECTED'].includes(req.query.status)
          ? (req.query.status as
              | 'PENDING_QUOTE'
              | 'QUOTED_APPROVED'
              | 'CONVERTED_TO_ORDER'
              | 'REJECTED')
          : undefined;
      const data = await CustomQuotesService.listAdminQuotes(status);
      res.status(200).json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }
);

ordersRouter.post(
  '/custom-quotes/:id/approve',
  requirePermission(PERMISSIONS.ORDERS_PROCESS),
  validateRequest({ params: z.object({ id: uuidSchema }), body: approveCustomQuoteSchema }),
  async (req, res, next) => {
    try {
      const updated = await CustomQuotesService.approveQuoteWithAmount(
        String(req.params.id),
        req.body,
        req.auth!.sub,
        req.ip
      );
      res.status(200).json({ success: true, data: updated });
    } catch (err) {
      next(err);
    }
  }
);

ordersRouter.post(
  '/custom-quotes/:id/reject',
  requirePermission(PERMISSIONS.ORDERS_PROCESS),
  validateRequest({
    params: z.object({ id: uuidSchema }),
    body: z.object({ reason: z.string().trim().min(2).max(300) }),
  }),
  async (req, res, next) => {
    try {
      const updated = await CustomQuotesService.rejectQuote(
        String(req.params.id),
        req.body.reason,
        req.auth!.sub,
        req.ip
      );
      res.status(200).json({ success: true, data: updated });
    } catch (err) {
      next(err);
    }
  }
);

ordersRouter.post(
  '/shipments',
  requirePermission(PERMISSIONS.ORDERS_DISPATCH, PERMISSIONS.ORDERS_PACK),
  validateRequest({ body: createShipmentSchema }),
  async (req, res, next) => {
    try {
      const shipment = await OrdersService.createShipment(req.body, req.auth!, req.ip);
      res.status(201).json({ success: true, data: shipment });
    } catch (err) {
      next(err);
    }
  }
);

ordersRouter.post(
  '/:id/status',
  requirePermission(
    PERMISSIONS.ORDERS_PROCESS,
    PERMISSIONS.ORDERS_PACK,
    PERMISSIONS.ORDERS_DISPATCH,
    PERMISSIONS.ORDERS_CANCEL
  ),
  validateRequest({ params: z.object({ id: uuidSchema }), body: transitionOrderStatusSchema }),
  async (req, res, next) => {
    try {
      const updated = await OrdersService.transitionStatus(
        String(req.params.id),
        req.body.toStatus,
        req.body.note,
        req.auth!,
        req.ip
      );
      res.status(200).json({ success: true, data: updated });
    } catch (err) {
      next(err);
    }
  }
);

ordersRouter.post(
  '/:id/refund',
  requirePermission(PERMISSIONS.ORDERS_REFUND),
  validateRequest({ params: z.object({ id: uuidSchema }), body: processRefundSchema }),
  async (req, res, next) => {
    try {
      const refund = await OrdersService.processRefund(
        String(req.params.id),
        req.body,
        req.auth!,
        req.ip
      );
      res.status(201).json({ success: true, data: refund });
    } catch (err) {
      next(err);
    }
  }
);

ordersRouter.get(
  '/:id/invoice.pdf',
  requirePermission(PERMISSIONS.ORDERS_READ),
  validateRequest({ params: z.object({ id: uuidSchema }) }),
  async (req, res, next) => {
    try {
      const pdf = await OrdersService.getInvoicePdfBuffer(String(req.params.id));
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', `inline; filename="invoice-${String(req.params.id)}.pdf"`);
      res.status(200).send(pdf);
    } catch (err) {
      next(err);
    }
  }
);

ordersRouter.get(
  '/:id/shipping-label.pdf',
  requirePermission(PERMISSIONS.ORDERS_PACK, PERMISSIONS.ORDERS_DISPATCH),
  validateRequest({ params: z.object({ id: uuidSchema }) }),
  async (req, res, next) => {
    try {
      const pdf = await OrdersService.getShippingLabelPdfBuffer(String(req.params.id));
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', `inline; filename="label-${String(req.params.id)}.pdf"`);
      res.status(200).send(pdf);
    } catch (err) {
      next(err);
    }
  }
);
