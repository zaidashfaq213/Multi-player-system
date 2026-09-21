import { route } from '@/server/http/route';
import { competitions } from '@/server/competitions/service';

export const GET = route<undefined, undefined, { slug: string }>(
  {
    auth: 'optional',
    openapi: {
      method: 'get',
      path: '/competitions/{slug}/standings',
      tag: 'Competitions',
      summary: 'Standings table',
    },
  },
  async (ctx) => {
    const detail = await competitions.detail(
      await competitions.getRowBySlug(ctx.params.slug, ctx.user),
      ctx.user,
    );
    return ctx.json({ standings: detail.standings });
  },
);
