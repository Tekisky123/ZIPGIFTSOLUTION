import { beforeEach, describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import { prisma } from '@gso/database';
import { PERMISSIONS, PORTALS, ROLE_PERMISSIONS_MAP, ROLES } from '@gso/shared';
import { createApp } from '../app.js';
import { SessionRevocationStore } from '../config/redis.js';
import { EmailAdapter } from '../integrations/email.adapter.js';
import {
  hashOpaqueToken,
  hashPassword,
  signAccessToken,
  verifyPassword,
} from '../modules/auth/auth.crypto.js';

describe('Phase 2: Authentication, RBAC, Branch Scope & Session Security', () => {
  const app = createApp();

  beforeEach(() => {
    vi.restoreAllMocks();
    SessionRevocationStore.clearMemoryStore();
  });

  it('hashes and verifies passwords with argon2id', async () => {
    const hash = await hashPassword('Owner@12345');
    expect(hash.startsWith('$argon2id$')).toBe(true);
    expect(await verifyPassword(hash, 'Owner@12345')).toBe(true);
    expect(await verifyPassword(hash, 'WrongPass123')).toBe(false);
  });

  it('enforces portal isolation, RBAC permissions, and branch scoping on /api/v1/users', async () => {
    const customerToken = signAccessToken({
      sub: '11111111-1111-4111-8111-111111111111',
      sessionId: '22222222-2222-4222-8222-222222222222',
      userType: 'CUSTOMER',
      portal: PORTALS.STOREFRONT,
      roles: [{ roleCode: ROLES.CUSTOMER, branchId: null }],
      permissions: [],
      isGlobalAccess: false,
    });

    const customerRes = await request(app)
      .get('/api/v1/users')
      .set('Authorization', `Bearer ${customerToken}`);
    expect(customerRes.status).toBe(403);

    const salesToken = signAccessToken({
      sub: '33333333-3333-4333-8333-333333333333',
      sessionId: '44444444-4444-4444-8444-444444444444',
      userType: 'STAFF',
      portal: PORTALS.ADMIN,
      roles: [{ roleCode: ROLES.SALES_STAFF, branchId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa' }],
      permissions: ROLE_PERMISSIONS_MAP.SALES_STAFF,
      isGlobalAccess: false,
    });

    const salesRes = await request(app)
      .get('/api/v1/users')
      .set('Authorization', `Bearer ${salesToken}`);
    expect(salesRes.status).toBe(403);

    const managerToken = signAccessToken({
      sub: '55555555-5555-4555-8555-555555555555',
      sessionId: '66666666-6666-4666-8666-666666666666',
      userType: 'STAFF',
      portal: PORTALS.ADMIN,
      roles: [{ roleCode: ROLES.MANAGER, branchId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa' }],
      permissions: ROLE_PERMISSIONS_MAP.MANAGER,
      isGlobalAccess: false,
    });

    // Manager trying to read another branch is blocked (403)
    const crossBranchRes = await request(app)
      .get('/api/v1/users')
      .set('Authorization', `Bearer ${managerToken}`)
      .set('X-Branch-Id', 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb');
    expect(crossBranchRes.status).toBe(403);

    // Owner has global access and passes RBAC + branch scope
    vi.spyOn(prisma.user, 'findMany').mockResolvedValue([]);
    vi.spyOn(prisma.user, 'count').mockResolvedValue(0);

    const ownerToken = signAccessToken({
      sub: '77777777-7777-4777-8777-777777777777',
      sessionId: '88888888-8888-4888-8888-888888888888',
      userType: 'STAFF',
      portal: PORTALS.ADMIN,
      roles: [{ roleCode: ROLES.OWNER, branchId: null }],
      permissions: ROLE_PERMISSIONS_MAP.OWNER,
      isGlobalAccess: true,
    });

    const ownerRes = await request(app)
      .get('/api/v1/users')
      .set('Authorization', `Bearer ${ownerToken}`);
    expect(ownerRes.status).toBe(200);
    expect(ownerRes.body.success).toBe(true);
  });

  it('immediately blocks access tokens after remote session revocation', async () => {
    const sessionId = '99999999-9999-4999-8999-999999999999';
    const token = signAccessToken({
      sub: '11111111-1111-4111-8111-111111111111',
      sessionId,
      userType: 'STAFF',
      portal: PORTALS.POS,
      roles: [{ roleCode: ROLES.SALES_STAFF, branchId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa' }],
      permissions: [PERMISSIONS.POS_OPERATE],
      isGlobalAccess: false,
    });

    await SessionRevocationStore.revoke(sessionId);

    const res = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(401);
    expect(res.body.error.message).toContain('revoked');
  });

  it('blocks login when account is locked after failed attempts and rejects cross-portal staff/customer login', async () => {
    const hash = await hashPassword('Secret@123');
    const loginHistorySpy = vi.spyOn(prisma.loginHistory, 'create').mockResolvedValue({} as never);

    // Locked account returns 423
    vi.spyOn(prisma.user, 'findFirst').mockResolvedValueOnce({
      id: 'user-1',
      email: 'staff@giftsolutiononline.com',
      phone: '+919876543210',
      fullName: 'Test Staff',
      passwordHash: hash,
      userType: 'STAFF',
      isActive: true,
      failedLoginAttempts: 5,
      lockedUntil: new Date(Date.now() + 10 * 60 * 1000),
      deletedAt: null,
      roles: [],
    } as never);

    const lockedRes = await request(app).post('/api/v1/auth/login').send({
      identifier: 'staff@giftsolutiononline.com',
      password: 'Secret@123',
      portal: PORTALS.ADMIN,
    });
    expect(lockedRes.status).toBe(423);
    expect(lockedRes.body.error.code).toBe('ACCOUNT_LOCKED');
    expect(loginHistorySpy).toHaveBeenCalled();

    // Packing staff cannot log into POS portal
    vi.spyOn(prisma.user, 'findFirst').mockResolvedValueOnce({
      id: 'user-2',
      email: 'packer@giftsolutiononline.com',
      phone: '+919876543211',
      fullName: 'Packer',
      passwordHash: hash,
      userType: 'STAFF',
      isActive: true,
      failedLoginAttempts: 0,
      lockedUntil: null,
      deletedAt: null,
      roles: [
        {
          branchId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
          role: {
            code: ROLES.PACKING_STAFF,
            permissions: ROLE_PERMISSIONS_MAP.PACKING_STAFF.map((code) => ({
              permission: { code },
            })),
          },
        },
      ],
    } as never);

    const packerPosRes = await request(app).post('/api/v1/auth/login').send({
      identifier: 'packer@giftsolutiononline.com',
      password: 'Secret@123',
      portal: PORTALS.POS,
    });
    expect(packerPosRes.status).toBe(403);
  });

  it('detects refresh token reuse and revokes all active sessions for the user', async () => {
    const rawToken = 'a'.repeat(96);
    vi.spyOn(prisma.refreshSession, 'findUnique').mockResolvedValueOnce({
      id: 'sess-old',
      userId: 'user-9',
      tokenHash: hashOpaqueToken(rawToken),
      portal: PORTALS.ADMIN,
      revokedAt: new Date(Date.now() - 1000),
      expiresAt: new Date(Date.now() + 86400_000),
      user: {
        id: 'user-9',
        isActive: true,
        deletedAt: null,
        userType: 'STAFF',
        roles: [],
      },
    } as never);

    vi.spyOn(prisma.refreshSession, 'findMany').mockResolvedValueOnce([
      { id: 'sess-active-1' },
    ] as never);
    const updateManySpy = vi
      .spyOn(prisma.refreshSession, 'updateMany')
      .mockResolvedValueOnce({ count: 1 });
    vi.spyOn(prisma.auditLog, 'create').mockResolvedValueOnce({} as never);

    const res = await request(app)
      .post('/api/v1/auth/refresh')
      .send({ refreshToken: rawToken });

    expect(res.status).toBe(401);
    expect(updateManySpy).toHaveBeenCalled();
    expect(await SessionRevocationStore.isRevoked('sess-active-1')).toBe(true);
  });

  it('emails password reset verification code without leaking token in API response and resets password with email + code', async () => {
    vi.spyOn(prisma.user, 'findUnique').mockResolvedValueOnce({
      id: 'user-reset-1',
      email: 'customer@example.com',
      fullName: 'Test Customer',
      isActive: true,
      deletedAt: null,
    } as never);
    vi.spyOn(prisma.passwordResetToken, 'updateMany').mockResolvedValueOnce({ count: 0 });
    let storedTokenHash = '';
    vi.spyOn(prisma.passwordResetToken, 'create').mockImplementationOnce(((args: {
      data: { tokenHash: string };
    }) => {
      storedTokenHash = args.data.tokenHash;
      return Promise.resolve({ id: 'prt-1' } as never);
    }) as never);
    vi.spyOn(prisma, '$transaction').mockImplementationOnce((ops: unknown) =>
      Array.isArray(ops) ? Promise.all(ops as Promise<unknown>[]) : Promise.resolve(ops as never),
    );
    vi.spyOn(prisma.notificationLog, 'create').mockResolvedValueOnce({} as never);
    vi.spyOn(prisma.auditLog, 'create').mockResolvedValue({} as never);

    let emailedText = '';
    const emailSpy = vi.spyOn(EmailAdapter, 'sendEmail').mockImplementationOnce(async (params) => {
      emailedText = params.text;
      return { sent: true, configured: true, providerMessageId: 'msg-123' };
    });

    const forgotRes = await request(app)
      .post('/api/v1/auth/forgot-password')
      .send({ email: 'customer@example.com' });

    expect(forgotRes.status).toBe(200);
    expect(forgotRes.body.data.sent).toBe(true);
    expect(forgotRes.body.data.previewToken).toBeUndefined();
    expect(emailSpy).toHaveBeenCalledTimes(1);

    const codeMatch = emailedText.match(/verification code is:\s*(\d{6})/);
    expect(codeMatch).not.toBeNull();
    const emailedCode = codeMatch![1]!;
    expect(storedTokenHash).toBe(hashOpaqueToken(`customer@example.com:${emailedCode}`));

    vi.spyOn(prisma.passwordResetToken, 'findFirst').mockResolvedValueOnce({
      id: 'prt-1',
      userId: 'user-reset-1',
      tokenHash: storedTokenHash,
      usedAt: null,
      expiresAt: new Date(Date.now() + 60_000),
    } as never);
    vi.spyOn(prisma.refreshSession, 'findMany').mockResolvedValueOnce([]);
    vi.spyOn(prisma.user, 'update').mockResolvedValueOnce({ id: 'user-reset-1' } as never);
    vi.spyOn(prisma.passwordResetToken, 'update').mockResolvedValueOnce({ id: 'prt-1' } as never);
    vi.spyOn(prisma.refreshSession, 'updateMany').mockResolvedValueOnce({ count: 0 });
    vi.spyOn(prisma, '$transaction').mockResolvedValueOnce([] as never);

    const resetRes = await request(app).post('/api/v1/auth/reset-password').send({
      email: 'customer@example.com',
      token: emailedCode,
      newPassword: 'NewPass@123',
    });
    expect(resetRes.status).toBe(200);
    expect(resetRes.body.data.reset).toBe(true);
  });
});
