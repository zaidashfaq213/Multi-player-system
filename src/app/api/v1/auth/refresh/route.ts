import { route } from '@/server/http/route';
import { ApiError, ErrorCode } from '@/server/http/errors';
import { authService } from '@/server/auth/service';
import { respondWithAuth } from '@/server/auth/respond';
import { clearAuthCookies } from '@/server/auth/cookies';
import { toErrorResponse } from '@/server/http/route';
import { refreshSchema } from '@/shared/validation';
import { REFRESH_COOKIE_NAME } from '@/shared/constants';

/** R02.5 — rotates the refresh token; reuse of a consumed token revokes every session. */
export const POST = route(
  {
    auth: 'public',
    body: refreshSchema,
    rateLimit: { name: 'refresh', limit: 60, windowSeconds: 900 },
    openapi: {
      method: 'post',
      path: '/auth/refresh',
      tag: 'Auth',
      summary: 'Rotate the refresh token and mint a new access token',
    },
  },
  async (ctx) => {
    const presented = ctx.body.refreshToken ?? ctx.req.cookies.get(REFRESH_COOKIE_NAME)?.value;
    if (!presented)
      throw ApiError.unauthorized(ErrorCode.AUTH_TOKEN_INVALID, 'No refresh token provided.');
    try {
      return respondWithAuth(ctx, await authService.refresh(presented, ctx.client));
    } catch (err) {
      // A dead refresh token must also clear the browser's cookies so the client stops retrying.
      const res = toErrorResponse(err, ctx.req, ctx.requestId);
      if (ctx.client.clientType === 'web') clearAuthCookies(res);
      return res;
    }
  },
);
