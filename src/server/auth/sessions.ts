import 'server-only';
import { prisma, type Prisma } from '@/server/db/prisma';
import { env } from '@/server/config/env';
import { ApiError, ErrorCode } from '@/server/http/errors';
import type { ClientMeta } from '@/server/http/context';
import { audit } from '@/server/audit/audit';
import { AuditActorType, type SessionInfo } from '@/shared';
import { authCache } from './auth-cache';
import { generateOpaqueToken, sha256 } from './crypto';
import { parseDevice } from './device';

export interface IssuedRefresh {
  sessionId: string;
  refreshToken: string;
  refreshExpiresAt: Date;
}

const addSeconds = (d: Date, s: number) => new Date(d.getTime() + s * 1000);

/**
 * Device sessions and opaque refresh tokens (R02.3, R02.5, R02.6, R02.11).
 *
 * Rotation: every refresh consumes the presented token (usedAt) and issues a successor in the
 * same session. Reuse detection: a consumed token presented again means it was stolen and
 * replayed — all of the user's sessions are revoked and the event is audited.
 */
export const sessions = {
  async create(
    userId: string,
    client: ClientMeta,
    tx?: Prisma.TransactionClient,
  ): Promise<IssuedRefresh> {
    const db = tx ?? prisma;
    const now = new Date();
    const device = parseDevice(client.userAgent);
    const refreshToken = generateOpaqueToken();
    const refreshExpiresAt = addSeconds(now, env.REFRESH_TOKEN_TTL_SECONDS);

    const session = await db.session.create({
      data: {
        userId,
        userAgent: client.userAgent?.slice(0, 512) ?? null,
        deviceType: device.type,
        deviceLabel: device.label,
        ipAddress: client.ip,
        location: client.location,
        expiresAt: refreshExpiresAt,
        lastActiveAt: now,
        refreshTokens: { create: { tokenHash: sha256(refreshToken), expiresAt: refreshExpiresAt } },
      },
      select: { id: true },
    });
    return { sessionId: session.id, refreshToken, refreshExpiresAt };
  },

  /**
   * Validates + rotates a refresh token. Returns the session/user so the caller can mint a
   * new access token. Throws 401 on any failure; reuse triggers global revocation.
   */
  async rotate(presented: string, client: ClientMeta): Promise<IssuedRefresh & { userId: string }> {
    const token = await prisma.refreshToken.findUnique({
      where: { tokenHash: sha256(presented) },
      include: {
        session: { select: { id: true, userId: true, revokedAt: true, expiresAt: true } },
      },
    });
    if (!token)
      throw ApiError.unauthorized(ErrorCode.AUTH_TOKEN_INVALID, 'Refresh token is invalid.');

    const { session } = token;
    if (token.usedAt) {
      // R02.5 — replay of a consumed token: compromise assumed.
      await sessions.revokeAllForUser(session.userId, 'refresh_token_reuse');
      audit.log({
        actorType: AuditActorType.SYSTEM,
        actorUserId: session.userId,
        action: 'auth.refresh.reuse_detected',
        targetType: 'session',
        targetId: session.id,
        client,
      });
      throw ApiError.unauthorized(
        ErrorCode.AUTH_REFRESH_REUSE_DETECTED,
        'Session compromised. Please sign in again.',
      );
    }
    const now = new Date();
    if (session.revokedAt || session.expiresAt < now || token.expiresAt < now) {
      throw ApiError.unauthorized(
        ErrorCode.AUTH_SESSION_REVOKED,
        'Session has expired. Please sign in again.',
      );
    }

    const next = generateOpaqueToken();
    const nextExpiresAt = addSeconds(now, env.REFRESH_TOKEN_TTL_SECONDS);

    await prisma.$transaction(async (tx) => {
      const created = await tx.refreshToken.create({
        data: { sessionId: session.id, tokenHash: sha256(next), expiresAt: nextExpiresAt },
        select: { id: true },
      });
      // Conditional update: if two concurrent refreshes race, only the first consumes the token.
      const consumed = await tx.refreshToken.updateMany({
        where: { id: token.id, usedAt: null },
        data: { usedAt: now, replacedById: created.id },
      });
      if (consumed.count !== 1)
        throw ApiError.unauthorized(ErrorCode.AUTH_TOKEN_INVALID, 'Refresh token is invalid.');
      await tx.session.update({
        where: { id: session.id },
        data: { expiresAt: nextExpiresAt, lastActiveAt: now, ipAddress: client.ip ?? undefined },
      });
    });

    return {
      sessionId: session.id,
      userId: session.userId,
      refreshToken: next,
      refreshExpiresAt: nextExpiresAt,
    };
  },

  async revoke(sessionId: string, userId: string, reason: string): Promise<void> {
    const result = await prisma.session.updateMany({
      where: { id: sessionId, userId, revokedAt: null },
      data: { revokedAt: new Date(), revokedReason: reason },
    });
    if (result.count === 0)
      throw ApiError.notFound(ErrorCode.SESSION_NOT_FOUND, 'Session not found.');
    await authCache.markSessionsRevoked([sessionId], env.JWT_ACCESS_TTL_SECONDS);
  },

  /** R02.6 "logout all", R02.4 (password change), R02.11 (admin revoke), reuse detection. */
  async revokeAllForUser(
    userId: string,
    reason: string,
    exceptSessionId?: string,
  ): Promise<number> {
    const where: Prisma.SessionWhereInput = {
      userId,
      revokedAt: null,
      ...(exceptSessionId ? { id: { not: exceptSessionId } } : {}),
    };
    const rows = await prisma.session.findMany({ where, select: { id: true } });
    if (rows.length === 0) return 0;
    await prisma.session.updateMany({
      where,
      data: { revokedAt: new Date(), revokedReason: reason },
    });
    await authCache.markSessionsRevoked(
      rows.map((s) => s.id),
      env.JWT_ACCESS_TTL_SECONDS,
    );
    return rows.length;
  },

  async listForUser(userId: string, currentSessionId: string | null): Promise<SessionInfo[]> {
    const rows = await prisma.session.findMany({
      where: { userId, revokedAt: null, expiresAt: { gt: new Date() } },
      orderBy: { lastActiveAt: 'desc' },
    });
    return rows.map((s) => ({
      id: s.id,
      deviceType: s.deviceType,
      deviceLabel: s.deviceLabel ?? 'Unknown device',
      ipAddress: s.ipAddress,
      location: s.location,
      createdAt: s.createdAt.toISOString(),
      lastActiveAt: s.lastActiveAt.toISOString(),
      current: s.id === currentSessionId,
    }));
  },
};
