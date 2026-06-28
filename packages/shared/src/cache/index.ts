import Redis from 'ioredis';
import { metrics } from '@app/observability';
import { sharedConfig } from '../config';

let client: Redis | null = null;

export function getRedis(): Redis {
  if (!client) {
    client = new Redis({
      host: sharedConfig.redis.host,
      port: sharedConfig.redis.port,
      maxRetriesPerRequest: null,
      lazyConnect: false,
    });
  }
  return client;
}

export async function cacheOrder(
  id: string,
  value: unknown,
  ttlSeconds = 3600
): Promise<void> {
  try {
    await getRedis().set(`order:${id}`, JSON.stringify(value), 'EX', ttlSeconds);
    metrics.increment('CACHE_REQUESTS', 1, { operation: 'set', result: 'ok' });
  } catch {
    metrics.increment('CACHE_REQUESTS', 1, { operation: 'set', result: 'error' });
  }
}

export async function getCachedOrder<T = unknown>(id: string): Promise<T | null> {
  const raw = await getRedis().get(`order:${id}`);
  metrics.increment('CACHE_REQUESTS', 1, {
    operation: 'get',
    result: raw ? 'hit' : 'miss',
  });
  return raw ? (JSON.parse(raw) as T) : null;
}

export async function closeRedis(): Promise<void> {
  if (client) {
    client.disconnect();
    client = null;
  }
}
