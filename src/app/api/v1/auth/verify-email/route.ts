import { route } from '@/server/http/route';
import { authService } from '@/server/auth/service';
import { verifyEmailSchema } from '@/shared/validation';

/** R02.2 */
export const POST = route(
  {
    auth: 'public',
    body: verifyEmailSchema,
    rateLimit: { name: 'verify-email', limit: 20, windowSeconds: 3600 },
    openapi: {
      method: 'post',
      path: '/auth/verify-email',
      tag: 'Auth',
      summary: 'Verify an email address with the emailed token',
    },
  },
  async (ctx) => ctx.json({ user: await authService.verifyEmail(ctx.body.token, ctx.client) }),
);
