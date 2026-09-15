import { route } from '@/server/http/route';
import { authService } from '@/server/auth/service';
import { forgotPasswordSchema } from '@/shared/validation';

/** R02.4 — always 200 so addresses cannot be enumerated; per-email limit enforced in the service. */
export const POST = route(
  {
    auth: 'public',
    body: forgotPasswordSchema,
    rateLimit: { name: 'forgot-password', limit: 10, windowSeconds: 3600 },
    openapi: {
      method: 'post',
      path: '/auth/forgot-password',
      tag: 'Auth',
      summary: 'Request a password reset link',
    },
  },
  async (ctx) => {
    await authService.forgotPassword(ctx.body.email, ctx.client);
    return ctx.json({
      message: 'If an account exists for that email, a reset link has been sent.',
    });
  },
);
