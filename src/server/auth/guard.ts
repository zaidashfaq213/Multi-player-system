import 'server-only';
import type { NextRequest } from 'next/server';
import { prisma } from '@/server/db/prisma';
import { ApiError, ErrorCode } from '@/server/http/errors';
import type { AuthenticatedUser } from '@/server/http/context';
import { ACCESS_COOKIE_NAME } from '@/shared/constants';
import { UserStatus } from '@/shared/enums';
import { authCache } from './auth-cache';
import { verifyAccessToken } from './tokens';

/**
 * Resolves the caller from a Bearer header (mobile / API clients) or the httpOnly access
 * cookie (web). Rejects revoked sessions, banned/suspended accounts, and deleted users.
 */
export async function authenticateRequest(
  req: NextRequest,
  required: boolean,
): Promise<AuthenticatedUser | null> {
  const token = extractToken(req);
  if (!token) {
    if (required) throw ApiError.unauthorized(ErrorCode.AUTH_REQUIRED, 'Authentication required.');
    return null;
  }
  try {
    return await authenticateToken(token);
  } catch (err) {
    if (required) throw err;
    return null;
  }
}

export async function authenticateToken(token: string): Promise<AuthenticatedUser> {
  const payload = await verifyAccessToken(token);

  if (await authCache.isSessionRevoked(payload.sid)) {
    throw ApiError.unauthorized(
      ErrorCode.AUTH_SESSION_REVOKED,
      'This session has been signed out.',
    );
  }

  const snapshot = await authCache.getSnapshot(payload.sub);
  if (!snapshot || snapshot.deleted) {
    throw ApiError.unauthorized(ErrorCode.AUTH_TOKEN_INVALID, 'Account no longer exists.');
  }
  if (snapshot.status === UserStatus.BANNED) {
    throw ApiError.forbidden(ErrorCode.AUTH_ACCOUNT_BANNED, 'This account has been banned.');
  }
  if (snapshot.status === UserStatus.SUSPENDED) {
    const until = snapshot.suspendedUntil ? new Date(snapshot.suspendedUntil) : null;
    if (!until || until > new Date()) {
      throw ApiError.forbidden(
        ErrorCode.AUTH_ACCOUNT_SUSPENDED,
        until
          ? `This account is suspended until ${until.toISOString()}.`
          : 'This account is suspended.',
      );
    }
  }

  if (await authCache.shouldTouchSession(payload.sid)) {
    // Best effort — never block a request on this write.
    void prisma.session
      .updateMany({
        where: { id: payload.sid, revokedAt: null },
        data: { lastActiveAt: new Date() },
      })
      .catch(() => undefined);
  }

  return {
    id: snapshot.id,
    sessionId: payload.sid,
    role: snapshot.role,
    status: snapshot.status,
    emailVerified: snapshot.emailVerified,
  };
}

function extractToken(req: NextRequest): string | null {
  const header = req.headers.get('authorization');
  if (header) {
    const [scheme, value] = header.split(' ');
    if (scheme?.toLowerCase() === 'bearer' && value) return value.trim();
  }
  return req.cookies.get(ACCESS_COOKIE_NAME)?.value ?? null;
}
