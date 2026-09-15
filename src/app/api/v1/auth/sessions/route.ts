import { route } from '@/server/http/route';
import { sessions } from '@/server/auth/sessions';

/** R02.11 — active sessions list. */
export const GET = route(
  {
    allowUnverified: true,
    openapi: {
      method: 'get',
      path: '/auth/sessions',
      tag: 'Auth',
      summary: 'List active sessions for the current user',
    },
  },
  async (ctx) =>
    ctx.json({ sessions: await sessions.listForUser(ctx.user!.id, ctx.user!.sessionId) }),
);
