import type { NextFunction, Request, Response } from 'express';
import { AppError, ErrorCodes, type PermissionCode, type PortalCode, ROLES } from '@gso/shared';
import { RateLimitStore, SessionRevocationStore } from '../config/redis.js';
import { type AccessTokenPayload, verifyAccessToken } from '../modules/auth/auth.crypto.js';

declare global {
  namespace Express {
    interface Request {
      auth?: AccessTokenPayload;
      branchScopeId?: string | null;
    }
  }
}

export async function authenticate(req: Request, _res: Response, next: NextFunction) {
  try {
    const authHeader = req.header('authorization');
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      throw new AppError('Authentication token is required', 401, ErrorCodes.UNAUTHORIZED);
    }

    const token = authHeader.slice(7).trim();
    let payload: AccessTokenPayload;
    try {
      payload = verifyAccessToken(token);
    } catch {
      throw new AppError('Invalid or expired access token', 401, ErrorCodes.UNAUTHORIZED);
    }

    const revoked = await SessionRevocationStore.isRevoked(payload.sessionId);
    if (revoked) {
      throw new AppError('Session has been revoked', 401, ErrorCodes.UNAUTHORIZED);
    }

    req.auth = payload;
    next();
  } catch (err) {
    next(err);
  }
}

/**
 * Populates `req.auth` when a valid non-revoked Bearer token is supplied,
 * without rejecting unauthenticated public requests.
 */
export async function optionalAuthenticate(req: Request, _res: Response, next: NextFunction) {
  try {
    const authHeader = req.header('authorization');
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return next();
    }
    const token = authHeader.slice(7).trim();
    const payload = verifyAccessToken(token);
    const revoked = await SessionRevocationStore.isRevoked(payload.sessionId);
    if (!revoked) {
      req.auth = payload;
    }
  } catch {
    // Public route continues unauthenticated if optional token is invalid/expired
  }
  next();
}

export function requirePortal(...allowedPortals: PortalCode[]) {
  return (req: Request, _res: Response, next: NextFunction) => {
    if (!req.auth) {
      return next(new AppError('Authentication required', 401, ErrorCodes.UNAUTHORIZED));
    }
    if (!allowedPortals.includes(req.auth.portal)) {
      return next(
        new AppError(
          `Access denied for ${req.auth.portal} portal`,
          403,
          ErrorCodes.FORBIDDEN
        )
      );
    }
    next();
  };
}

export function requirePermission(...requiredPermissions: PermissionCode[]) {
  return (req: Request, _res: Response, next: NextFunction) => {
    if (!req.auth) {
      return next(new AppError('Authentication required', 401, ErrorCodes.UNAUTHORIZED));
    }

    const isSuperOrOwner = req.auth.roles.some(
      (r) => r.roleCode === ROLES.SUPER_ADMIN || r.roleCode === ROLES.OWNER
    );
    if (isSuperOrOwner) {
      return next();
    }

    const hasAny = requiredPermissions.some((perm) => req.auth!.permissions.includes(perm));
    if (!hasAny) {
      return next(
        new AppError('Insufficient permissions for this operation', 403, ErrorCodes.FORBIDDEN)
      );
    }
    next();
  };
}

export function enforceBranchScope(req: Request, _res: Response, next: NextFunction) {
  if (!req.auth) {
    return next(new AppError('Authentication required', 401, ErrorCodes.UNAUTHORIZED));
  }

  const requestedBranchId =
    req.header('x-branch-id') ??
    (typeof req.query.branchId === 'string' ? req.query.branchId : undefined) ??
    (typeof req.body?.branchId === 'string' ? req.body.branchId : undefined);

  if (req.auth.isGlobalAccess) {
    req.branchScopeId =
      requestedBranchId && requestedBranchId !== 'ALL' ? requestedBranchId : null;
    return next();
  }

  const assignedBranchIds = req.auth.roles
    .map((r) => r.branchId)
    .filter((id): id is string => Boolean(id));

  if (assignedBranchIds.length === 0) {
    return next(new AppError('No branch assigned to staff account', 403, ErrorCodes.FORBIDDEN));
  }

  if (requestedBranchId) {
    if (requestedBranchId === 'ALL' || !assignedBranchIds.includes(requestedBranchId)) {
      return next(
        new AppError('Access denied for requested branch', 403, ErrorCodes.FORBIDDEN)
      );
    }
    req.branchScopeId = requestedBranchId;
    return next();
  }

  req.branchScopeId = assignedBranchIds[0] ?? null;
  next();
}

export function rateLimitMiddleware(options: {
  prefix: string;
  maxRequests: number;
  windowSeconds: number;
}) {
  return async (req: Request, res: Response, next: NextFunction) => {
    try {
      const ip = req.ip ?? 'unknown';
      const key = `rl:${options.prefix}:${ip}`;
      const result = await RateLimitStore.consume(
        key,
        options.maxRequests,
        options.windowSeconds
      );
      res.setHeader('X-RateLimit-Remaining', String(result.remaining));
      if (!result.allowed) {
        throw new AppError(
          'Too many requests. Please try again later.',
          429,
          ErrorCodes.RATE_LIMITED
        );
      }
      next();
    } catch (err) {
      next(err);
    }
  };
}
