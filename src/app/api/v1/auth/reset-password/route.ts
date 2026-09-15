import { route } from '@/server/http/route';
import { authService } from '@/server/auth/service';
import { resetPasswordSchema } from '@/shared/validation';

/** R02.4 */
export const POST = route(
  {
    auth: 'public',
    body: resetPasswordSchema,
    rateLimit: { name: 'reset-password', limit: 10, windowSeconds: 3600 },
    openapi: {
      method: 'post',
      path: '/auth/reset-password',
      tag: 'Auth',
      summary: 'Set a new password using the emailed token',
    },
  },
  async (ctx) => {
    await authService.resetPassword(ctx.body.token, ctx.body.password, ctx.client);
    return ctx.json({ message: 'Password updated. Please sign in again.' });
  },
);
