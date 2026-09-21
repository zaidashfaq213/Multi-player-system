import { route } from '@/server/http/route';
import { entries } from '@/server/competitions/entries';
import { UserRole } from '@/shared/enums';
import { transferPlayerSchema } from '@/shared/validation';
import type { z } from 'zod';

/** R04.3 / R12.7 — move a player between clubs before roster lock (audited, wallet untouched). */
export const POST = route<z.infer<typeof transferPlayerSchema>, undefined, { id: string }>(
  {
    roles: [UserRole.PLATFORM_ADMIN],
    body: transferPlayerSchema,
    openapi: {
      method: 'post',
      path: '/admin/competitions/{id}/transfer',
      tag: 'Admin',
      summary: 'Transfer a player to another club',
    },
  },
  async (ctx) =>
    ctx.json({ entry: await entries.transfer(ctx.params.id, ctx.body, ctx.user!, ctx.client) }),
);
