import { NextResponse } from 'next/server';
import { route } from '@/server/http/route';
import { authService } from '@/server/auth/service';
import { clearAuthCookies } from '@/server/auth/cookies';

/** R02.6 — "Logout all devices". */
export const POST = route(
  {
    allowUnverified: true,
    openapi: {
      method: 'post',
      path: '/auth/logout-all',
      tag: 'Auth',
      summary: 'Sign out of every device',
    },
  },
  async (ctx) => {
    const revoked = await authService.logoutAll(ctx.user!, ctx.client);
    const res = NextResponse.json({ message: 'Signed out everywhere.', revoked });
    clearAuthCookies(res);
    return res;
  },
);
