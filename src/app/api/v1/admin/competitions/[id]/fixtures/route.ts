import { route } from '@/server/http/route';
import { competitions } from '@/server/competitions/service';
import { UserRole } from '@/shared/enums';
import { fixturesQuerySchema } from '@/shared/validation';
import type { z } from 'zod';

export const GET = route<undefined, z.infer<typeof fixturesQuerySchema>, { id: string }>(
  {
    roles: [UserRole.PLATFORM_ADMIN],
    query: fixturesQuerySchema,
    openapi: {
      method: 'get',
      path: '/admin/competitions/{id}/fixtures',
      tag: 'Admin',
      summary: 'Fixtures (admin)',
    },
  },
  async (ctx) =>
    ctx.json({ fixtures: await competitions.fixtures(ctx.params.id, ctx.query.round) }),
);
