import { route } from '@/server/http/route';
import { entries } from '@/server/competitions/entries';

export const GET = route(
  {
    openapi: {
      method: 'get',
      path: '/users/me/competitions',
      tag: 'Users',
      summary: 'My competition entries',
    },
  },
  async (ctx) => ctx.json({ entries: await entries.mine(ctx.user!.id) }),
);
