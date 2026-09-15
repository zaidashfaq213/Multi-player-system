import { route } from '@/server/http/route';
import { listClubs } from '@/server/clubs/service';

/** R03.4 (read-only in M1; join flow and standings arrive in M2). */
export const GET = route(
  {
    auth: 'public',
    openapi: { method: 'get', path: '/clubs', tag: 'Clubs', summary: 'List the 26 clubs' },
  },
  async (ctx) => ctx.json({ clubs: await listClubs() }),
);
