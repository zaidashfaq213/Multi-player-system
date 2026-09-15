import { route } from '@/server/http/route';
import { adminUsers } from '@/server/admin/users';
import { UserRole } from '@/shared/enums';
import { adminAccountActionSchema } from '@/shared/validation';

/** R13.3 — audited, mandatory reason. */
export const POST = route<{ reason: string; until?: string }, undefined, { id: string }>(
  {
    roles: [UserRole.PLATFORM_ADMIN],
    body: adminAccountActionSchema,
    openapi: {
      method: 'post',
      path: '/admin/users/{id}/verify-email',
      tag: 'Admin',
      summary: 'Manually mark the email as verified',
    },
  },
  async (ctx) =>
    ctx.json({
      user: await adminUsers.verifyEmail(ctx.user!, ctx.params.id, ctx.body.reason, ctx.client),
    }),
);
