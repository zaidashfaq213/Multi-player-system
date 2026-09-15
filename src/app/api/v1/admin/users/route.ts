import { route } from '@/server/http/route';
import { adminUsers } from '@/server/admin/users';
import { UserRole } from '@/shared/enums';
import { adminUserListSchema } from '@/shared/validation';

export const GET = route(
  {
    roles: [UserRole.PLATFORM_ADMIN],
    query: adminUserListSchema,
    openapi: {
      method: 'get',
      path: '/admin/users',
      tag: 'Admin',
      summary: 'Search and list users',
    },
  },
  async (ctx) => ctx.json(await adminUsers.list(ctx.query)),
);
