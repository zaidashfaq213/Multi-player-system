import { route } from '@/server/http/route';
import { clubs } from '@/server/clubs/service';
import { UserRole } from '@/shared/enums';
import { updateClubSchema, type UpdateClubInput } from '@/shared/validation';

/** R12.6 — name, description, badge colour, captain assignment (captain becomes Club Admin). */
export const PATCH = route<UpdateClubInput, undefined, { letter: string }>(
  {
    roles: [UserRole.PLATFORM_ADMIN],
    body: updateClubSchema,
    openapi: {
      method: 'patch',
      path: '/admin/clubs/{letter}',
      tag: 'Admin',
      summary: 'Configure a club / assign captain',
    },
  },
  async (ctx) =>
    ctx.json({ club: await clubs.update(ctx.params.letter, ctx.body, ctx.user!, ctx.client) }),
);
