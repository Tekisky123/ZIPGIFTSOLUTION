import { prisma, Prisma, type RoleCode as PrismaRoleCode } from '@gso/database';
import { AppError, ErrorCodes, ROLES } from '@gso/shared';
import type { CreateStaffInput, UpdateStaffInput } from '@gso/validations';
import { SessionRevocationStore } from '../../config/redis.js';
import { AuditService } from '../audit/audit.service.js';
import type { AccessTokenPayload } from '../auth/auth.crypto.js';
import { hashPassword } from '../auth/auth.crypto.js';

function assertCanAssignRoles(
  actor: AccessTokenPayload,
  requestedRoles: Array<{ roleCode: string; branchId?: string | null }>
) {
  const actorIsSuperOrOwner = actor.roles.some(
    (r) => r.roleCode === ROLES.SUPER_ADMIN || r.roleCode === ROLES.OWNER
  );
  if (!actorIsSuperOrOwner) {
    const assignsPrivileged = requestedRoles.some(
      (r) => r.roleCode === ROLES.SUPER_ADMIN || r.roleCode === ROLES.OWNER || !r.branchId
    );
    if (assignsPrivileged) {
      throw new AppError(
        'Only Owner or Super Admin can assign global or Owner/Super Admin roles',
        403,
        ErrorCodes.FORBIDDEN
      );
    }
  }
}

export const UsersService = {
  async listStaff(params: { page: number; limit: number; search?: string; branchId?: string | null }) {
    const where: Prisma.UserWhereInput = {
      userType: 'STAFF',
      deletedAt: null,
    };

    if (params.search) {
      where.OR = [
        { fullName: { contains: params.search, mode: 'insensitive' } },
        { email: { contains: params.search, mode: 'insensitive' } },
        { phone: { contains: params.search } },
      ];
    }

    if (params.branchId) {
      where.roles = { some: { branchId: params.branchId } };
    }

    const [items, total] = await Promise.all([
      prisma.user.findMany({
        where,
        select: {
          id: true,
          fullName: true,
          email: true,
          phone: true,
          isActive: true,
          lastLoginAt: true,
          createdAt: true,
          roles: {
            include: {
              role: { select: { code: true, name: true } },
              branch: { select: { id: true, code: true, name: true } },
            },
          },
        },
        orderBy: { createdAt: 'desc' },
        skip: (params.page - 1) * params.limit,
        take: params.limit,
      }),
      prisma.user.count({ where }),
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

  async createStaff(input: CreateStaffInput, actor: AccessTokenPayload, ipAddress?: string | null) {
    assertCanAssignRoles(actor, input.roles);

    const existing = await prisma.user.findFirst({
      where: { OR: [{ email: input.email }, { phone: input.phone }] },
    });
    if (existing) {
      throw new AppError('Email or phone is already registered', 409, ErrorCodes.CONFLICT);
    }

    const roleRecords = await prisma.role.findMany({
      where: { code: { in: input.roles.map((r) => r.roleCode as PrismaRoleCode) } },
    });
    const roleMap = new Map(roleRecords.map((r) => [r.code, r.id]));

    const passwordHash = await hashPassword(input.password);

    const created = await prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          fullName: input.fullName,
          email: input.email,
          phone: input.phone,
          passwordHash,
          userType: 'STAFF',
          isActive: true,
        },
      });

      for (const assignment of input.roles) {
        const roleId = roleMap.get(assignment.roleCode as PrismaRoleCode);
        if (!roleId) {
          throw new AppError(`Unknown role ${assignment.roleCode}`, 400, ErrorCodes.VALIDATION_ERROR);
        }
        await tx.userRole.create({
          data: {
            userId: user.id,
            roleId,
            branchId: assignment.branchId ?? null,
          },
        });
      }

      return tx.user.findUniqueOrThrow({
        where: { id: user.id },
        select: {
          id: true,
          fullName: true,
          email: true,
          phone: true,
          isActive: true,
          roles: {
            include: {
              role: { select: { code: true, name: true } },
              branch: { select: { id: true, code: true, name: true } },
            },
          },
        },
      });
    });

    await AuditService.record({
      actorUserId: actor.sub,
      action: 'STAFF_CREATED',
      entityType: 'User',
      entityId: created.id,
      afterState: created,
      ipAddress,
    });

    return created;
  },

  async updateStaff(
    targetUserId: string,
    input: UpdateStaffInput,
    actor: AccessTokenPayload,
    ipAddress?: string | null
  ) {
    if (input.roles) {
      assertCanAssignRoles(actor, input.roles);
    }

    const before = await prisma.user.findUnique({
      where: { id: targetUserId },
      include: { roles: { include: { role: true } } },
    });
    if (!before || before.userType !== 'STAFF' || before.deletedAt) {
      throw new AppError('Staff member not found', 404, ErrorCodes.NOT_FOUND);
    }

    const updated = await prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: targetUserId },
        data: {
          ...(input.fullName !== undefined ? { fullName: input.fullName } : {}),
          ...(input.phone !== undefined ? { phone: input.phone } : {}),
          ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
        },
      });

      if (input.roles) {
        const roleRecords = await tx.role.findMany({
          where: { code: { in: input.roles.map((r) => r.roleCode as PrismaRoleCode) } },
        });
        const roleMap = new Map(roleRecords.map((r) => [r.code, r.id]));

        await tx.userRole.deleteMany({ where: { userId: targetUserId } });
        for (const assignment of input.roles) {
          const roleId = roleMap.get(assignment.roleCode as PrismaRoleCode);
          if (!roleId) {
            throw new AppError(`Unknown role ${assignment.roleCode}`, 400, ErrorCodes.VALIDATION_ERROR);
          }
          await tx.userRole.create({
            data: {
              userId: targetUserId,
              roleId,
              branchId: assignment.branchId ?? null,
            },
          });
        }
      }

      return tx.user.findUniqueOrThrow({
        where: { id: targetUserId },
        select: {
          id: true,
          fullName: true,
          email: true,
          phone: true,
          isActive: true,
          roles: {
            include: {
              role: { select: { code: true, name: true } },
              branch: { select: { id: true, code: true, name: true } },
            },
          },
        },
      });
    });

    if (input.isActive === false || input.roles) {
      await this.revokeAllUserSessions(targetUserId, actor.sub, ipAddress);
    }

    await AuditService.record({
      actorUserId: actor.sub,
      action: 'STAFF_UPDATED',
      entityType: 'User',
      entityId: targetUserId,
      beforeState: {
        fullName: before.fullName,
        phone: before.phone,
        isActive: before.isActive,
        roles: before.roles.map((r) => ({ role: r.role.code, branchId: r.branchId })),
      },
      afterState: updated,
      ipAddress,
    });

    return updated;
  },

  async revokeAllUserSessions(targetUserId: string, actorUserId: string, ipAddress?: string | null) {
    const active = await prisma.refreshSession.findMany({
      where: { userId: targetUserId, revokedAt: null },
      select: { id: true },
    });

    await prisma.refreshSession.updateMany({
      where: { userId: targetUserId, revokedAt: null },
      data: { revokedAt: new Date() },
    });

    for (const session of active) {
      await SessionRevocationStore.revoke(session.id);
    }

    await AuditService.record({
      actorUserId,
      action: 'USER_SESSIONS_REVOKED',
      entityType: 'User',
      entityId: targetUserId,
      metadata: { revokedCount: active.length },
      ipAddress,
    });

    return { revokedCount: active.length };
  },

  async getLoginHistory(userId: string, page: number, limit: number) {
    const [items, total] = await Promise.all([
      prisma.loginHistory.findMany({
        where: { userId },
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
      prisma.loginHistory.count({ where: { userId } }),
    ]);

    return {
      items,
      meta: { page, limit, total, totalPages: Math.ceil(total / limit) },
    };
  },
};
