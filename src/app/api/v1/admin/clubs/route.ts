import { route } from '@/server/http/route';
import { clubs } from '@/server/clubs/service';
import { UserRole } from '@/shared/enums';
import { clubListQuerySchema, createClubSchema } from '@/shared/validation';
import type { z } from 'zod';

export const GET = route(
  {
    roles: [UserRole.PLATFORM_ADMIN],
    query: clubListQuerySchema,
    openapi: {
      method: 'get',
      path: '/admin/clubs',
      tag: 'Admin',
      summary: 'Clubs with capacity (admin)',
    },
  },
  async (ctx) => ctx.json({ clubs: await clubs.list(ctx.query) }),
);

/** R03.1 — add a club beyond the initial 26. */
export const POST = route<z.infer<typeof createClubSchema>>(
  {
    roles: [UserRole.PLATFORM_ADMIN],
    body: createClubSchema,
    openapi: { method: 'post', path: '/admin/clubs', tag: 'Admin', summary: 'Create a club' },
  },
  async (ctx) =>
    ctx.json({ club: await clubs.create(ctx.body, ctx.user!, ctx.client) }, { status: 201 }),
);
