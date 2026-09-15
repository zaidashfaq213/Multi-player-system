import { route } from '@/server/http/route';
import { getProfileByUsername } from '@/server/users/profile';
import { UserRole } from '@/shared/enums';

/** Public profile (R04.2: email visible to Platform Admins only). */
export const GET = route<undefined, undefined, { username: string }>(
  {
    auth: 'optional',
    openapi: {
      method: 'get',
      path: '/users/{username}',
      tag: 'Users',
      summary: 'Public profile by username',
    },
  },
  async (ctx) =>
    ctx.json({
      user: await getProfileByUsername(
        ctx.params.username,
        ctx.user?.role === UserRole.PLATFORM_ADMIN,
      ),
    }),
);
