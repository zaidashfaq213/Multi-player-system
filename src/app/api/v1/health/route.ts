import { route } from '@/server/http/route';
import { pingDatabase } from '@/server/db/prisma';
import { pingRedis } from '@/server/redis/redis';
import type { HealthResponse } from '@/shared/api';
import pkg from '../../../../../package.json';

export const dynamic = 'force-dynamic';

/** Liveness + dependency check for load balancers and the admin dashboard. */
export const GET = route(
  {
    auth: 'public',
    openapi: { method: 'get', path: '/health', tag: 'System', summary: 'Health check' },
  },
  async (ctx) => {
    const [database, redis] = await Promise.all([pingDatabase(), pingRedis()]);
    const body: HealthResponse = {
      status: database && redis ? 'ok' : 'degraded',
      uptimeSeconds: Math.round(process.uptime()),
      version: pkg.version,
      checks: { database: database ? 'up' : 'down', redis: redis ? 'up' : 'down' },
    };
    return ctx.json(body, { status: body.status === 'ok' ? 200 : 503 });
  },
);
