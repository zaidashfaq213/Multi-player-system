import { route } from '@/server/http/route';
import { entries } from '@/server/competitions/entries';
import { toFixtureItem, fixtureInclude } from '@/server/competitions/service';
import { prisma } from '@/server/db/prisma';
import { UserRole } from '@/shared/enums';
import { updateFixtureSchema } from '@/shared/validation';
import type { z } from 'zod';

/** R05.4 — manual adjustment before the round starts. */
export const PATCH = route<
  z.infer<typeof updateFixtureSchema>,
  undefined,
  { id: string; matchId: string }
>(
  {
    roles: [UserRole.PLATFORM_ADMIN],
    body: updateFixtureSchema,
    openapi: {
      method: 'patch',
      path: '/admin/competitions/{id}/fixtures/{matchId}',
      tag: 'Admin',
      summary: 'Adjust a scheduled fixture',
    },
  },
  async (ctx) => {
    await entries.updateFixture(ctx.params.id, ctx.params.matchId, ctx.body, ctx.user!, ctx.client);
    const row = await prisma.match.findUniqueOrThrow({
      where: { id: ctx.params.matchId },
      include: fixtureInclude,
    });
    return ctx.json({ fixture: toFixtureItem(row) });
  },
);
