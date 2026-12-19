import crypto from 'node:crypto';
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
import { EmailAdapter } from '../../integrations/email.adapter.js';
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

      const profile = await tx.customerProfile.create({
        data: {
          userId: user.id,
          fullName: input.fullName,
          phone: input.phone,
          email: input.email,
        },
      });

      if (input.address) {
        await tx.customerAddress.create({
          data: {
            customerId: profile.id,
            label: input.address.label ?? 'Home',
            recipientName: input.fullName,
            phone: input.phone,
            line1: input.address.line1,
            line2: input.address.line2,
            city: input.address.city,
            state: input.address.state,
            stateCode: input.address.stateCode,
            pincode: input.address.pincode,
            isDefault: true,
          },
        });
      }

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
    if (env.NODE_ENV !== 'test' && !EmailAdapter.isConfigured()) {
      throw new AppError(
        'Email delivery (SMTP) is not configured yet. Set SMTP_HOST, SMTP_USER, and SMTP_PASS in .env to send password reset emails.',
        503,
        ErrorCodes.INTERNAL_ERROR,
      );
    }

    const cleanEmail = input.email.trim().toLowerCase();
    const user = await prisma.user.findUnique({
      where: { email: cleanEmail },
    });

    if (!user || !user.email || !user.isActive || user.deletedAt) {
      return { sent: true };
    }

    const recipientEmail = user.email.toLowerCase();
    const resetCode = String(crypto.randomInt(100000, 1000000));
    const expiresAt = new Date(Date.now() + RESET_TOKEN_MINUTES * 60 * 1000);
    const scopedHash = hashOpaqueToken(`${recipientEmail}:${resetCode}`);

    await prisma.$transaction([
      prisma.passwordResetToken.updateMany({
        where: { userId: user.id, usedAt: null },
        data: { usedAt: new Date() },
      }),
      prisma.passwordResetToken.create({
        data: {
          userId: user.id,
          tokenHash: scopedHash,
          expiresAt,
        },
      }),
    ]);

    const storefrontBase = env.STOREFRONT_URL.replace(/\/+$/, '');
    const resetLink = `${storefrontBase}/forgot-password?email=${encodeURIComponent(recipientEmail)}&code=${encodeURIComponent(resetCode)}`;
    const customerName = user.fullName || 'Customer';

    const text = [
      `Hi ${customerName},`,
      '',
      'We received a request to reset your GiftSolutionOnline password.',
      `Your 6-digit verification code is: ${resetCode}`,
      `This code expires in ${RESET_TOKEN_MINUTES} minutes.`,
      '',
      `You can also reset your password on the web here: ${resetLink}`,
      '',
      'If you did not request this password reset, you can safely ignore this email.',
    ].join('\n');

    const html = `
      <div style="font-family:Arial,sans-serif;max-width:520px;margin:0 auto;border:1px solid #DCE5F2;border-radius:14px;overflow:hidden;background:#FFFFFF;">
        <div style="background:#0A1A36;padding:18px 22px;color:#FFFFFF;">
          <div style="font-size:18px;font-weight:800;">GiftSolution<span style="color:#FACC15;">Online</span></div>
          <div style="font-size:12px;color:#DCE5F2;margin-top:2px;">Password Reset Verification</div>
        </div>
        <div style="padding:22px;color:#0A1A36;font-size:14px;line-height:1.55;">
          <p style="margin:0 0 12px;">Hi <strong>${customerName}</strong>,</p>
          <p style="margin:0 0 16px;">Use the 6-digit verification code below to reset your account password:</p>
          <div style="background:#FAF8F4;border:1px solid #EAB308;border-radius:10px;padding:14px;text-align:center;margin:0 0 18px;">
            <span style="font-size:28px;font-weight:900;letter-spacing:6px;color:#0A1A36;">${resetCode}</span>
          </div>
          <p style="margin:0 0 16px;font-size:12px;color:#64748B;">This code is valid for ${RESET_TOKEN_MINUTES} minutes.</p>
          <a href="${resetLink}" style="display:inline-block;background:#0A1A36;color:#FACC15;text-decoration:none;font-weight:800;font-size:13px;padding:11px 18px;border-radius:10px;">
            Reset Password on Web →
          </a>
          <p style="margin:18px 0 0;font-size:12px;color:#64748B;">If you did not request a password reset, please ignore this email.</p>
        </div>
      </div>
    `.trim();

    const emailResult = await EmailAdapter.sendEmail({
      to: recipientEmail,
      subject: 'Your GiftSolutionOnline Password Reset Code',
      text,
      html,
    });

    await prisma.notificationLog.create({
      data: {
        channel: 'EMAIL',
        recipient: recipientEmail,
        templateName: 'password_reset',
        messageText: `Password reset verification code requested (expires in ${RESET_TOKEN_MINUTES} mins).`,
        referenceType: 'USER',
        referenceId: user.id,
        status: emailResult.sent ? 'SENT' : 'FAILED',
        providerMessageId: emailResult.providerMessageId ?? null,
        errorMessage: emailResult.error ?? null,
      },
    });

    await AuditService.record({
      actorUserId: user.id,
      action: 'PASSWORD_RESET_REQUESTED',
      entityType: 'User',
      entityId: user.id,
      metadata: { emailSent: emailResult.sent },
      ipAddress,
    });

    if (env.NODE_ENV !== 'test' && !emailResult.sent) {
      throw new AppError(
        `Could not send reset email: ${emailResult.error ?? 'SMTP delivery failed'}`,
        502,
        ErrorCodes.INTERNAL_ERROR,
      );
    }

    return { sent: true };
  },

  async resetPassword(input: ResetPasswordInput, ipAddress?: string | null) {
    const trimmedToken = input.token.trim();
    const normalizedEmail = input.email?.trim().toLowerCase();
    const candidateHashes = [
      ...(normalizedEmail ? [hashOpaqueToken(`${normalizedEmail}:${trimmedToken}`)] : []),
      ...(trimmedToken.length >= 32 ? [hashOpaqueToken(trimmedToken)] : []),
    ];

    if (candidateHashes.length === 0) {
      throw new AppError('Invalid or expired password reset code', 400, ErrorCodes.VALIDATION_ERROR);
    }

    const resetRecord = await prisma.passwordResetToken.findFirst({
      where: { tokenHash: { in: candidateHashes } },
      orderBy: { createdAt: 'desc' },
    });

    if (!resetRecord || resetRecord.usedAt !== null || resetRecord.expiresAt <= new Date()) {
      throw new AppError('Invalid or expired password reset code', 400, ErrorCodes.VALIDATION_ERROR);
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
