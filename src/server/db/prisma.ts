import 'server-only';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '@/generated/prisma/client';
import { env, isProduction } from '@/server/config/env';

/**
 * Process-wide Prisma client (R17.1: only a connection pool lives in memory). Cached on
 * globalThis so Next.js dev hot-reloads do not open a new pool on every change.
 *
 * `passwordHash` is omitted globally — it must be opted back in explicitly (auth service
 * only), which makes accidental leakage in an API response impossible (R16.1).
 */
function createClient() {
  const adapter = new PrismaPg({
    connectionString: env.DATABASE_URL,
    max: 20,
    idleTimeoutMillis: 30_000,
  });
  return new PrismaClient({
    adapter,
    omit: { user: { passwordHash: true } },
    log: isProduction ? ['error'] : ['error', 'warn'],
  });
}

const globalForPrisma = globalThis as unknown as { __clubPrisma?: ReturnType<typeof createClient> };
export const prisma =
  globalForPrisma.__clubPrisma ?? (globalForPrisma.__clubPrisma = createClient());

export type Db = typeof prisma;
export type { Prisma } from '@/generated/prisma/client';

export async function pingDatabase(): Promise<boolean> {
  try {
    await prisma.$queryRaw`SELECT 1`;
    return true;
  } catch {
    return false;
  }
}
