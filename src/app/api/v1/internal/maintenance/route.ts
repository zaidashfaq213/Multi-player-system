import { timingSafeEqual } from 'node:crypto';
import { route } from '@/server/http/route';
import { ApiError, ErrorCode } from '@/server/http/errors';
import { env } from '@/server/config/env';
import { runAuthCleanup } from '@/server/maintenance/cleanup';

/** Cron-triggered housekeeping. Protected by MAINTENANCE_SECRET (Authorization: Bearer <secret>). */
export const POST = route(
  {
    auth: 'public',
    openapi: {
      method: 'post',
      path: '/internal/maintenance',
      tag: 'System',
      summary: 'Run auth-table cleanup (cron)',
    },
  },
  async (ctx) => {
    const presented = ctx.req.headers.get('authorization')?.replace(/^Bearer\s+/i, '') ?? '';
    const expected = env.MAINTENANCE_SECRET ?? '';
    const ok =
      expected.length > 0 &&
      presented.length === expected.length &&
      timingSafeEqual(Buffer.from(presented), Buffer.from(expected));
    if (!ok) throw ApiError.unauthorized(ErrorCode.AUTH_REQUIRED, 'Invalid maintenance secret.');
    return ctx.json({ deleted: await runAuthCleanup() });
  },
);
