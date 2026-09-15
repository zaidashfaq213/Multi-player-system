import { route } from '@/server/http/route';
import { adminUsers } from '@/server/admin/users';
import { UserRole } from '@/shared/enums';

export const GET = route<undefined, undefined, { id: string }>(
  {
    roles: [UserRole.PLATFORM_ADMIN],
    openapi: {
      method: 'get',
      path: '/admin/users/{id}',
      tag: 'Admin',
      summary: 'User detail with sessions',
    },
  },
  async (ctx) => ctx.json(await adminUsers.get(ctx.params.id)),
);
