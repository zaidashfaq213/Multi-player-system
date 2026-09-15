import 'server-only';
import Redis from 'ioredis';
import { env } from '@/server/config/env';

/**
 * Shared ioredis connection (R01.4): rate-limit counters, session revocation, auth snapshots
 * and — from M3 — leaderboards, matchmaking queues and Socket.IO pub/sub.
 */
function createClient(): Redis {
  const client = new Redis(env.REDIS_URL, {
    maxRetriesPerRequest: 3,
    enableReadyCheck: true,
    keyPrefix: 'club:',
    lazyConnect: false,
  });
  client.on('error', (err) =>
    console.error(JSON.stringify({ level: 'error', msg: 'redis', error: err.message })),
  );
  return client;
}

const globalForRedis = globalThis as unknown as { __clubRedis?: Redis };
export const redis: Redis =
  globalForRedis.__clubRedis ?? (globalForRedis.__clubRedis = createClient());

export async function pingRedis(): Promise<boolean> {
  try {
    return (await redis.ping()) === 'PONG';
  } catch {
    return false;
  }
}

export async function getJson<T>(key: string): Promise<T | null> {
  const raw = await redis.get(key);
  return raw ? (JSON.parse(raw) as T) : null;
}

export async function setJson(key: string, value: unknown, ttlSeconds: number): Promise<void> {
  await redis.set(key, JSON.stringify(value), 'EX', ttlSeconds);
}

/**
 * Atomic fixed-window counter (INCR + EXPIRE in one Lua script so concurrent requests cannot
 * race the expiry). Returns the new count and seconds remaining in the window.
 */
export async function incrementWindow(
  key: string,
  windowSeconds: number,
): Promise<{ count: number; ttl: number }> {
  const result = (await redis.eval(
    `local c = redis.call('INCR', KEYS[1])
     if c == 1 then redis.call('EXPIRE', KEYS[1], ARGV[1]) end
     return {c, redis.call('TTL', KEYS[1])}`,
    1,
    key,
    windowSeconds,
  )) as [number, number];
  return { count: result[0], ttl: result[1] };
}
