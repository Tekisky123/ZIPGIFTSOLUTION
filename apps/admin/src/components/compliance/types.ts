export interface BusinessComplianceConfigDto {
  id: string;
  legalBusinessName: string;
  brandName: string;
  entityType: string;
  partnershipFirmAddress: string;
  shopAddress: string;
  businessEmail: string;
  supportPhone: string;
  grievanceOfficerName: string;
  grievanceOfficerEmail: string;
  grievanceOfficerPhone: string;
  workingHours: string;
  deliveryServiceAreas: string;
  returnAddress: string;
  fssaiNumber: string | null;
  gstin: string | null;
  updatedAt: string;
}

export interface ComplianceStatusDto {
  isBusinessInfoComplete: boolean;
  missingMandatoryFields: Array<{ key: string; label: string }>;
  pendingOptionalDisclosures: Array<{ key: string; label: string; note: string }>;
  smtpEmailConfigured: boolean;
}

export interface LegalPageDto {
  id: string;
  slug: string;
  locale: string;
  title: string;
  summary: string | null;
  contentMarkdown: string;
  renderedMarkdown: string;
  version: number;
  isPublished: boolean;
  requiresReview: boolean;
  publishedAt: string | null;
  updatedAt: string;
}

export interface GrievanceNoteDto {
  id: string;
  actorType: string;
  isInternal: boolean;
  statusChangedTo: string | null;
  message: string;
  createdAt: string;
  actor?: { id: string; fullName: string; email: string } | null;
}

export interface GrievanceTicketDto {
  id: string;
  ticketNumber: string;
  orderId: string | null;
  orderNumberRef: string | null;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  category: string;
  subject: string;
  description: string;
  attachmentUrl: string | null;
  status: string;
  assignedToUserId: string | null;
  assignedToAdmin?: { id: string; fullName: string; email: string } | null;
  submittedAt: string;
  acknowledgementDueAt: string;
  acknowledgedAt: string | null;
  resolutionDueAt: string;
  resolvedAt: string | null;
  closedAt: string | null;
  notes: GrievanceNoteDto[];
  sla: {
    ackOverdue: boolean;
    ackDueSoon: boolean;
    resolutionOverdue: boolean;
    resolutionDueSoon: boolean;
    isAnyOverdue: boolean;
    isAnyDueSoon: boolean;
  };
}

export interface GrievanceAlertsDto {
  totalOpen: number;
  ackOverdueCount: number;
  ackDueSoonCount: number;
  resolutionOverdueCount: number;
  resolutionDueSoonCount: number;
}
