import { route } from '@/server/http/route';
import { competitions } from '@/server/competitions/service';
import { UserRole } from '@/shared/enums';
import { competitionListQuerySchema } from '@/shared/validation';

/** Competition lobby — drafts are hidden from players. */
export const GET = route(
  {
    auth: 'optional',
    query: competitionListQuerySchema,
    openapi: {
      method: 'get',
      path: '/competitions',
      tag: 'Competitions',
      summary: 'List competitions',
    },
  },
  async (ctx) =>
    ctx.json(await competitions.list(ctx.query, ctx.user?.role === UserRole.PLATFORM_ADMIN)),
);
