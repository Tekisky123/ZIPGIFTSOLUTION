import { prisma, Prisma } from '@gso/database';

export interface RecordAuditInput {
  actorUserId?: string | null;
  branchId?: string | null;
  action: string;
  entityType: string;
  entityId: string;
  beforeState?: unknown;
  afterState?: unknown;
  metadata?: unknown;
  ipAddress?: string | null;
}

function toJsonValue(val: unknown): Prisma.InputJsonValue | undefined {
  if (val === undefined || val === null) return undefined;
  return JSON.parse(JSON.stringify(val)) as Prisma.InputJsonValue;
}

export const AuditService = {
  async record(input: RecordAuditInput) {
    return prisma.auditLog.create({
      data: {
        actorUserId: input.actorUserId ?? null,
        branchId: input.branchId ?? null,
        action: input.action,
        entityType: input.entityType,
        entityId: input.entityId,
        beforeState: toJsonValue(input.beforeState),
        afterState: toJsonValue(input.afterState),
        metadata: toJsonValue(input.metadata),
        ipAddress: input.ipAddress ?? null,
      },
    });
  },

  async list(params: {
    page: number;
    limit: number;
    entityType?: string;
    actorUserId?: string;
    branchId?: string;
  }) {
    const where: Prisma.AuditLogWhereInput = {};
    if (params.entityType) where.entityType = params.entityType;
    if (params.actorUserId) where.actorUserId = params.actorUserId;
    if (params.branchId) where.branchId = params.branchId;

    const [items, total] = await Promise.all([
      prisma.auditLog.findMany({
        where,
        include: {
          actor: { select: { id: true, fullName: true, email: true } },
          branch: { select: { id: true, code: true, name: true } },
        },
        orderBy: { createdAt: 'desc' },
        skip: (params.page - 1) * params.limit,
        take: params.limit,
      }),
      prisma.auditLog.count({ where }),
    ]);

    return {
      items,
      meta: {
        page: params.page,
        limit: params.limit,
        total,
        totalPages: Math.ceil(total / params.limit),
      },
    };
  },
};
