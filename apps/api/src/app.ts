import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import express, { type Express, type RequestHandler } from 'express';
import helmet from 'helmet';
import cors from 'cors';
import compression from 'compression';
import cookieParser from 'cookie-parser';
import { prisma } from '@gso/database';
import { env } from './config/env.js';
import { errorHandler, notFoundHandler } from './middleware/error-handler.js';
import { authRouter } from './modules/auth/auth.routes.js';
import { usersRouter } from './modules/users/users.routes.js';
import { auditRouter } from './modules/audit/audit.routes.js';
import { branchesRouter } from './modules/branches/branches.routes.js';
import { catalogRouter } from './modules/catalog/catalog.routes.js';
import { inventoryRouter } from './modules/inventory/inventory.routes.js';
import { purchasesRouter } from './modules/purchases/purchases.routes.js';
import { posRouter } from './modules/pos/pos.routes.js';
import { storefrontRouter } from './modules/storefront/storefront.routes.js';
import { ordersRouter } from './modules/orders/orders.routes.js';
import { paymentsRouter } from './modules/payments/payments.routes.js';
import { financeRouter } from './modules/finance/finance.routes.js';
import { analyticsRouter } from './modules/analytics/analytics.routes.js';
import { notificationsRouter } from './modules/notifications/notifications.routes.js';
import { offersRouter } from './modules/offers/offers.routes.js';
import { complianceRouter } from './modules/compliance/compliance.routes.js';

export function createApp(): Express {
  const app = express();

  const helmetMiddleware = (
    typeof helmet === 'function'
      ? helmet
      : (helmet as unknown as { default: (opts?: Record<string, unknown>) => RequestHandler })
          .default
  ) as (opts?: Record<string, unknown>) => RequestHandler;

  app.set('trust proxy', 1);
  app.set('etag', 'strong');
  app.disable('x-powered-by');
  app.use(
    helmetMiddleware({
      referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
      crossOriginResourcePolicy: { policy: 'cross-origin' },
    })
  );
  app.use(
    cors({
      origin: env.corsOrigins,
      credentials: true,
    })
  );
  app.use(compression({ threshold: 256, level: 6 }));
  app.use(express.json({ limit: '10mb' }));
  app.use(express.urlencoded({ extended: true }));
  app.use(cookieParser());

  let uploadsDir = path.resolve(process.cwd(), 'uploads');
  try {
    fs.mkdirSync(path.join(uploadsDir, 'custom-quotes'), { recursive: true });
  } catch {
    uploadsDir = path.join(os.tmpdir(), 'gso-uploads');
    fs.mkdirSync(path.join(uploadsDir, 'custom-quotes'), { recursive: true });
  }
  app.use('/uploads', express.static(uploadsDir, { maxAge: '7d', immutable: true }));

  app.use((req, res, next) => {
    const requestId = req.header('x-request-id') ?? crypto.randomUUID();
    res.setHeader('x-request-id', requestId);
    next();
  });

  app.get('/', (_req, res) => {
    res.status(200).json({
      success: true,
      data: {
        service: 'giftsolutiononline-api',
        status: 'ok',
        apiBase: '/api/v1',
        health: '/api/v1/healthz',
      },
    });
  });

  app.get('/api/v1/healthz', (_req, res) => {
    res.status(200).json({
      success: true,
      data: {
        service: 'giftsolutiononline-api',
        status: 'ok',
        timestamp: new Date().toISOString(),
      },
    });
  });

  app.get('/api/v1/readyz', async (_req, res) => {
    try {
      await prisma.$queryRaw`SELECT 1`;
      return res.status(200).json({
        success: true,
        data: { database: 'connected' },
      });
    } catch {
      return res.status(503).json({
        success: false,
        error: {
          code: 'SERVICE_UNAVAILABLE',
          message: 'Database connection is not ready',
        },
      });
    }
  });

  app.get('/api/v1', (_req, res) => {
    res.status(200).json({
      success: true,
      data: {
        name: 'GiftSolutionOnline Unified ERP, E-commerce & POS API',
        version: 'v1',
      },
    });
  });

  app.use('/api/v1/auth', authRouter);
  app.use('/api/v1/users', usersRouter);
  app.use('/api/v1/audit-logs', auditRouter);
  app.use('/api/v1/branches', branchesRouter);
  app.use('/api/v1/catalog', catalogRouter);
  app.use('/api/v1/inventory', inventoryRouter);
  app.use('/api/v1/purchases', purchasesRouter);
  app.use('/api/v1/pos', posRouter);
  app.use('/api/v1/storefront', storefrontRouter);
  app.use('/api/v1/orders', ordersRouter);
  app.use('/api/v1/payments', paymentsRouter);
  app.use('/api/v1/finance', financeRouter);
  app.use('/api/v1/analytics', analyticsRouter);
  app.use('/api/v1/notifications', notificationsRouter);
  app.use('/api/v1/offers', offersRouter);
  app.use('/api/v1/compliance', complianceRouter);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
