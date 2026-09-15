import 'server-only';
import { jwtVerify, SignJWT, errors as joseErrors } from 'jose';
import { env } from '@/server/config/env';
import type { UserRole } from '@/shared/enums';
import { ApiError, ErrorCode } from '@/server/http/errors';

export interface AccessTokenPayload {
  /** user id */
  sub: string;
  /** session id */
  sid: string;
  role: UserRole;
}

const ISSUER = 'club-league';
const AUDIENCE = 'club-league-api';
const secret = new TextEncoder().encode(env.JWT_ACCESS_SECRET);

/** R02.3 — 15-minute HS256 access tokens. Refresh tokens are opaque (see sessions.ts). */
export function signAccessToken(payload: AccessTokenPayload): Promise<string> {
  return new SignJWT({ sid: payload.sid, role: payload.role })
    .setProtectedHeader({ alg: 'HS256', typ: 'JWT' })
    .setSubject(payload.sub)
    .setIssuer(ISSUER)
    .setAudience(AUDIENCE)
    .setIssuedAt()
    .setExpirationTime(`${env.JWT_ACCESS_TTL_SECONDS}s`)
    .sign(secret);
}

export async function verifyAccessToken(
  token: string,
): Promise<AccessTokenPayload & { exp: number }> {
  try {
    const { payload } = await jwtVerify(token, secret, {
      issuer: ISSUER,
      audience: AUDIENCE,
      algorithms: ['HS256'],
    });
    if (
      typeof payload.sub !== 'string' ||
      typeof payload.sid !== 'string' ||
      typeof payload.role !== 'string'
    ) {
      throw ApiError.unauthorized(ErrorCode.AUTH_TOKEN_INVALID, 'Access token is malformed.');
    }
    return {
      sub: payload.sub,
      sid: payload.sid,
      role: payload.role as UserRole,
      exp: payload.exp ?? 0,
    };
  } catch (err) {
    if (err instanceof ApiError) throw err;
    if (err instanceof joseErrors.JWTExpired) {
      throw ApiError.unauthorized(ErrorCode.AUTH_TOKEN_EXPIRED, 'Access token has expired.');
    }
    throw ApiError.unauthorized(ErrorCode.AUTH_TOKEN_INVALID, 'Access token is invalid.');
  }
}
