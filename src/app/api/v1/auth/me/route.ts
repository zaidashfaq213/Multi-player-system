import { route } from '@/server/http/route';
import { authService } from '@/server/auth/service';

export const GET = route(
  {
    allowUnverified: true,
    openapi: { method: 'get', path: '/auth/me', tag: 'Auth', summary: 'Current user profile' },
  },
  async (ctx) => ctx.json({ user: await authService.me(ctx.user!) }),
);
