import { route } from '@/server/http/route';
import { competitions, toListItem } from '@/server/competitions/service';
import { UserRole } from '@/shared/enums';
import { competitionListQuerySchema, createCompetitionSchema } from '@/shared/validation';

export const GET = route(
  {
    roles: [UserRole.PLATFORM_ADMIN],
    query: competitionListQuerySchema,
    openapi: {
      method: 'get',
      path: '/admin/competitions',
      tag: 'Admin',
      summary: 'List competitions (incl. drafts)',
    },
  },
  async (ctx) => ctx.json(await competitions.list(ctx.query, true)),
);

/** R05.2 / R12.1 — create as Draft. */
export const POST = route(
  {
    roles: [UserRole.PLATFORM_ADMIN],
    body: createCompetitionSchema,
    openapi: {
      method: 'post',
      path: '/admin/competitions',
      tag: 'Admin',
      summary: 'Create a competition (draft)',
    },
  },
  async (ctx) =>
    ctx.json(
      {
        competition: toListItem(
          await competitions.create(ctx.body, ctx.user!, ctx.client),
          new Map(),
        ),
      },
      { status: 201 },
    ),
);
