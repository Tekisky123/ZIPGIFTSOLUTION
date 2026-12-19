import { Router } from 'express';
import { z } from 'zod';
import { PERMISSIONS, PORTALS } from '@gso/shared';
import {
  LEGAL_PAGE_SLUGS,
  adminGrievanceQuerySchema,
  adminReplyGrievanceSchema,
  adminUpdateGrievanceSchema,
  submitGrievanceSchema,
  trackGrievanceSchema,
  updateBusinessComplianceSchema,
  updateLegalPageSchema,
  uploadGrievanceAttachmentSchema,
  uuidSchema,
  type LegalPageSlug,
} from '@gso/validations';
import { MediaStorageService } from '../../integrations/storage.js';
import { authenticate, requirePermission, requirePortal } from '../../middleware/auth.js';
import { validateRequest } from '../../middleware/validate.js';
import { COMPLIANCE_FAQS } from './compliance.defaults.js';
import { ComplianceService } from './compliance.service.js';

export const complianceRouter: Router = Router();

const slugParamsSchema = z.object({
  slug: z.enum(LEGAL_PAGE_SLUGS),
});

const localeQuerySchema = z.object({
  locale: z.string().trim().min(2).max(10).default('en'),
});

// ---------------------------------------------------------------------------
// Public Storefront Endpoints
// ---------------------------------------------------------------------------

complianceRouter.get('/business', async (_req, res, next) => {
  try {
    const data = await ComplianceService.getBusinessConfigWithStatus();
    res.status(200).json({
      success: true,
      data: {
        ...data,
        faqs: COMPLIANCE_FAQS,
      },
    });
  } catch (err) {
    next(err);
  }
});

complianceRouter.get(
  '/pages',
  validateRequest({ query: localeQuerySchema }),
  async (req, res, next) => {
    try {
      const locale = String(req.query.locale ?? 'en');
      const data = await ComplianceService.listLegalPages(locale);
      res.status(200).json({ success: true, data });
    } catch (err) {
      next(err);
    }
  },
);

complianceRouter.get(
  '/pages/:slug',
  validateRequest({ params: slugParamsSchema, query: localeQuerySchema }),
  async (req, res, next) => {
    try {
      const slug = String(req.params.slug) as LegalPageSlug;
      const locale = String(req.query.locale ?? 'en');
      const data = await ComplianceService.getPublicLegalPage(slug, locale);
      res.status(200).json({ success: true, data });
    } catch (err) {
      next(err);
    }
  },
);

complianceRouter.post(
  '/grievances/attachment',
  validateRequest({ body: uploadGrievanceAttachmentSchema }),
  async (req, res, next) => {
    try {
      const origin = `${req.protocol}://${req.get('host')}`;
      const saved = await MediaStorageService.saveBase64Attachment(req.body.dataUrl, origin);
      res.status(201).json({ success: true, data: saved });
    } catch (err) {
      next(err);
    }
  },
);

complianceRouter.post(
  '/grievances',
  validateRequest({ body: submitGrievanceSchema }),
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
      const data = await ComplianceService.submitGrievance(req.body, userId);
      res.status(201).json({ success: true, data });
    } catch (err) {
      next(err);
    }
  },
);

complianceRouter.get(
  '/grievances/track',
  validateRequest({ query: trackGrievanceSchema }),
  async (req, res, next) => {
    try {
      const data = await ComplianceService.trackGrievance(
        String(req.query.ticketNumber),
        String(req.query.verifier),
      );
      res.status(200).json({ success: true, data });
    } catch (err) {
      next(err);
    }
  },
);

complianceRouter.get('/my-grievances', authenticate, async (req, res, next) => {
  try {
    const data = await ComplianceService.listCustomerGrievances(req.auth!.sub);
    res.status(200).json({ success: true, data });
  } catch (err) {
    next(err);
  }
});

// ---------------------------------------------------------------------------
// Admin Legal, Business Config & Grievance Management
// ---------------------------------------------------------------------------

complianceRouter.get(
  '/admin/overview',
  authenticate,
  requirePortal(PORTALS.ADMIN),
  requirePermission(PERMISSIONS.ORDERS_READ),
  async (req, res, next) => {
    try {
      const locale = typeof req.query.locale === 'string' ? req.query.locale : 'en';
      const data = await ComplianceService.listLegalPages(locale);
      res.status(200).json({ success: true, data });
    } catch (err) {
      next(err);
    }
  },
);

complianceRouter.put(
  '/admin/business',
  authenticate,
  requirePortal(PORTALS.ADMIN),
  requirePermission(PERMISSIONS.CATALOG_WRITE),
  validateRequest({ body: updateBusinessComplianceSchema }),
  async (req, res, next) => {
    try {
      const data = await ComplianceService.updateBusinessConfig(req.body, req.auth!.sub, req.ip);
      res.status(200).json({ success: true, data });
    } catch (err) {
      next(err);
    }
  },
);

complianceRouter.put(
  '/admin/pages/:slug',
  authenticate,
  requirePortal(PORTALS.ADMIN),
  requirePermission(PERMISSIONS.CATALOG_WRITE),
  validateRequest({ params: slugParamsSchema, body: updateLegalPageSchema }),
  async (req, res, next) => {
    try {
      const slug = String(req.params.slug) as LegalPageSlug;
      const data = await ComplianceService.updateLegalPage(slug, req.body, req.auth!.sub, req.ip);
      res.status(200).json({ success: true, data });
    } catch (err) {
      next(err);
    }
  },
);

complianceRouter.get(
  '/admin/grievances',
  authenticate,
  requirePortal(PORTALS.ADMIN),
  requirePermission(PERMISSIONS.ORDERS_READ),
  validateRequest({ query: adminGrievanceQuerySchema }),
  async (req, res, next) => {
    try {
      const data = await ComplianceService.listAdminGrievances(req.query as never);
      res.status(200).json({ success: true, data });
    } catch (err) {
      next(err);
    }
  },
);

complianceRouter.get(
  '/admin/grievances/export.csv',
  authenticate,
  requirePortal(PORTALS.ADMIN),
  requirePermission(PERMISSIONS.ORDERS_READ),
  validateRequest({ query: adminGrievanceQuerySchema }),
  async (req, res, next) => {
    try {
      const csv = await ComplianceService.exportGrievancesCsv(req.query as never);
      const stamp = new Date().toISOString().slice(0, 10);
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="giftsolution-grievances-${stamp}.csv"`,
      );
      res.status(200).send(csv);
    } catch (err) {
      next(err);
    }
  },
);

complianceRouter.patch(
  '/admin/grievances/:id',
  authenticate,
  requirePortal(PORTALS.ADMIN),
  requirePermission(PERMISSIONS.ORDERS_PROCESS),
  validateRequest({ params: z.object({ id: uuidSchema }), body: adminUpdateGrievanceSchema }),
  async (req, res, next) => {
    try {
      const data = await ComplianceService.updateAdminGrievance(
        String(req.params.id),
        req.body,
        req.auth!.sub,
        req.ip,
      );
      res.status(200).json({ success: true, data });
    } catch (err) {
      next(err);
    }
  },
);

complianceRouter.post(
  '/admin/grievances/:id/notes',
  authenticate,
  requirePortal(PORTALS.ADMIN),
  requirePermission(PERMISSIONS.ORDERS_PROCESS),
  validateRequest({ params: z.object({ id: uuidSchema }), body: adminReplyGrievanceSchema }),
  async (req, res, next) => {
    try {
      const data = await ComplianceService.addAdminGrievanceNote(
        String(req.params.id),
        req.body,
        req.auth!.sub,
        req.ip,
      );
      res.status(201).json({ success: true, data });
    } catch (err) {
      next(err);
    }
  },
);
