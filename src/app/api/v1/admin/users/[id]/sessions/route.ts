import { route } from '@/server/http/route';
import { adminUsers } from '@/server/admin/users';
import { UserRole } from '@/shared/enums';
import { adminAccountActionSchema } from '@/shared/validation';

/** R02.11 — force logout all devices. */
export const DELETE = route<{ reason: string }, undefined, { id: string }>(
  {
    roles: [UserRole.PLATFORM_ADMIN],
    body: adminAccountActionSchema,
    openapi: {
      method: 'delete',
      path: '/admin/users/{id}/sessions',
      tag: 'Admin',
      summary: 'Revoke all sessions for a user',
    },
  },
  async (ctx) =>
    ctx.json({
      revoked: await adminUsers.revokeAllSessions(
        ctx.user!,
        ctx.params.id,
        ctx.body.reason,
        ctx.client,
      ),
    }),
);
