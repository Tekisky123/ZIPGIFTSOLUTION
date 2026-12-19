import { Router, type Response } from 'express';
import {
  changePasswordSchema,
  forgotPasswordSchema,
  loginSchema,
  registerCustomerSchema,
  resetPasswordSchema,
  uuidSchema,
} from '@gso/validations';
import { AppError, ErrorCodes } from '@gso/shared';
import { env } from '../../config/env.js';
import { authenticate, rateLimitMiddleware } from '../../middleware/auth.js';
import { validateRequest } from '../../middleware/validate.js';
import { AuthService } from './auth.service.js';
import { z } from 'zod';

const LEGACY_REFRESH_COOKIE_NAME = 'gso_refresh_token';

function refreshCookieName(portal?: string): string {
  const normalized = portal?.trim().toLowerCase();
  if (normalized === 'storefront' || normalized === 'admin' || normalized === 'pos') {
    return `gso_refresh_${normalized}`;
  }
  return LEGACY_REFRESH_COOKIE_NAME;
}

function setRefreshCookie(res: Response, token: string, portal?: string) {
  const isProd = env.NODE_ENV === 'production';
  res.cookie(refreshCookieName(portal), token, {
    httpOnly: true,
    secure: isProd,
    sameSite: isProd ? 'none' : 'lax',
    path: '/api/v1/auth',
    maxAge: env.JWT_REFRESH_EXPIRES_DAYS * 24 * 60 * 60 * 1000,
  });
}

export const authRouter: Router = Router();

function isMobileClient(req: { header: (name: string) => string | undefined }): boolean {
  return req.header('x-client-platform')?.toLowerCase() === 'mobile';
}

authRouter.post(
  '/register',
  rateLimitMiddleware({ prefix: 'auth_register', maxRequests: 10, windowSeconds: 60 }),
  validateRequest({ body: registerCustomerSchema }),
  async (req, res, next) => {
    try {
      const result = await AuthService.registerCustomer(req.body, {
        ipAddress: req.ip,
        userAgent: req.header('user-agent'),
      });
      setRefreshCookie(res, result.refreshToken, 'STOREFRONT');
      res.status(201).json({
        success: true,
        data: {
          accessToken: result.accessToken,
          ...(isMobileClient(req) ? { refreshToken: result.refreshToken } : {}),
          sessionId: result.sessionId,
          user: result.user,
        },
      });
    } catch (err) {
      next(err);
    }
  }
);

authRouter.post(
  '/login',
  rateLimitMiddleware({ prefix: 'auth_login', maxRequests: 20, windowSeconds: 60 }),
  validateRequest({ body: loginSchema }),
  async (req, res, next) => {
    try {
      const result = await AuthService.login(req.body, {
        ipAddress: req.ip,
        userAgent: req.header('user-agent'),
      });
      setRefreshCookie(res, result.refreshToken, req.body.portal);
      res.status(200).json({
        success: true,
        data: {
          accessToken: result.accessToken,
          ...(isMobileClient(req) ? { refreshToken: result.refreshToken } : {}),
          sessionId: result.sessionId,
          user: result.user,
        },
      });
    } catch (err) {
      next(err);
    }
  }
);

authRouter.post('/refresh', async (req, res, next) => {
  try {
    const requestedPortal =
      typeof req.body?.portal === 'string' &&
      ['STOREFRONT', 'ADMIN', 'POS'].includes(req.body.portal)
        ? (req.body.portal as 'STOREFRONT' | 'ADMIN' | 'POS')
        : undefined;
    const cookieName = refreshCookieName(requestedPortal);
    const rawToken =
      (req.cookies?.[cookieName] as string | undefined) ??
      (!requestedPortal
        ? (req.cookies?.[LEGACY_REFRESH_COOKIE_NAME] as string | undefined)
        : undefined) ??
      (typeof req.body?.refreshToken === 'string' ? req.body.refreshToken : undefined);

    if (!rawToken) {
      throw new AppError('Refresh token is missing', 401, ErrorCodes.UNAUTHORIZED);
    }

    const result = await AuthService.refresh(
      rawToken,
      {
        ipAddress: req.ip,
        userAgent: req.header('user-agent'),
      },
      requestedPortal
    );
    setRefreshCookie(res, result.refreshToken, result.portal);
    res.status(200).json({
      success: true,
      data: {
        accessToken: result.accessToken,
        ...(isMobileClient(req) ? { refreshToken: result.refreshToken } : {}),
        sessionId: result.sessionId,
      },
    });
  } catch (err) {
    next(err);
  }
});

authRouter.post('/logout', authenticate, async (req, res, next) => {
  try {
    const cookieName = refreshCookieName(req.auth?.portal);
    const rawToken =
      (req.cookies?.[cookieName] as string | undefined) ??
      (req.cookies?.[LEGACY_REFRESH_COOKIE_NAME] as string | undefined);
    await AuthService.logout(req.auth!.sessionId, rawToken);
    const isProd = env.NODE_ENV === 'production';
    res.clearCookie(cookieName, {
      path: '/api/v1/auth',
      secure: isProd,
      sameSite: isProd ? 'none' : 'lax',
    });
    res.clearCookie(LEGACY_REFRESH_COOKIE_NAME, {
      path: '/api/v1/auth',
      secure: isProd,
      sameSite: isProd ? 'none' : 'lax',
    });
    res.status(200).json({ success: true, data: { loggedOut: true } });
  } catch (err) {
    next(err);
  }
});

authRouter.post(
  '/forgot-password',
  rateLimitMiddleware({ prefix: 'auth_forgot', maxRequests: 5, windowSeconds: 60 }),
  validateRequest({ body: forgotPasswordSchema }),
  async (req, res, next) => {
    try {
      const result = await AuthService.forgotPassword(req.body, req.ip);
      res.status(200).json({ success: true, data: result });
    } catch (err) {
      next(err);
    }
  }
);

authRouter.post(
  '/reset-password',
  rateLimitMiddleware({ prefix: 'auth_reset', maxRequests: 10, windowSeconds: 60 }),
  validateRequest({ body: resetPasswordSchema }),
  async (req, res, next) => {
    try {
      await AuthService.resetPassword(req.body, req.ip);
      res.status(200).json({ success: true, data: { reset: true } });
    } catch (err) {
      next(err);
    }
  }
);

authRouter.post(
  '/change-password',
  authenticate,
  validateRequest({ body: changePasswordSchema }),
  async (req, res, next) => {
    try {
      await AuthService.changePassword(req.auth!.sub, req.body, req.ip);
      res.status(200).json({ success: true, data: { changed: true } });
    } catch (err) {
      next(err);
    }
  }
);

authRouter.get('/me', authenticate, async (req, res, next) => {
  try {
    const me = await AuthService.getMe(req.auth!.sub);
    res.status(200).json({ success: true, data: me });
  } catch (err) {
    next(err);
  }
});

authRouter.post(
  '/sessions/:id/revoke',
  authenticate,
  validateRequest({ params: z.object({ id: uuidSchema }) }),
  async (req, res, next) => {
    try {
      await AuthService.revokeSession(String(req.params.id), req.auth!, req.ip);
      res.status(200).json({ success: true, data: { revoked: true } });
    } catch (err) {
      next(err);
    }
  }
);
