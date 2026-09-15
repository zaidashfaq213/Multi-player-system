import { route } from '@/server/http/route';
import { authService } from '@/server/auth/service';
import { usersService } from '@/server/users/service';
import { updateProfileSchema } from '@/shared/validation';

export const GET = route(
  {
    allowUnverified: true,
    openapi: {
      method: 'get',
      path: '/users/me',
      tag: 'Users',
      summary: 'Own profile (includes email)',
    },
  },
  async (ctx) => ctx.json({ user: await authService.me(ctx.user!) }),
);

/** R02.7 */
export const PATCH = route(
  {
    allowUnverified: true,
    body: updateProfileSchema,
    openapi: {
      method: 'patch',
      path: '/users/me',
      tag: 'Users',
      summary: 'Update display name, bio or country',
    },
  },
  async (ctx) =>
    ctx.json({ user: await usersService.updateProfile(ctx.user!, ctx.body, ctx.client) }),
);
