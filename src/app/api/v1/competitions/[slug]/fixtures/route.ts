import { route } from '@/server/http/route';
import { competitions } from '@/server/competitions/service';
import { fixturesQuerySchema } from '@/shared/validation';
import type { z } from 'zod';

/** R05.4 — fixtures are public once generated. */
export const GET = route<undefined, z.infer<typeof fixturesQuerySchema>, { slug: string }>(
  {
    auth: 'optional',
    query: fixturesQuerySchema,
    openapi: {
      method: 'get',
      path: '/competitions/{slug}/fixtures',
      tag: 'Competitions',
      summary: 'Fixture list (optionally one round)',
    },
  },
  async (ctx) => {
    const row = await competitions.getRowBySlug(ctx.params.slug, ctx.user);
    return ctx.json({ fixtures: await competitions.fixtures(row.id, ctx.query.round) });
  },
);
