import { Redis } from 'ioredis';
import { env } from './env.js';
import { logger } from './logger.js';

let redisClient: Redis | null = null;
let redisAvailable = false;

export function getRedisClient(): Redis | null {
  if (env.NODE_ENV === 'test') {
    return null;
  }
  if (!redisClient) {
    redisClient = new Redis(env.REDIS_URL, {
      lazyConnect: true,
      maxRetriesPerRequest: 1,
      enableOfflineQueue: false,
      retryStrategy: () => null,
    });
    redisClient.on('ready', () => {
      redisAvailable = true;
      logger.info('Redis connection ready');
    });
    redisClient.on('error', () => {
      redisAvailable = false;
    });
    redisClient.connect().catch(() => {
      redisAvailable = false;
      logger.warn('Redis unavailable; using in-memory fallback for session revocation and rate limits');
    });
  }
  return redisAvailable ? redisClient : null;
}

const memoryRevocations = new Map<string, number>();
const memoryCounters = new Map<string, { count: number; expiresAt: number }>();

export const SessionRevocationStore = {
  async revoke(sessionId: string, ttlSeconds = 900): Promise<void> {
    const client = getRedisClient();
    if (client) {
      await client.set(`revoked:session:${sessionId}`, '1', 'EX', ttlSeconds);
      return;
    }
    memoryRevocations.set(sessionId, Date.now() + ttlSeconds * 1000);
  },

  async isRevoked(sessionId: string): Promise<boolean> {
    const client = getRedisClient();
    if (client) {
      const val = await client.get(`revoked:session:${sessionId}`);
      return val === '1';
    }
    const exp = memoryRevocations.get(sessionId);
    if (!exp) return false;
    if (Date.now() > exp) {
      memoryRevocations.delete(sessionId);
      return false;
    }
    return true;
  },

  clearMemoryStore() {
    memoryRevocations.clear();
    memoryCounters.clear();
  },
};

export const RateLimitStore = {
  async consume(key: string, maxRequests: number, windowSeconds: number): Promise<{ allowed: boolean; remaining: number }> {
    const client = getRedisClient();
    if (client) {
      const count = await client.incr(key);
      if (count === 1) {
        await client.expire(key, windowSeconds);
      }
      return {
        allowed: count <= maxRequests,
        remaining: Math.max(0, maxRequests - count),
      };
    }

    const now = Date.now();
    const existing = memoryCounters.get(key);
    if (!existing || now > existing.expiresAt) {
      memoryCounters.set(key, { count: 1, expiresAt: now + windowSeconds * 1000 });
      return { allowed: true, remaining: maxRequests - 1 };
    }
    existing.count += 1;
    return {
      allowed: existing.count <= maxRequests,
      remaining: Math.max(0, maxRequests - existing.count),
    };
  },
};
