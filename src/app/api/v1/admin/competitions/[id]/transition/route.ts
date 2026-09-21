import { route } from '@/server/http/route';
import { competitions } from '@/server/competitions/service';
import { UserRole } from '@/shared/enums';
import { transitionCompetitionSchema, type TransitionCompetitionInput } from '@/shared/validation';

/** R05.5 — draft → open → active → completed | voided. Activation locks rosters and generates fixtures. */
export const POST = route<TransitionCompetitionInput, undefined, { id: string }>(
  {
    roles: [UserRole.PLATFORM_ADMIN],
    body: transitionCompetitionSchema,
    openapi: {
      method: 'post',
      path: '/admin/competitions/{id}/transition',
      tag: 'Admin',
      summary: 'Change competition status',
    },
  },
  async (ctx) =>
    ctx.json({
      competition: await competitions.detail(
        await competitions.transition(ctx.params.id, ctx.body, ctx.user!, ctx.client),
        ctx.user,
      ),
    }),
);
