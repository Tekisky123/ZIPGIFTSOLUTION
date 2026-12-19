import { z } from 'zod';
import { indianPhoneSchema, paginationQuerySchema, uuidSchema } from './common.js';

export const GRIEVANCE_CATEGORIES = [
  'ORDER_NOT_DELIVERED',
  'DELAYED_DELIVERY',
  'DAMAGED_PRODUCT',
  'WRONG_PRODUCT_RECEIVED',
  'REFUND_PENDING',
  'PAYMENT_ISSUE',
  'CANCELLATION_REQUEST',
  'PRODUCT_QUALITY',
  'PRIVACY_CONCERN',
  'OTHER',
] as const;

export const GRIEVANCE_STATUSES = [
  'SUBMITTED',
  'ACKNOWLEDGED',
  'UNDER_REVIEW',
  'AWAITING_CUSTOMER_INFO',
  'RESOLVED',
  'CLOSED',
] as const;

export const LEGAL_PAGE_SLUGS = [
  'terms-and-conditions',
  'privacy-policy',
  'shipping-and-delivery',
  'cancellation-policy',
  'return-and-refund',
  'exchange-policy',
  'contact-us',
  'grievance-redressal',
  'business-information',
  'grievance-officer',
] as const;

export const updateBusinessComplianceSchema = z.object({
  legalBusinessName: z.string().trim().min(2).max(200),
  brandName: z.string().trim().min(2).max(150),
  entityType: z.string().trim().min(2).max(100).default('Indian Partnership Firm'),
  partnershipFirmAddress: z.string().trim().min(5).max(500),
  shopAddress: z.string().trim().min(5).max(500),
  businessEmail: z.string().trim().email().max(150).or(z.string().trim().min(3).max(150)),
  supportPhone: z.string().trim().min(5).max(40),
  grievanceOfficerName: z.string().trim().min(2).max(120),
  grievanceOfficerEmail: z.string().trim().email().max(150).or(z.string().trim().min(3).max(150)),
  grievanceOfficerPhone: z.string().trim().min(5).max(40),
  workingHours: z.string().trim().min(3).max(160),
  deliveryServiceAreas: z.string().trim().min(3).max(500),
  returnAddress: z.string().trim().min(5).max(500),
  fssaiNumber: z.string().trim().max(60).nullable().optional(),
  gstin: z.string().trim().max(30).nullable().optional(),
});

export const updateLegalPageSchema = z.object({
  title: z.string().trim().min(3).max(180),
  summary: z.string().trim().max(600).nullable().optional(),
  contentMarkdown: z.string().trim().min(20).max(50000),
  locale: z.string().trim().min(2).max(10).default('en'),
  isPublished: z.boolean().default(false),
  requiresReview: z.boolean().default(true),
  forcePublish: z.boolean().optional(),
});

export const submitGrievanceSchema = z.object({
  customerName: z.string().trim().min(2, 'Please enter your full name').max(120),
  customerEmail: z.string().trim().email('Please enter a valid registered email address').max(150),
  customerPhone: indianPhoneSchema,
  orderNumberRef: z.string().trim().max(60).optional(),
  category: z.enum(GRIEVANCE_CATEGORIES),
  subject: z.string().trim().min(4, 'Subject must be at least 4 characters').max(200),
  description: z.string().trim().min(15, 'Please provide full complaint details (min 15 chars)').max(5000),
  attachmentUrl: z
    .string()
    .trim()
    .max(500)
    .refine(
      (v) => v.startsWith('http://') || v.startsWith('https://') || v.startsWith('/'),
      'Invalid attachment URL',
    )
    .optional(),
});

export const uploadGrievanceAttachmentSchema = z.object({
  dataUrl: z
    .string()
    .trim()
    .regex(
      /^data:(image\/(?:jpeg|jpg|png|webp)|application\/pdf);base64,/i,
      'Only JPG, PNG, WebP images or PDF documents are supported',
    ),
});

export const adminGrievanceQuerySchema = paginationQuerySchema.extend({
  status: z.enum(GRIEVANCE_STATUSES).optional(),
  category: z.enum(GRIEVANCE_CATEGORIES).optional(),
  search: z.string().trim().max(100).optional(),
  ticketNumber: z.string().trim().max(40).optional(),
  orderNumberRef: z.string().trim().max(60).optional(),
  fromDate: z.string().trim().optional(),
  toDate: z.string().trim().optional(),
  overdueOnly: z.coerce.boolean().optional(),
});

export const adminUpdateGrievanceSchema = z.object({
  status: z.enum(GRIEVANCE_STATUSES).optional(),
  assignedToUserId: uuidSchema.nullable().optional(),
  internalNote: z.string().trim().min(2).max(2000).optional(),
});

export const adminReplyGrievanceSchema = z.object({
  message: z.string().trim().min(3).max(3000),
  status: z.enum(GRIEVANCE_STATUSES).optional(),
  isInternal: z.boolean().default(false),
  markAsAcknowledged: z.boolean().default(false),
});

export const trackGrievanceSchema = z.object({
  ticketNumber: z.string().trim().min(4).max(40),
  verifier: z.string().trim().min(3).max(150),
});

export type LegalPageSlug = (typeof LEGAL_PAGE_SLUGS)[number];
export type UpdateBusinessComplianceInput = z.infer<typeof updateBusinessComplianceSchema>;
export type UpdateLegalPageInput = z.infer<typeof updateLegalPageSchema>;
export type SubmitGrievanceInput = z.infer<typeof submitGrievanceSchema>;
export type AdminGrievanceQueryInput = z.infer<typeof adminGrievanceQuerySchema>;
export type AdminUpdateGrievanceInput = z.infer<typeof adminUpdateGrievanceSchema>;
export type AdminReplyGrievanceInput = z.infer<typeof adminReplyGrievanceSchema>;
