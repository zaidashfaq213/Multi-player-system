import { route } from '@/server/http/route';
import { adminUsers } from '@/server/admin/users';
import { UserRole } from '@/shared/enums';
import { adminSetRoleSchema } from '@/shared/validation';

/** R02.9 / R13.4 — assign or revoke Club Admin. Platform Admin cannot be granted here by design. */
export const PATCH = route<
  { role: 'player' | 'club_admin'; reason: string },
  undefined,
  { id: string }
>(
  {
    roles: [UserRole.PLATFORM_ADMIN],
    body: adminSetRoleSchema,
    openapi: {
      method: 'patch',
      path: '/admin/users/{id}/role',
      tag: 'Admin',
      summary: 'Set a user role (player | club_admin)',
    },
  },
  async (ctx) =>
    ctx.json({
      user: await adminUsers.setRole(
        ctx.user!,
        ctx.params.id,
        ctx.body.role,
        ctx.body.reason,
        ctx.client,
      ),
    }),
);
