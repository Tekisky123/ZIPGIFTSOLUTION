import { env } from './env.js';

interface CacheEntry<T> {
  value: T;
  expiresAt: number;
}

const MAX_CACHE_ENTRIES = 600;
const store = new Map<string, CacheEntry<unknown>>();
const inflight = new Map<string, Promise<unknown>>();

function isCacheDisabled(): boolean {
  return env.NODE_ENV === 'test';
}

function evictIfNeeded(): void {
  if (store.size < MAX_CACHE_ENTRIES) return;
  const now = Date.now();
  for (const [k, entry] of store) {
    if (entry.expiresAt <= now) {
      store.delete(k);
    }
  }
  while (store.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = store.keys().next().value;
    if (oldestKey === undefined) break;
    store.delete(oldestKey);
  }
}

export const ResponseCache = {
  get<T>(key: string): T | undefined {
    if (isCacheDisabled()) return undefined;
    const hit = store.get(key);
    if (!hit) return undefined;
    if (Date.now() > hit.expiresAt) {
      store.delete(key);
      return undefined;
    }
    return hit.value as T;
  },

  set<T>(key: string, value: T, ttlMs: number): void {
    if (isCacheDisabled() || ttlMs <= 0) return;
    evictIfNeeded();
    store.set(key, {
      value,
      expiresAt: Date.now() + ttlMs,
    });
  },

  /**
   * Returns cached data if fresh, or runs `loader` once while coalescing any concurrent
   * callers requesting the same key so remote PostgreSQL isn't hit redundantly.
   */
  async getOrSet<T>(key: string, ttlMs: number, loader: () => Promise<T>): Promise<T> {
    if (isCacheDisabled()) {
      return loader();
    }

    const cached = this.get<T>(key);
    if (cached !== undefined) {
      return cached;
    }

    const pending = inflight.get(key) as Promise<T> | undefined;
    if (pending) {
      return pending;
    }

    const task = (async () => {
      try {
        const result = await loader();
        this.set(key, result, ttlMs);
        return result;
      } finally {
        inflight.delete(key);
      }
    })();

    inflight.set(key, task);
    return task;
  },

  invalidatePrefix(prefix: string): void {
    for (const k of store.keys()) {
      if (k.startsWith(prefix)) {
        store.delete(k);
      }
    }
    for (const k of inflight.keys()) {
      if (k.startsWith(prefix)) {
        inflight.delete(k);
      }
    }
  },

  invalidateAll(): void {
    store.clear();
    inflight.clear();
  },

  invalidateCatalogAndInventory(): void {
    this.invalidatePrefix('catalog:');
    this.invalidatePrefix('storefront:');
    this.invalidatePrefix('inventory:');
    this.invalidatePrefix('analytics:');
    this.invalidatePrefix('pos:catalog:');
  },
};
