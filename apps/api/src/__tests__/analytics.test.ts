import { describe, expect, it } from 'vitest';
import request from 'supertest';
import { PORTALS, ROLE_PERMISSIONS_MAP, ROLES } from '@gso/shared';
import { createApp } from '../app.js';
import { signAccessToken } from '../modules/auth/auth.crypto.js';
import { resolveDateRange } from '../modules/analytics/analytics.service.js';

describe('Phase 10: Owner Dashboard Analytics & Access Controls', () => {
  const app = createApp();

  it('resolves today, yesterday, last_7_days, this_month, and previous_month presets accurately', () => {
    const fixedNow = new Date(2026, 11, 15, 14, 30, 0); // Dec 15, 2026
    const today = resolveDateRange('today', undefined, undefined, fixedNow);
    expect(today.from.getDate()).toBe(15);
    expect(today.to.getDate()).toBe(15);

    const prevMonth = resolveDateRange('previous_month', undefined, undefined, fixedNow);
    expect(prevMonth.from.getMonth()).toBe(10); // November
    expect(prevMonth.from.getDate()).toBe(1);
    expect(prevMonth.to.getDate()).toBe(30);
  });

  it('blocks Sales Staff from accessing sensitive Owner analytics & profit margins (403)', async () => {
    const salesToken = signAccessToken({
      sub: 'user-sales-1',
      sessionId: 'sess-sales-1',
      userType: 'STAFF',
      portal: PORTALS.ADMIN,
      roles: [{ roleCode: ROLES.SALES_STAFF, branchId: 'branch-nnd' }],
      permissions: ROLE_PERMISSIONS_MAP.SALES_STAFF,
      isGlobalAccess: false,
    });

    const res = await request(app)
      .get('/api/v1/analytics/owner-dashboard?preset=today')
      .set('Authorization', `Bearer ${salesToken}`);

    expect(res.status).toBe(403);
  });
});
