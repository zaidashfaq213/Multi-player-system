import { route } from '@/server/http/route';
import { authService } from '@/server/auth/service';
import { changePasswordSchema } from '@/shared/validation';

export const POST = route(
  {
    allowUnverified: true,
    body: changePasswordSchema,
    rateLimit: { name: 'change-password', limit: 5, windowSeconds: 900, by: 'user' },
    openapi: {
      method: 'post',
      path: '/auth/change-password',
      tag: 'Auth',
      summary: 'Change password (signs out other devices)',
    },
  },
  async (ctx) => {
    await authService.changePassword(ctx.user!, ctx.body, ctx.client);
    return ctx.json({ message: 'Password changed. Other devices have been signed out.' });
  },
);
