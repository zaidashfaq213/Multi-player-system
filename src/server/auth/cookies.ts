import 'server-only';
import type { NextResponse } from 'next/server';
import { env } from '@/server/config/env';
import { ACCESS_COOKIE_NAME, REFRESH_COOKIE_NAME } from '@/shared/constants';

/**
 * Web clients keep both tokens in httpOnly cookies (R02.3): the browser never sees them, so
 * XSS cannot exfiltrate a session. Mobile clients receive tokens in the JSON body instead.
 */
const base = {
  httpOnly: true,
  sameSite: 'lax' as const,
  secure: env.COOKIE_SECURE,
  domain: env.COOKIE_DOMAIN,
  path: '/',
};

export function setAuthCookies(
  res: NextResponse,
  accessToken: string,
  refreshToken: string,
  refreshExpiresAt: Date,
): void {
  res.cookies.set(ACCESS_COOKIE_NAME, accessToken, { ...base, maxAge: env.JWT_ACCESS_TTL_SECONDS });
  res.cookies.set(REFRESH_COOKIE_NAME, refreshToken, { ...base, expires: refreshExpiresAt });
}

export function clearAuthCookies(res: NextResponse): void {
  res.cookies.set(ACCESS_COOKIE_NAME, '', { ...base, maxAge: 0 });
  res.cookies.set(REFRESH_COOKIE_NAME, '', { ...base, maxAge: 0 });
}
