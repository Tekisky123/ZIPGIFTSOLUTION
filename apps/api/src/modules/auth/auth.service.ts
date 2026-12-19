import { prisma, type PortalType, type RoleCode as PrismaRoleCode } from '@gso/database';
import {
  AppError,
  ErrorCodes,
  PERMISSIONS,
  PORTALS,
  ROLES,
  type PortalCode,
  type RoleCode,
} from '@gso/shared';
import type {
  ChangePasswordInput,
  ForgotPasswordInput,
  LoginInput,
  RegisterCustomerInput,
  ResetPasswordInput,
} from '@gso/validations';
import { env } from '../../config/env.js';
import { SessionRevocationStore } from '../../config/redis.js';
import { AuditService } from '../audit/audit.service.js';
import {
  type AccessTokenPayload,
  generateOpaqueToken,
  hashOpaqueToken,
  hashPassword,
  signAccessToken,
  verifyPassword,
} from './auth.crypto.js';

const MAX_FAILED_ATTEMPTS = 5;
const LOCKOUT_MINUTES = 15;
const RESET_TOKEN_MINUTES = 30;

interface RequestContext {
  ipAddress?: string | null;
  userAgent?: string | null;
}

function resolveUserAuthData(user: {
  id: string;
  userType: 'STAFF' | 'CUSTOMER';
  roles: Array<{
    branchId: string | null;
    role: {
      code: PrismaRoleCode;
      permissions: Array<{ permission: { code: string } }>;
    };
  }>;
}) {
  const roles = user.roles.map((ur) => ({
    roleCode: ur.role.code as RoleCode,
    branchId: ur.branchId,
  }));

  const permissionSet = new Set<string>();
  for (const ur of user.roles) {
    for (const rp of ur.role.permissions) {
      permissionSet.add(rp.permission.code);
    }
  }

  const isGlobalAccess = roles.some(
    (r) => r.roleCode === ROLES.SUPER_ADMIN || r.roleCode === ROLES.OWNER || r.branchId === null
  );

  return {
    roles,
    permissions: Array.from(permissionSet),
    isGlobalAccess,
  };
}

function assertPortalAllowed(
  portal: PortalCode,
  userType: 'STAFF' | 'CUSTOMER',
  roles: Array<{ roleCode: RoleCode; branchId: string | null }>,
  permissions: string[]
) {
  if (portal === PORTALS.STOREFRONT) {
    const isCustomer =
      userType === 'CUSTOMER' || roles.some((r) => r.roleCode === ROLES.CUSTOMER);
    if (!isCustomer) {
      throw new AppError(
        'Staff accounts must log in via Admin or POS portal',
        403,
        ErrorCodes.FORBIDDEN
      );
    }
    return;
  }

  if (userType !== 'STAFF') {
    throw new AppError('Customers cannot access staff portals', 403, ErrorCodes.FORBIDDEN);
  }

  if (portal === PORTALS.POS) {
    const canOperatePos =
      roles.some((r) => r.roleCode === ROLES.SUPER_ADMIN || r.roleCode === ROLES.OWNER) ||
      permissions.includes(PERMISSIONS.POS_OPERATE);
    if (!canOperatePos) {
      throw new AppError('Account lacks POS terminal permission', 403, ErrorCodes.FORBIDDEN);
    }
  }
}

export const AuthService = {
  async registerCustomer(input: RegisterCustomerInput, ctx: RequestContext) {
    const existing = await prisma.user.findFirst({
      where: {
        OR: [{ email: input.email }, { phone: input.phone }],
      },
    });

    if (existing) {
      throw new AppError(
        'An account with this email or phone already exists',
        409,
        ErrorCodes.CONFLICT
      );
    }

    const customerRole = await prisma.role.findUnique({
      where: { code: ROLES.CUSTOMER },
    });
    if (!customerRole) {
      throw new AppError('Customer role is not seeded', 500, ErrorCodes.INTERNAL_ERROR);
    }

    const passwordHash = await hashPassword(input.password);
    const rawRefreshToken = generateOpaqueToken();
    const refreshExpiresAt = new Date(
      Date.now() + env.JWT_REFRESH_EXPIRES_DAYS * 24 * 60 * 60 * 1000
    );

    const created = await prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          email: input.email,
          phone: input.phone,
          fullName: input.fullName,
          passwordHash,
          userType: 'CUSTOMER',
          isActive: true,
          lastLoginAt: new Date(),
        },
      });

      await tx.userRole.create({
        data: {
          userId: user.id,
          roleId: customerRole.id,
          branchId: null,
        },
      });

      await tx.customerProfile.create({
        data: {
          userId: user.id,
          fullName: input.fullName,
          phone: input.phone,
          email: input.email,
        },
      });

      const session = await tx.refreshSession.create({
        data: {
          userId: user.id,
          tokenHash: hashOpaqueToken(rawRefreshToken),
          portal: PORTALS.STOREFRONT,
          ipAddress: ctx.ipAddress ?? null,
          deviceInfo: ctx.userAgent ? { userAgent: ctx.userAgent } : undefined,
          expiresAt: refreshExpiresAt,
        },
      });

      return { user, session };
    });

    await AuditService.record({
      actorUserId: created.user.id,
      action: 'CUSTOMER_REGISTERED',
      entityType: 'User',
      entityId: created.user.id,
      afterState: { email: created.user.email, phone: created.user.phone },
      ipAddress: ctx.ipAddress,
    });

    const payload: AccessTokenPayload = {
      sub: created.user.id,
      sessionId: created.session.id,
      userType: 'CUSTOMER',
      portal: PORTALS.STOREFRONT,
      roles: [{ roleCode: ROLES.CUSTOMER, branchId: null }],
      permissions: [],
      isGlobalAccess: false,
    };

    return {
      accessToken: signAccessToken(payload),
      refreshToken: rawRefreshToken,
      sessionId: created.session.id,
      user: {
        id: created.user.id,
        fullName: created.user.fullName,
        email: created.user.email,
        phone: created.user.phone,
        userType: created.user.userType,
        roles: payload.roles,
        permissions: payload.permissions,
      },
    };
  },

  async login(input: LoginInput, ctx: RequestContext) {
    const identifier = input.identifier.trim();
    const user = await prisma.user.findFirst({
      where: {
        OR: [{ email: identifier.toLowerCase() }, { phone: identifier }],
      },
      include: {
        roles: {
          include: {
            role: {
              include: {
                permissions: {
                  include: { permission: true },
                },
              },
            },
          },
        },
      },
    });

    if (!user || !user.passwordHash) {
      await prisma.loginHistory.create({
        data: {
          userId: user?.id ?? null,
          identifier,
          portal: input.portal as PortalType,
          status: 'FAILED',
          failureReason: 'INVALID_CREDENTIALS',
          ipAddress: ctx.ipAddress ?? null,
          userAgent: ctx.userAgent ?? null,
        },
      });
      throw new AppError('Invalid credentials', 401, ErrorCodes.UNAUTHORIZED);
    }

    if (!user.isActive || user.deletedAt !== null) {
      await prisma.loginHistory.create({
        data: {
          userId: user.id,
          identifier,
          portal: input.portal as PortalType,
          status: 'FAILED',
          failureReason: 'ACCOUNT_DISABLED',
          ipAddress: ctx.ipAddress ?? null,
          userAgent: ctx.userAgent ?? null,
        },
      });
      throw new AppError('Account is disabled. Contact administrator.', 403, ErrorCodes.FORBIDDEN);
    }

    if (user.lockedUntil && user.lockedUntil > new Date()) {
      await prisma.loginHistory.create({
        data: {
          userId: user.id,
          identifier,
          portal: input.portal as PortalType,
          status: 'LOCKED',
          failureReason: 'ACCOUNT_LOCKED',
          ipAddress: ctx.ipAddress ?? null,
          userAgent: ctx.userAgent ?? null,
        },
      });
      throw new AppError(
        'Account is temporarily locked due to multiple failed attempts',
        423,
        ErrorCodes.ACCOUNT_LOCKED
      );
    }

    const validPassword = await verifyPassword(user.passwordHash, input.password);
    if (!validPassword) {
      const nextAttempts = user.failedLoginAttempts + 1;
      const shouldLock = nextAttempts >= MAX_FAILED_ATTEMPTS;
      await prisma.user.update({
        where: { id: user.id },
        data: {
          failedLoginAttempts: nextAttempts,
          lockedUntil: shouldLock
            ? new Date(Date.now() + LOCKOUT_MINUTES * 60 * 1000)
            : null,
        },
      });
      await prisma.loginHistory.create({
        data: {
          userId: user.id,
          identifier,
          portal: input.portal as PortalType,
          status: shouldLock ? 'LOCKED' : 'FAILED',
          failureReason: shouldLock ? 'MAX_ATTEMPTS_LOCKED' : 'INVALID_PASSWORD',
          ipAddress: ctx.ipAddress ?? null,
          userAgent: ctx.userAgent ?? null,
        },
      });
      throw new AppError('Invalid credentials', 401, ErrorCodes.UNAUTHORIZED);
    }

    const authData = resolveUserAuthData(user);
    assertPortalAllowed(input.portal, user.userType, authData.roles, authData.permissions);

    const rawRefreshToken = generateOpaqueToken();
    const refreshExpiresAt = new Date(
      Date.now() + env.JWT_REFRESH_EXPIRES_DAYS * 24 * 60 * 60 * 1000
    );

    const session = await prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: user.id },
        data: {
          failedLoginAttempts: 0,
          lockedUntil: null,
          lastLoginAt: new Date(),
        },
      });

      const createdSession = await tx.refreshSession.create({
        data: {
          userId: user.id,
          tokenHash: hashOpaqueToken(rawRefreshToken),
          portal: input.portal as PortalType,
          ipAddress: ctx.ipAddress ?? null,
          deviceInfo: ctx.userAgent ? { userAgent: ctx.userAgent } : undefined,
          expiresAt: refreshExpiresAt,
        },
      });

      await tx.loginHistory.create({
        data: {
          userId: user.id,
          identifier,
          portal: input.portal as PortalType,
          status: 'SUCCESS',
          ipAddress: ctx.ipAddress ?? null,
          userAgent: ctx.userAgent ?? null,
        },
      });

      return createdSession;
    });

    const payload: AccessTokenPayload = {
      sub: user.id,
      sessionId: session.id,
      userType: user.userType,
      portal: input.portal,
      roles: authData.roles,
      permissions: authData.permissions,
      isGlobalAccess: authData.isGlobalAccess,
    };

    return {
      accessToken: signAccessToken(payload),
      refreshToken: rawRefreshToken,
      sessionId: session.id,
      user: {
        id: user.id,
        fullName: user.fullName,
        email: user.email,
        phone: user.phone,
        userType: user.userType,
        roles: authData.roles,
        permissions: authData.permissions,
        isGlobalAccess: authData.isGlobalAccess,
      },
    };
  },

  async refresh(rawRefreshToken: string, ctx: RequestContext, expectedPortal?: PortalCode) {
    const tokenHash = hashOpaqueToken(rawRefreshToken);
    const existing = await prisma.refreshSession.findUnique({
      where: { tokenHash },
      include: {
        user: {
          include: {
            roles: {
              include: {
                role: {
                  include: {
                    permissions: { include: { permission: true } },
                  },
                },
              },
            },
          },
        },
      },
    });

    if (!existing) {
      throw new AppError('Invalid refresh token', 401, ErrorCodes.UNAUTHORIZED);
    }
    if (expectedPortal && existing.portal !== expectedPortal) {
      throw new AppError('Refresh token does not match this portal', 401, ErrorCodes.UNAUTHORIZED);
    }

    // Token reuse detection: revoke all sessions if an already-rotated/revoked token is replayed
    if (existing.revokedAt !== null) {
      const activeSessions = await prisma.refreshSession.findMany({
        where: { userId: existing.userId, revokedAt: null },
        select: { id: true },
      });
      await prisma.refreshSession.updateMany({
        where: { userId: existing.userId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
      for (const s of activeSessions) {
        await SessionRevocationStore.revoke(s.id);
      }
      await AuditService.record({
        actorUserId: existing.userId,
        action: 'REFRESH_TOKEN_REUSE_DETECTED',
        entityType: 'RefreshSession',
        entityId: existing.id,
        ipAddress: ctx.ipAddress,
      });
      throw new AppError(
        'Session compromised; all sessions revoked. Please log in again.',
        401,
        ErrorCodes.UNAUTHORIZED
      );
    }

    if (existing.expiresAt <= new Date() || !existing.user.isActive || existing.user.deletedAt) {
      throw new AppError('Refresh session expired or account inactive', 401, ErrorCodes.UNAUTHORIZED);
    }

    const nextRawToken = generateOpaqueToken();
    const nextExpiresAt = new Date(
      Date.now() + env.JWT_REFRESH_EXPIRES_DAYS * 24 * 60 * 60 * 1000
    );

    const rotatedSession = await prisma.$transaction(async (tx) => {
      await tx.refreshSession.update({
        where: { id: existing.id },
        data: { revokedAt: new Date() },
      });
      return tx.refreshSession.create({
        data: {
          userId: existing.userId,
          tokenHash: hashOpaqueToken(nextRawToken),
          portal: existing.portal,
          ipAddress: ctx.ipAddress ?? null,
          deviceInfo: ctx.userAgent ? { userAgent: ctx.userAgent } : undefined,
          expiresAt: nextExpiresAt,
        },
      });
    });

    await SessionRevocationStore.revoke(existing.id);

    const authData = resolveUserAuthData(existing.user);
    const payload: AccessTokenPayload = {
      sub: existing.user.id,
      sessionId: rotatedSession.id,
      userType: existing.user.userType,
      portal: existing.portal as PortalCode,
      roles: authData.roles,
      permissions: authData.permissions,
      isGlobalAccess: authData.isGlobalAccess,
    };

    return {
      accessToken: signAccessToken(payload),
      refreshToken: nextRawToken,
      sessionId: rotatedSession.id,
      portal: existing.portal,
    };
  },

  async logout(sessionId: string, rawRefreshToken?: string) {
    await prisma.refreshSession.updateMany({
      where: {
        OR: [
          { id: sessionId },
          ...(rawRefreshToken ? [{ tokenHash: hashOpaqueToken(rawRefreshToken) }] : []),
        ],
        revokedAt: null,
      },
      data: { revokedAt: new Date() },
    });
    await SessionRevocationStore.revoke(sessionId);
  },

  async revokeSession(targetSessionId: string, actor: AccessTokenPayload, ipAddress?: string | null) {
    const session = await prisma.refreshSession.findUnique({
      where: { id: targetSessionId },
    });
    if (!session) {
      throw new AppError('Session not found', 404, ErrorCodes.NOT_FOUND);
    }

    const isSelf = session.userId === actor.sub;
    const canManageUsers =
      actor.roles.some((r) => r.roleCode === ROLES.OWNER || r.roleCode === ROLES.SUPER_ADMIN) ||
      actor.permissions.includes(PERMISSIONS.USERS_MANAGE);

    if (!isSelf && !canManageUsers) {
      throw new AppError('Not authorized to revoke this session', 403, ErrorCodes.FORBIDDEN);
    }

    await prisma.refreshSession.update({
      where: { id: session.id },
      data: { revokedAt: new Date() },
    });
    await SessionRevocationStore.revoke(session.id);

    await AuditService.record({
      actorUserId: actor.sub,
      action: 'SESSION_REVOKED',
      entityType: 'RefreshSession',
      entityId: session.id,
      metadata: { targetUserId: session.userId },
      ipAddress,
    });
  },

  async forgotPassword(input: ForgotPasswordInput, ipAddress?: string | null) {
    const user = await prisma.user.findUnique({
      where: { email: input.email },
    });

    if (!user || !user.isActive || user.deletedAt) {
      return { sent: true };
    }

    const rawToken = generateOpaqueToken();
    const expiresAt = new Date(Date.now() + RESET_TOKEN_MINUTES * 60 * 1000);

    await prisma.passwordResetToken.create({
      data: {
        userId: user.id,
        tokenHash: hashOpaqueToken(rawToken),
        expiresAt,
      },
    });

    await AuditService.record({
      actorUserId: user.id,
      action: 'PASSWORD_RESET_REQUESTED',
      entityType: 'User',
      entityId: user.id,
      ipAddress,
    });

    return {
      sent: true,
      ...(env.NODE_ENV === 'test' ? { previewToken: rawToken } : {}),
    };
  },

  async resetPassword(input: ResetPasswordInput, ipAddress?: string | null) {
    const tokenHash = hashOpaqueToken(input.token);
    const resetRecord = await prisma.passwordResetToken.findUnique({
      where: { tokenHash },
    });

    if (!resetRecord || resetRecord.usedAt !== null || resetRecord.expiresAt <= new Date()) {
      throw new AppError('Invalid or expired password reset token', 400, ErrorCodes.VALIDATION_ERROR);
    }

    const newHash = await hashPassword(input.newPassword);
    const activeSessions = await prisma.refreshSession.findMany({
      where: { userId: resetRecord.userId, revokedAt: null },
      select: { id: true },
    });

    await prisma.$transaction([
      prisma.user.update({
        where: { id: resetRecord.userId },
        data: { passwordHash: newHash, failedLoginAttempts: 0, lockedUntil: null },
      }),
      prisma.passwordResetToken.update({
        where: { id: resetRecord.id },
        data: { usedAt: new Date() },
      }),
      prisma.refreshSession.updateMany({
        where: { userId: resetRecord.userId, revokedAt: null },
        data: { revokedAt: new Date() },
      }),
    ]);

    for (const s of activeSessions) {
      await SessionRevocationStore.revoke(s.id);
    }

    await AuditService.record({
      actorUserId: resetRecord.userId,
      action: 'PASSWORD_RESET_COMPLETED',
      entityType: 'User',
      entityId: resetRecord.userId,
      ipAddress,
    });
  },

  async changePassword(userId: string, input: ChangePasswordInput, ipAddress?: string | null) {
    const user = await prisma.user.findUnique({ where: { id: userId } });
    if (!user || !user.passwordHash) {
      throw new AppError('User not found', 404, ErrorCodes.NOT_FOUND);
    }

    const matches = await verifyPassword(user.passwordHash, input.currentPassword);
    if (!matches) {
      throw new AppError('Current password is incorrect', 400, ErrorCodes.VALIDATION_ERROR);
    }

    const newHash = await hashPassword(input.newPassword);
    await prisma.user.update({
      where: { id: userId },
      data: { passwordHash: newHash },
    });

    await AuditService.record({
      actorUserId: userId,
      action: 'PASSWORD_CHANGED',
      entityType: 'User',
      entityId: userId,
      ipAddress,
    });
  },

  async getMe(userId: string) {
    const user = await prisma.user.findUnique({
      where: { id: userId },
      include: {
        roles: {
          include: {
            branch: { select: { id: true, code: true, name: true } },
            role: {
              include: {
                permissions: { include: { permission: true } },
              },
            },
          },
        },
        refreshSessions: {
          where: { revokedAt: null, expiresAt: { gt: new Date() } },
          select: {
            id: true,
            portal: true,
            ipAddress: true,
            deviceInfo: true,
            createdAt: true,
            expiresAt: true,
          },
          orderBy: { createdAt: 'desc' },
        },
      },
    });

    if (!user) {
      throw new AppError('User not found', 404, ErrorCodes.NOT_FOUND);
    }

    const authData = resolveUserAuthData(user);

    return {
      id: user.id,
      fullName: user.fullName,
      email: user.email,
      phone: user.phone,
      userType: user.userType,
      lastLoginAt: user.lastLoginAt,
      roles: user.roles.map((ur) => ({
        roleCode: ur.role.code,
        roleName: ur.role.name,
        branch: ur.branch,
      })),
      permissions: authData.permissions,
      isGlobalAccess: authData.isGlobalAccess,
      activeSessions: user.refreshSessions,
    };
  },
};
