import crypto from 'node:crypto';
import { prisma, type BusinessComplianceConfig, type GrievanceCategory, type GrievanceStatus, type Prisma } from '@gso/database';
import { AppError, ErrorCodes } from '@gso/shared';
import type {
  AdminGrievanceQueryInput,
  AdminReplyGrievanceInput,
  AdminUpdateGrievanceInput,
  LegalPageSlug,
  SubmitGrievanceInput,
  UpdateBusinessComplianceInput,
  UpdateLegalPageInput,
} from '@gso/validations';
import { EmailAdapter } from '../../integrations/email.adapter.js';
import { AuditService } from '../audit/audit.service.js';
import {
  COMPLIANCE_FAQS,
  COMPLIANCE_FIELDS_META,
  DEFAULT_BUSINESS_CONFIG,
  DEFAULT_LEGAL_PAGES,
} from './compliance.defaults.js';

function addOneMonth(date: Date): Date {
  const target = new Date(date.getTime());
  const originalDay = target.getDate();
  target.setMonth(target.getMonth() + 1);
  // Clamp month overflow (e.g. Jan 31 -> Feb 28/29)
  if (target.getDate() < originalDay) {
    target.setDate(0);
  }
  return target;
}

function isPlaceholderOrEmpty(value: string | null | undefined): boolean {
  if (!value) return true;
  const trimmed = value.trim();
  return trimmed.length === 0 || trimmed.toUpperCase().includes('[PENDING VERIFICATION');
}

function generateTicketNumber(now = new Date()): string {
  const yy = String(now.getFullYear()).slice(-2);
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  const rand = crypto.randomBytes(2).toString('hex').toUpperCase();
  return `GSO-GRV-${yy}${mm}${dd}-${rand}`;
}

function csvCell(value: string | number | boolean | null | undefined): string {
  const raw = value === null || value === undefined ? '' : String(value);
  const escaped = raw.replace(/"/g, '""');
  return `"${escaped}"`;
}

export function computeComplianceStatus(config: BusinessComplianceConfig) {
  const missingMandatoryFields = COMPLIANCE_FIELDS_META.filter(
    (field) => field.mandatory && isPlaceholderOrEmpty(config[field.key] as string | null | undefined),
  ).map((field) => ({ key: field.key, label: field.label }));

  const pendingOptionalDisclosures: Array<{ key: string; label: string; note: string }> = [];
  if (isPlaceholderOrEmpty(config.gstin)) {
    pendingOptionalDisclosures.push({
      key: 'gstin',
      label: 'GSTIN',
      note: 'Not yet entered — display if GST registered or applicable under GST threshold rules.',
    });
  }
  if (isPlaceholderOrEmpty(config.fssaiNumber)) {
    pendingOptionalDisclosures.push({
      key: 'fssaiNumber',
      label: 'FSSAI Registration / Licence',
      note: 'Not yet entered — required before selling chocolates or packaged food online where applicable.',
    });
  }

  return {
    isBusinessInfoComplete: missingMandatoryFields.length === 0,
    missingMandatoryFields,
    pendingOptionalDisclosures,
    smtpEmailConfigured: EmailAdapter.isConfigured(),
  };
}

export function renderLegalMarkdown(markdown: string, config: BusinessComplianceConfig): string {
  const gstinDisplay = isPlaceholderOrEmpty(config.gstin)
    ? '[Not Yet Entered / Verification Pending — Required if GST-registered]'
    : config.gstin!;
  const fssaiDisplay = isPlaceholderOrEmpty(config.fssaiNumber)
    ? '[Not Yet Entered / Verification Pending — Applicable FSSAI Registration/Licence required for chocolates & packaged food]'
    : config.fssaiNumber!;

  const tokens: Record<string, string> = {
    legalBusinessName: config.legalBusinessName,
    brandName: config.brandName,
    entityType: config.entityType,
    partnershipFirmAddress: config.partnershipFirmAddress,
    shopAddress: config.shopAddress,
    businessEmail: config.businessEmail,
    supportPhone: config.supportPhone,
    grievanceOfficerName: config.grievanceOfficerName,
    grievanceOfficerEmail: config.grievanceOfficerEmail,
    grievanceOfficerPhone: config.grievanceOfficerPhone,
    workingHours: config.workingHours,
    deliveryServiceAreas: config.deliveryServiceAreas,
    returnAddress: config.returnAddress,
    gstinDisplay,
    fssaiDisplay,
  };

  return markdown.replace(/\{\{(\w+)\}\}/g, (_match, key: string) => tokens[key] ?? '');
}

function computeSlaFlags(
  ticket: {
    status: GrievanceStatus;
    acknowledgedAt: Date | null;
    acknowledgementDueAt: Date;
    resolutionDueAt: Date;
  },
  now = new Date(),
) {
  const nowMs = now.getTime();
  const isClosedOrResolved = ticket.status === 'RESOLVED' || ticket.status === 'CLOSED';
  const needsAck = ticket.status === 'SUBMITTED' && !ticket.acknowledgedAt;

  const ackRemainingMs = ticket.acknowledgementDueAt.getTime() - nowMs;
  const resRemainingMs = ticket.resolutionDueAt.getTime() - nowMs;

  const ackOverdue = needsAck && ackRemainingMs < 0;
  const ackDueSoon = needsAck && !ackOverdue && ackRemainingMs <= 12 * 3600 * 1000;

  const resolutionOverdue = !isClosedOrResolved && resRemainingMs < 0;
  const resolutionDueSoon =
    !isClosedOrResolved && !resolutionOverdue && resRemainingMs <= 5 * 24 * 3600 * 1000;

  return {
    ackOverdue,
    ackDueSoon,
    resolutionOverdue,
    resolutionDueSoon,
    isAnyOverdue: ackOverdue || resolutionOverdue,
    isAnyDueSoon: ackDueSoon || resolutionDueSoon,
  };
}

export const ComplianceService = {
  async ensureInitialized() {
    let config = await prisma.businessComplianceConfig.findFirst({
      orderBy: { createdAt: 'asc' },
    });

    if (!config) {
      config = await prisma.businessComplianceConfig.create({
        data: DEFAULT_BUSINESS_CONFIG,
      });
    }

    const existingPages = await prisma.legalPage.findMany({
      where: { locale: 'en' },
      select: { slug: true },
    });
    const existingSlugs = new Set(existingPages.map((p) => p.slug));

    const missingSeeds = DEFAULT_LEGAL_PAGES.filter((seed) => !existingSlugs.has(seed.slug));
    if (missingSeeds.length > 0) {
      await prisma.legalPage.createMany({
        data: missingSeeds.map((seed) => ({
          slug: seed.slug,
          locale: 'en',
          title: seed.title,
          summary: seed.summary,
          contentMarkdown: seed.contentMarkdown,
          version: 1,
          isPublished: false,
          requiresReview: seed.requiresReview,
        })),
        skipDuplicates: true,
      });
    }

    return config;
  },

  async getBusinessConfigWithStatus() {
    const config = await this.ensureInitialized();
    const complianceStatus = computeComplianceStatus(config);
    return { config, complianceStatus };
  },

  async updateBusinessConfig(
    input: UpdateBusinessComplianceInput,
    actorUserId: string,
    ipAddress?: string,
  ) {
    const existing = await this.ensureInitialized();

    const updated = await prisma.businessComplianceConfig.update({
      where: { id: existing.id },
      data: {
        legalBusinessName: input.legalBusinessName.trim(),
        brandName: input.brandName.trim(),
        entityType: input.entityType.trim(),
        partnershipFirmAddress: input.partnershipFirmAddress.trim(),
        shopAddress: input.shopAddress.trim(),
        businessEmail: input.businessEmail.trim(),
        supportPhone: input.supportPhone.trim(),
        grievanceOfficerName: input.grievanceOfficerName.trim(),
        grievanceOfficerEmail: input.grievanceOfficerEmail.trim(),
        grievanceOfficerPhone: input.grievanceOfficerPhone.trim(),
        workingHours: input.workingHours.trim(),
        deliveryServiceAreas: input.deliveryServiceAreas.trim(),
        returnAddress: input.returnAddress.trim(),
        fssaiNumber: input.fssaiNumber?.trim() || null,
        gstin: input.gstin?.trim() || null,
        updatedByUserId: actorUserId,
      },
    });

    await AuditService.record({
      actorUserId,
      action: 'COMPLIANCE_BUSINESS_CONFIG_UPDATED',
      entityType: 'BusinessComplianceConfig',
      entityId: updated.id,
      beforeState: existing,
      afterState: updated,
      ipAddress: ipAddress ?? null,
    });

    return {
      config: updated,
      complianceStatus: computeComplianceStatus(updated),
    };
  },

  async listLegalPages(locale = 'en') {
    const config = await this.ensureInitialized();
    const pages = await prisma.legalPage.findMany({
      where: { locale },
      orderBy: { title: 'asc' },
    });

    return {
      config,
      complianceStatus: computeComplianceStatus(config),
      pages: pages.map((page) => ({
        ...page,
        renderedMarkdown: renderLegalMarkdown(page.contentMarkdown, config),
      })),
    };
  },

  async getPublicLegalPage(slug: LegalPageSlug, locale = 'en') {
    const config = await this.ensureInitialized();
    const page =
      (await prisma.legalPage.findUnique({
        where: { slug_locale: { slug, locale } },
      })) ??
      (await prisma.legalPage.findUnique({
        where: { slug_locale: { slug, locale: 'en' } },
      }));

    if (!page) {
      throw new AppError('Legal document not found', 404, ErrorCodes.NOT_FOUND);
    }

    const complianceStatus = computeComplianceStatus(config);

    return {
      page: {
        id: page.id,
        slug: page.slug,
        locale: page.locale,
        title: page.title,
        summary: page.summary,
        contentMarkdown: page.contentMarkdown,
        renderedMarkdown: renderLegalMarkdown(page.contentMarkdown, config),
        version: page.version,
        isPublished: page.isPublished,
        requiresReview: page.requiresReview,
        publishedAt: page.publishedAt,
        updatedAt: page.updatedAt,
      },
      businessConfig: config,
      complianceStatus,
      faqs: COMPLIANCE_FAQS,
    };
  },

  async updateLegalPage(
    slug: LegalPageSlug,
    input: UpdateLegalPageInput,
    actorUserId: string,
    ipAddress?: string,
  ) {
    const config = await this.ensureInitialized();
    const complianceStatus = computeComplianceStatus(config);

    if (input.isPublished && !complianceStatus.isBusinessInfoComplete) {
      const missingLabels = complianceStatus.missingMandatoryFields.map((f) => f.label).join(', ');
      throw new AppError(
        `Cannot publish legal page while mandatory business details remain incomplete: ${missingLabels}`,
        400,
        ErrorCodes.VALIDATION_ERROR,
        { missingMandatoryFields: complianceStatus.missingMandatoryFields },
      );
    }

    const existing = await prisma.legalPage.findUnique({
      where: { slug_locale: { slug, locale: input.locale } },
    });

    if (!existing) {
      throw new AppError('Legal page not found', 404, ErrorCodes.NOT_FOUND);
    }

    const contentChanged =
      existing.contentMarkdown !== input.contentMarkdown || existing.title !== input.title;
    const nextVersion = contentChanged ? existing.version + 1 : existing.version;

    const updated = await prisma.legalPage.update({
      where: { id: existing.id },
      data: {
        title: input.title.trim(),
        summary: input.summary?.trim() || null,
        contentMarkdown: input.contentMarkdown,
        requiresReview: input.requiresReview ?? existing.requiresReview,
        isPublished: input.isPublished ?? existing.isPublished,
        publishedAt:
          input.isPublished === true
            ? existing.publishedAt ?? new Date()
            : input.isPublished === false
              ? null
              : existing.publishedAt,
        version: nextVersion,
        updatedByUserId: actorUserId,
      },
    });

    await AuditService.record({
      actorUserId,
      action: 'LEGAL_PAGE_UPDATED',
      entityType: 'LegalPage',
      entityId: updated.id,
      beforeState: {
        version: existing.version,
        isPublished: existing.isPublished,
        requiresReview: existing.requiresReview,
      },
      afterState: {
        version: updated.version,
        isPublished: updated.isPublished,
        requiresReview: updated.requiresReview,
      },
      ipAddress: ipAddress ?? null,
    });

    return {
      ...updated,
      renderedMarkdown: renderLegalMarkdown(updated.contentMarkdown, config),
    };
  },

  async submitGrievance(input: SubmitGrievanceInput, userId?: string) {
    const config = await this.ensureInitialized();
    const submittedAt = new Date();
    const acknowledgementDueAt = new Date(submittedAt.getTime() + 48 * 3600 * 1000);
    const resolutionDueAt = addOneMonth(submittedAt);

    let customerId: string | null = null;
    if (userId) {
      const profile = await prisma.customerProfile.findUnique({
        where: { userId },
        select: { id: true },
      });
      customerId = profile?.id ?? null;
    } else {
      const profile = await prisma.customerProfile.findFirst({
        where: {
          OR: [{ email: input.customerEmail.trim() }, { phone: input.customerPhone.trim() }],
        },
        select: { id: true },
      });
      customerId = profile?.id ?? null;
    }

    let resolvedOrderId: string | null = null;
    let resolvedOrderNo: string | null = input.orderNumberRef?.trim() || null;

    if (resolvedOrderNo) {
      const isUuid =
        /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
          resolvedOrderNo,
        );
      const order = await prisma.order.findFirst({
        where: isUuid
          ? { id: resolvedOrderNo }
          : { orderNumber: { equals: resolvedOrderNo, mode: 'insensitive' } },
        select: { id: true, orderNumber: true },
      });
      if (order) {
        resolvedOrderId = order.id;
        resolvedOrderNo = order.orderNumber;
      }
    }

    const ticketNumber = generateTicketNumber(submittedAt);

    // IMPORTANT LEGAL RULE: Always start in SUBMITTED. Never set acknowledgedAt automatically.
    const ticket = await prisma.grievanceTicket.create({
      data: {
        ticketNumber,
        customerId,
        orderId: resolvedOrderId,
        orderNumberRef: resolvedOrderNo,
        customerName: input.customerName.trim(),
        customerEmail: input.customerEmail.trim(),
        customerPhone: input.customerPhone.trim(),
        category: input.category as GrievanceCategory,
        subject: input.subject.trim(),
        description: input.description.trim(),
        attachmentUrl: input.attachmentUrl || null,
        status: 'SUBMITTED',
        submittedAt,
        acknowledgementDueAt,
        resolutionDueAt,
        notes: {
          create: {
            actorType: 'CUSTOMER',
            actorUserId: userId ?? null,
            isInternal: false,
            statusChangedTo: 'SUBMITTED',
            message: 'Complaint submitted by customer through GiftSolutionsOnline Grievance Portal.',
          },
        },
      },
      include: {
        notes: { orderBy: { createdAt: 'asc' } },
      },
    });

    const emailText = [
      `Dear ${ticket.customerName},`,
      '',
      `We have received your grievance submission on ${config.brandName}.`,
      `Ticket Number: ${ticket.ticketNumber}`,
      ticket.orderNumberRef ? `Order Reference: ${ticket.orderNumberRef}` : null,
      `Category: ${ticket.category}`,
      `Subject: ${ticket.subject}`,
      `Submitted At: ${ticket.submittedAt.toISOString()}`,
      '',
      'Statutory Service Commitments:',
      `- Grievance Officer Review & Acknowledgement Target (within 48 hours): ${ticket.acknowledgementDueAt.toISOString()}`,
      `- Final Redressal Target (within 1 month): ${ticket.resolutionDueAt.toISOString()}`,
      '',
      'You can track the status of your ticket anytime at GiftSolutionsOnline Grievance Redressal page using your Ticket Number and registered email or phone number.',
      '',
      `Grievance Officer Contact: ${config.grievanceOfficerName} (${config.grievanceOfficerEmail})`,
    ]
      .filter(Boolean)
      .join('\n');

    const replyToEmail = isPlaceholderOrEmpty(config.grievanceOfficerEmail)
      ? undefined
      : config.grievanceOfficerEmail;

    const emailResult = await EmailAdapter.sendEmail({
      to: ticket.customerEmail,
      replyTo: replyToEmail,
      subject: `[${config.brandName}] Grievance Receipt Confirmed — Ticket ${ticket.ticketNumber}`,
      text: emailText,
    });

    await prisma.notificationLog.create({
      data: {
        channel: 'EMAIL',
        recipient: ticket.customerEmail,
        templateName: 'grievance_submission_receipt',
        messageText: emailText,
        referenceType: 'GRIEVANCE',
        referenceId: ticket.id,
        status: emailResult.sent ? 'SENT' : 'FAILED',
        providerMessageId: emailResult.providerMessageId ?? null,
        errorMessage: emailResult.error ?? null,
      },
    });

    await AuditService.record({
      actorUserId: userId ?? null,
      action: 'GRIEVANCE_SUBMITTED',
      entityType: 'GrievanceTicket',
      entityId: ticket.id,
      afterState: {
        ticketNumber: ticket.ticketNumber,
        category: ticket.category,
        status: ticket.status,
      },
    });

    return {
      ticket: {
        ...ticket,
        notes: ticket.notes.filter((n) => !n.isInternal),
        sla: computeSlaFlags(ticket),
      },
      emailReceiptStatus: emailResult,
    };
  },

  async trackGrievance(ticketNumber: string, verifier: string) {
    const cleanTicket = ticketNumber.trim().toUpperCase();
    const cleanVerifier = verifier.trim().toLowerCase();

    const ticket = await prisma.grievanceTicket.findFirst({
      where: { ticketNumber: cleanTicket },
      include: {
        notes: {
          where: { isInternal: false },
          orderBy: { createdAt: 'asc' },
          select: {
            id: true,
            actorType: true,
            statusChangedTo: true,
            message: true,
            createdAt: true,
          },
        },
        assignedToAdmin: {
          select: { fullName: true },
        },
      },
    });

    if (!ticket) {
      throw new AppError('Grievance ticket not found', 404, ErrorCodes.NOT_FOUND);
    }

    const emailMatches = ticket.customerEmail.toLowerCase() === cleanVerifier;
    const phoneDigits = cleanVerifier.replace(/[^\d]/g, '').slice(-10);
    const ticketPhoneDigits = ticket.customerPhone.replace(/[^\d]/g, '').slice(-10);
    const phoneMatches = phoneDigits.length === 10 && phoneDigits === ticketPhoneDigits;

    if (!emailMatches && !phoneMatches) {
      throw new AppError(
        'Ticket verification failed. Please enter the exact registered email or 10-digit phone number used at submission.',
        403,
        ErrorCodes.FORBIDDEN,
      );
    }

    return {
      id: ticket.id,
      ticketNumber: ticket.ticketNumber,
      orderNumberRef: ticket.orderNumberRef,
      category: ticket.category,
      subject: ticket.subject,
      description: ticket.description,
      status: ticket.status,
      assignedOfficer: ticket.assignedToAdmin?.fullName ?? null,
      submittedAt: ticket.submittedAt,
      acknowledgementDueAt: ticket.acknowledgementDueAt,
      acknowledgedAt: ticket.acknowledgedAt,
      resolutionDueAt: ticket.resolutionDueAt,
      resolvedAt: ticket.resolvedAt,
      closedAt: ticket.closedAt,
      notes: ticket.notes,
      sla: computeSlaFlags(ticket),
    };
  },

  async listCustomerGrievances(userId: string) {
    const profile = await prisma.customerProfile.findUnique({
      where: { userId },
      select: { id: true, email: true, phone: true },
    });
    if (!profile) return [];

    const tickets = await prisma.grievanceTicket.findMany({
      where: {
        OR: [
          { customerId: profile.id },
          ...(profile.email ? [{ customerEmail: profile.email }] : []),
          ...(profile.phone ? [{ customerPhone: profile.phone }] : []),
        ],
      },
      include: {
        notes: {
          where: { isInternal: false },
          orderBy: { createdAt: 'asc' },
          select: {
            id: true,
            actorType: true,
            statusChangedTo: true,
            message: true,
            createdAt: true,
          },
        },
      },
      orderBy: { submittedAt: 'desc' },
    });

    return tickets.map((t) => ({
      ...t,
      sla: computeSlaFlags(t),
    }));
  },

  buildAdminWhereClause(query: AdminGrievanceQueryInput): Prisma.GrievanceTicketWhereInput {
    const where: Prisma.GrievanceTicketWhereInput = {};

    if (query.status) {
      where.status = query.status as GrievanceStatus;
    }
    if (query.category) {
      where.category = query.category as GrievanceCategory;
    }

    const q = query.search?.trim() || query.ticketNumber?.trim() || query.orderNumberRef?.trim();
    if (q) {
      where.OR = [
        { ticketNumber: { contains: q, mode: 'insensitive' } },
        { orderNumberRef: { contains: q, mode: 'insensitive' } },
        { customerName: { contains: q, mode: 'insensitive' } },
        { customerEmail: { contains: q, mode: 'insensitive' } },
        { customerPhone: { contains: q } },
        { subject: { contains: q, mode: 'insensitive' } },
      ];
    }

    if (query.fromDate || query.toDate) {
      where.submittedAt = {};
      if (query.fromDate) {
        where.submittedAt.gte = new Date(`${query.fromDate}T00:00:00.000Z`);
      }
      if (query.toDate) {
        where.submittedAt.lte = new Date(`${query.toDate}T23:59:59.999Z`);
      }
    }

    return where;
  },

  async listAdminGrievances(query: AdminGrievanceQueryInput) {
    const where = this.buildAdminWhereClause(query);
    const now = new Date();

    const [allTickets, staffUsers] = await Promise.all([
      prisma.grievanceTicket.findMany({
        where,
        include: {
          assignedToAdmin: { select: { id: true, fullName: true, email: true } },
          notes: {
            orderBy: { createdAt: 'asc' },
            include: {
              actor: { select: { id: true, fullName: true, email: true } },
            },
          },
        },
        orderBy: { submittedAt: 'desc' },
      }),
      prisma.user.findMany({
        where: {
          isActive: true,
          roles: {
            some: {
              role: {
                code: { in: ['SUPER_ADMIN', 'OWNER', 'MANAGER', 'SALES_STAFF'] },
              },
            },
          },
        },
        select: { id: true, fullName: true, email: true },
        orderBy: { fullName: 'asc' },
      }),
    ]);

    const enriched = allTickets.map((t) => ({
      ...t,
      sla: computeSlaFlags(t, now),
    }));

    const filtered = query.overdueOnly ? enriched.filter((t) => t.sla.isAnyOverdue) : enriched;

    const alerts = {
      totalOpen: enriched.filter((t) => t.status !== 'RESOLVED' && t.status !== 'CLOSED').length,
      ackOverdueCount: enriched.filter((t) => t.sla.ackOverdue).length,
      ackDueSoonCount: enriched.filter((t) => t.sla.ackDueSoon).length,
      resolutionOverdueCount: enriched.filter((t) => t.sla.resolutionOverdue).length,
      resolutionDueSoonCount: enriched.filter((t) => t.sla.resolutionDueSoon).length,
    };

    return {
      tickets: filtered,
      alerts,
      assignableAdmins: staffUsers,
    };
  },

  async updateAdminGrievance(
    ticketId: string,
    input: AdminUpdateGrievanceInput,
    adminUserId: string,
    ipAddress?: string,
  ) {
    const existing = await prisma.grievanceTicket.findUnique({
      where: { id: ticketId },
    });
    if (!existing) {
      throw new AppError('Grievance ticket not found', 404, ErrorCodes.NOT_FOUND);
    }

    const now = new Date();
    const nextStatus = (input.status ?? existing.status) as GrievanceStatus;
    const statusChanged = nextStatus !== existing.status;

    const data: Prisma.GrievanceTicketUpdateInput = {};

    if (input.assignedToUserId !== undefined) {
      data.assignedToAdmin = input.assignedToUserId
        ? { connect: { id: input.assignedToUserId } }
        : { disconnect: true };
    }

    if (statusChanged) {
      data.status = nextStatus;
      // Record real human action timestamps strictly when each action happens
      if (nextStatus === 'ACKNOWLEDGED' && !existing.acknowledgedAt) {
        data.acknowledgedAt = now;
      } else if (nextStatus === 'RESOLVED') {
        if (!existing.acknowledgedAt) data.acknowledgedAt = now;
        if (!existing.resolvedAt) data.resolvedAt = now;
      } else if (nextStatus === 'CLOSED') {
        if (!existing.acknowledgedAt) data.acknowledgedAt = now;
        if (!existing.resolvedAt) data.resolvedAt = now;
        data.closedAt = now;
      }
    }

    const updated = await prisma.grievanceTicket.update({
      where: { id: ticketId },
      data,
      include: {
        assignedToAdmin: { select: { id: true, fullName: true, email: true } },
        notes: {
          orderBy: { createdAt: 'asc' },
          include: { actor: { select: { id: true, fullName: true, email: true } } },
        },
      },
    });

    const logMessageParts: string[] = [];
    if (statusChanged) {
      logMessageParts.push(`Status updated from ${existing.status} to ${nextStatus}.`);
    }
    if (
      input.assignedToUserId !== undefined &&
      input.assignedToUserId !== existing.assignedToUserId
    ) {
      logMessageParts.push(
        updated.assignedToAdmin
          ? `Assigned to ${updated.assignedToAdmin.fullName}.`
          : 'Unassigned administrator.',
      );
    }
    if (input.internalNote?.trim()) {
      logMessageParts.push(input.internalNote.trim());
    }

    if (logMessageParts.length > 0) {
      await prisma.grievanceNote.create({
        data: {
          ticketId: updated.id,
          actorType: 'ADMIN',
          actorUserId: adminUserId,
          isInternal: !statusChanged,
          statusChangedTo: statusChanged ? nextStatus : null,
          message: logMessageParts.join(' '),
        },
      });
    }

    await AuditService.record({
      actorUserId: adminUserId,
      action: 'GRIEVANCE_ADMIN_UPDATED',
      entityType: 'GrievanceTicket',
      entityId: updated.id,
      beforeState: {
        status: existing.status,
        assignedToUserId: existing.assignedToUserId,
      },
      afterState: {
        status: updated.status,
        assignedToUserId: updated.assignedToUserId,
      },
      ipAddress: ipAddress ?? null,
    });

    const reloaded = await prisma.grievanceTicket.findUniqueOrThrow({
      where: { id: updated.id },
      include: {
        assignedToAdmin: { select: { id: true, fullName: true, email: true } },
        notes: {
          orderBy: { createdAt: 'asc' },
          include: { actor: { select: { id: true, fullName: true, email: true } } },
        },
      },
    });

    return {
      ...reloaded,
      sla: computeSlaFlags(reloaded),
    };
  },

  async addAdminGrievanceNote(
    ticketId: string,
    input: AdminReplyGrievanceInput,
    adminUserId: string,
    ipAddress?: string,
  ) {
    const config = await this.ensureInitialized();
    const ticket = await prisma.grievanceTicket.findUnique({ where: { id: ticketId } });
    if (!ticket) {
      throw new AppError('Grievance ticket not found', 404, ErrorCodes.NOT_FOUND);
    }

    const now = new Date();
    let statusChangedTo: GrievanceStatus | null = null;

    if (!input.isInternal && input.markAsAcknowledged && ticket.status === 'SUBMITTED') {
      await prisma.grievanceTicket.update({
        where: { id: ticket.id },
        data: {
          status: 'ACKNOWLEDGED',
          acknowledgedAt: ticket.acknowledgedAt ?? now,
        },
      });
      statusChangedTo = 'ACKNOWLEDGED';
    }

    const note = await prisma.grievanceNote.create({
      data: {
        ticketId: ticket.id,
        actorType: 'ADMIN',
        actorUserId: adminUserId,
        isInternal: input.isInternal,
        statusChangedTo,
        message: input.message.trim(),
      },
      include: {
        actor: { select: { id: true, fullName: true, email: true } },
      },
    });

    let emailResult: Awaited<ReturnType<typeof EmailAdapter.sendEmail>> | null = null;
    if (!input.isInternal) {
      const replyToEmail = isPlaceholderOrEmpty(config.grievanceOfficerEmail)
        ? undefined
        : config.grievanceOfficerEmail;

      const emailText = [
        `Dear ${ticket.customerName},`,
        '',
        `Update regarding your ${config.brandName} Grievance Ticket: ${ticket.ticketNumber}`,
        '',
        input.message.trim(),
        '',
        `Current Status: ${statusChangedTo ?? ticket.status}`,
        `Grievance Officer: ${config.grievanceOfficerName} (${config.grievanceOfficerEmail})`,
      ].join('\n');

      emailResult = await EmailAdapter.sendEmail({
        to: ticket.customerEmail,
        replyTo: replyToEmail,
        subject: `[${config.brandName}] Update on Grievance Ticket ${ticket.ticketNumber}`,
        text: emailText,
      });

      await prisma.notificationLog.create({
        data: {
          channel: 'EMAIL',
          recipient: ticket.customerEmail,
          templateName: 'grievance_admin_reply',
          messageText: emailText,
          referenceType: 'GRIEVANCE',
          referenceId: ticket.id,
          status: emailResult.sent ? 'SENT' : 'FAILED',
          providerMessageId: emailResult.providerMessageId ?? null,
          errorMessage: emailResult.error ?? null,
        },
      });
    }

    await AuditService.record({
      actorUserId: adminUserId,
      action: input.isInternal ? 'GRIEVANCE_INTERNAL_NOTE_ADDED' : 'GRIEVANCE_CUSTOMER_REPLY_SENT',
      entityType: 'GrievanceTicket',
      entityId: ticket.id,
      afterState: {
        noteId: note.id,
        isInternal: input.isInternal,
        statusChangedTo,
      },
      ipAddress: ipAddress ?? null,
    });

    const reloaded = await prisma.grievanceTicket.findUniqueOrThrow({
      where: { id: ticket.id },
      include: {
        assignedToAdmin: { select: { id: true, fullName: true, email: true } },
        notes: {
          orderBy: { createdAt: 'asc' },
          include: { actor: { select: { id: true, fullName: true, email: true } } },
        },
      },
    });

    return {
      ticket: {
        ...reloaded,
        sla: computeSlaFlags(reloaded),
      },
      emailResult,
    };
  },

  async exportGrievancesCsv(query: AdminGrievanceQueryInput): Promise<string> {
    const { tickets } = await this.listAdminGrievances(query);

    const headers = [
      'Ticket Number',
      'Status',
      'Category',
      'Subject',
      'Customer Name',
      'Customer Email',
      'Customer Phone',
      'Order Reference',
      'Assigned Admin',
      'Submitted At',
      'Ack Due (48h)',
      'Acknowledged At',
      'Ack Overdue',
      'Resolution Due (1 Month)',
      'Resolved At',
      'Resolution Overdue',
      'Closed At',
    ];

    const lines = [headers.map(csvCell).join(',')];

    for (const t of tickets) {
      lines.push(
        [
          t.ticketNumber,
          t.status,
          t.category,
          t.subject,
          t.customerName,
          t.customerEmail,
          t.customerPhone,
          t.orderNumberRef ?? '',
          t.assignedToAdmin?.fullName ?? 'Unassigned',
          t.submittedAt.toISOString(),
          t.acknowledgementDueAt.toISOString(),
          t.acknowledgedAt ? t.acknowledgedAt.toISOString() : '',
          t.sla.ackOverdue ? 'YES' : 'NO',
          t.resolutionDueAt.toISOString(),
          t.resolvedAt ? t.resolvedAt.toISOString() : '',
          t.sla.resolutionOverdue ? 'YES' : 'NO',
          t.closedAt ? t.closedAt.toISOString() : '',
        ]
          .map(csvCell)
          .join(','),
      );
    }

    return `\uFEFF${lines.join('\r\n')}`;
  },
};
