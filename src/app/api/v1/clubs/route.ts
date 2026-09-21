import { route } from '@/server/http/route';
import { clubs } from '@/server/clubs/service';
import { clubListQuerySchema } from '@/shared/validation';

/** R03.4 — public club browser with the current competition's seats/points and champion badge. */
export const GET = route(
  {
    auth: 'optional',
    query: clubListQuerySchema,
    openapi: {
      method: 'get',
      path: '/clubs',
      tag: 'Clubs',
      summary: 'List clubs with seats, standing and champion badge',
    },
  },
  async (ctx) => ctx.json({ clubs: await clubs.list(ctx.query) }),
);
