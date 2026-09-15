import { route } from '@/server/http/route';
import { authService } from '@/server/auth/service';
import { respondWithAuth } from '@/server/auth/respond';
import { registerSchema } from '@/shared/validation';
import { AUTH_RATE_LIMITS } from '@/shared/constants';

/** R02.1 / R02.2 / R02.10 */
export const POST = route(
  {
    auth: 'public',
    body: registerSchema,
    rateLimit: {
      name: 'register',
      limit: AUTH_RATE_LIMITS.registrationMaxPerHourPerIp,
      windowSeconds: 3600,
    },
    openapi: {
      method: 'post',
      path: '/auth/register',
      tag: 'Auth',
      summary: 'Create an account',
      description:
        'Creates the account and wallet, starts a session and sends a verification email. The account is restricted until the email is verified.',
    },
  },
  async (ctx) => {
    const { issued, response } = await authService.register(ctx.body, ctx.client);
    return respondWithAuth(ctx, issued, 201, {
      verificationEmailSent: response.verificationEmailSent,
    });
  },
);
