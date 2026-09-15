import { route } from '@/server/http/route';
import { authService } from '@/server/auth/service';

/** R02.2 — resend option. */
export const POST = route(
  {
    allowUnverified: true,
    rateLimit: { name: 'resend-verification', limit: 3, windowSeconds: 3600, by: 'user' },
    openapi: {
      method: 'post',
      path: '/auth/resend-verification',
      tag: 'Auth',
      summary: 'Resend the verification email',
    },
  },
  async (ctx) => {
    await authService.resendVerification(ctx.user!);
    return ctx.json({ message: 'Verification email sent.' });
  },
);
