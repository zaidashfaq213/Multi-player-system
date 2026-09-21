import { z } from 'zod';
import { route } from '@/server/http/route';
import { clubs } from '@/server/clubs/service';
import { updateClubSchema } from '@/shared/validation';

const q = z.object({ competitionId: z.uuid().optional() });

/** R03.5 / R04.2 */
export const GET = route<undefined, z.infer<typeof q>, { letter: string }>(
  {
    auth: 'optional',
    query: q,
    openapi: {
      method: 'get',
      path: '/clubs/{letter}',
      tag: 'Clubs',
      summary: 'Club detail with roster slots, history and wins',
    },
  },
  async (ctx) =>
    ctx.json({ club: await clubs.detail(ctx.params.letter, ctx.user, ctx.query.competitionId) }),
);

/** Captain: description only. Platform Admin: everything (see /admin/clubs). */
export const PATCH = route<z.infer<typeof updateClubSchema>, undefined, { letter: string }>(
  {
    body: updateClubSchema,
    openapi: {
      method: 'patch',
      path: '/clubs/{letter}',
      tag: 'Clubs',
      summary: 'Captain edits the club description',
    },
  },
  async (ctx) =>
    ctx.json({ club: await clubs.update(ctx.params.letter, ctx.body, ctx.user!, ctx.client) }),
);
