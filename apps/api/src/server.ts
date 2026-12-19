import { prisma } from '@gso/database';
import { createApp } from './app.js';
import { env } from './config/env.js';
import { logger } from './config/logger.js';

const app = createApp();

const server = app.listen(env.API_PORT, env.API_HOST, () => {
  logger.info(`GiftSolutionOnline API listening on http://${env.API_HOST}:${env.API_PORT}`);
});

async function shutdown(signal: string) {
  logger.info({ signal }, 'Shutting down API server...');
  server.close(async () => {
    await prisma.$disconnect();
    process.exit(0);
  });
}

process.on('SIGTERM', () => void shutdown('SIGTERM'));
process.on('SIGINT', () => void shutdown('SIGINT'));
