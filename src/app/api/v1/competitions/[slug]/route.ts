import { route } from '@/server/http/route';
import { competitions } from '@/server/competitions/service';

/** R05.2 / R05.3 — detail with transparent fee breakdown, standings, fixtures, and the viewer's entry. */
export const GET = route<undefined, undefined, { slug: string }>(
  {
    auth: 'optional',
    openapi: {
      method: 'get',
      path: '/competitions/{slug}',
      tag: 'Competitions',
      summary: 'Competition detail',
    },
  },
  async (ctx) =>
    ctx.json({
      competition: await competitions.detail(
        await competitions.getRowBySlug(ctx.params.slug, ctx.user),
        ctx.user,
      ),
    }),
);
