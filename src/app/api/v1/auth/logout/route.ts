import { NextResponse } from 'next/server';
import { route } from '@/server/http/route';
import { authService } from '@/server/auth/service';
import { clearAuthCookies } from '@/server/auth/cookies';

/** R02.6 — revokes the current session. Idempotent: an expired token still clears cookies. */
export const POST = route(
  {
    auth: 'optional',
    allowUnverified: true,
    openapi: {
      method: 'post',
      path: '/auth/logout',
      tag: 'Auth',
      summary: 'Sign out of this device',
    },
  },
  async (ctx) => {
    if (ctx.user) await authService.logout(ctx.user, ctx.client);
    const res = NextResponse.json({ message: 'Signed out.' });
    clearAuthCookies(res);
    return res;
  },
);
