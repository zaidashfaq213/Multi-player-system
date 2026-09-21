import { route } from '@/server/http/route';
import { entries } from '@/server/competitions/entries';
import { joinCompetitionSchema } from '@/shared/validation';
import type { z } from 'zod';

/** R03.6 — choose a club, pay the entry fee atomically, take the seat. */
export const POST = route<z.infer<typeof joinCompetitionSchema>, undefined, { slug: string }>(
  {
    body: joinCompetitionSchema,
    rateLimit: { name: 'join', limit: 10, windowSeconds: 60, by: 'user' },
    openapi: {
      method: 'post',
      path: '/competitions/{slug}/join',
      tag: 'Competitions',
      summary: 'Enter a competition with a club (debits the entry fee)',
    },
  },
  async (ctx) =>
    ctx.json(await entries.join(ctx.params.slug, ctx.user!, ctx.body, ctx.client), { status: 201 }),
);
