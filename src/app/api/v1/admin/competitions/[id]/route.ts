import { route } from '@/server/http/route';
import { competitions } from '@/server/competitions/service';
import { UserRole } from '@/shared/enums';
import { updateCompetitionSchema, type UpdateCompetitionInput } from '@/shared/validation';

export const GET = route<undefined, undefined, { id: string }>(
  {
    roles: [UserRole.PLATFORM_ADMIN],
    openapi: {
      method: 'get',
      path: '/admin/competitions/{id}',
      tag: 'Admin',
      summary: 'Competition detail (admin)',
    },
  },
  async (ctx) =>
    ctx.json({
      competition: await competitions.detail(
        await competitions.getRowById(ctx.params.id),
        ctx.user,
      ),
    }),
);

/** R12.2 — field locks enforced by status / entries. */
export const PATCH = route<UpdateCompetitionInput, undefined, { id: string }>(
  {
    roles: [UserRole.PLATFORM_ADMIN],
    body: updateCompetitionSchema,
    openapi: {
      method: 'patch',
      path: '/admin/competitions/{id}',
      tag: 'Admin',
      summary: 'Edit a competition',
    },
  },
  async (ctx) =>
    ctx.json({
      competition: await competitions.detail(
        await competitions.update(ctx.params.id, ctx.body, ctx.user!, ctx.client),
        ctx.user,
      ),
    }),
);
