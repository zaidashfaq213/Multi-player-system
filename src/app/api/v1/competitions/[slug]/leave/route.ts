import { route } from '@/server/http/route';
import { entries } from '@/server/competitions/entries';
import { leaveCompetitionSchema } from '@/shared/validation';
import type { z } from 'zod';

/** R04.4 — withdraw before roster lock; fee reversed. */
export const POST = route<z.infer<typeof leaveCompetitionSchema>, undefined, { slug: string }>(
  {
    body: leaveCompetitionSchema,
    openapi: {
      method: 'post',
      path: '/competitions/{slug}/leave',
      tag: 'Competitions',
      summary: 'Leave a competition before roster lock (refund)',
    },
  },
  async (ctx) =>
    ctx.json(await entries.leave(ctx.params.slug, ctx.user!, ctx.body.reason, ctx.client)),
);
