import 'server-only';
import { NextResponse } from 'next/server';
import type { RouteContext } from '@/server/http/route';
import { setAuthCookies } from './cookies';
import { toAuthResponse, type IssuedAuth } from './service';

/**
 * Web clients: tokens go into httpOnly cookies (never exposed to JS). Mobile clients
 * (X-Client-Type: mobile): access + refresh tokens are returned in the JSON body and stored
 * in the device keychain (R14.3).
 */
export function respondWithAuth(
  ctx: Pick<RouteContext<unknown, unknown, unknown>, 'client'>,
  issued: IssuedAuth,
  status = 200,
  extra: Record<string, unknown> = {},
): NextResponse {
  const body = { ...toAuthResponse(issued), ...extra };
  if (ctx.client.clientType === 'mobile') {
    return NextResponse.json(
      {
        ...body,
        refreshToken: issued.refreshToken,
        refreshExpiresAt: issued.refreshExpiresAt.toISOString(),
      },
      { status },
    );
  }
  const res = NextResponse.json(body, { status });
  setAuthCookies(res, issued.accessToken, issued.refreshToken, issued.refreshExpiresAt);
  return res;
}
