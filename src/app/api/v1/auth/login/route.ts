import { route } from '@/server/http/route';
import { authService } from '@/server/auth/service';
import { respondWithAuth } from '@/server/auth/respond';
import { loginSchema } from '@/shared/validation';

/** R02.3 — lockout logic lives in authService.login (5 failures / 15 min per IP → 30 min). */
export const POST = route(
  {
    auth: 'public',
    body: loginSchema,
    rateLimit: { name: 'login', limit: 30, windowSeconds: 900 },
    openapi: {
      method: 'post',
      path: '/auth/login',
      tag: 'Auth',
      summary: 'Sign in with email and password',
    },
  },
  async (ctx) => respondWithAuth(ctx, await authService.login(ctx.body, ctx.client)),
);
