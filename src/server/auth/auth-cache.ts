import 'server-only';
import { prisma } from '@/server/db/prisma';
import { getJson, redis, setJson } from '@/server/redis/redis';
import type { UserRole, UserStatus } from '@/shared/enums';

/** The minimum the guard needs on every request; cached 60s, invalidated on change. */
export interface UserAuthSnapshot {
  id: string;
  role: UserRole;
  status: UserStatus;
  emailVerified: boolean;
  suspendedUntil: string | null;
  deleted: boolean;
}

const SNAPSHOT_TTL = 60;
const snapshotKey = (userId: string) => `auth:user:${userId}`;
const revokedKey = (sessionId: string) => `auth:revoked:${sessionId}`;
const touchKey = (sessionId: string) => `auth:touch:${sessionId}`;

/**
 * Redis-backed auth state so the API stays stateless (R17.1) yet revocation is immediate:
 *  • a revoked session's still-valid JWT is rejected on the very next request (R02.6, R02.11);
 *  • a per-user snapshot avoids a DB round-trip per request for role/status checks.
 */
export const authCache = {
  async getSnapshot(userId: string): Promise<UserAuthSnapshot | null> {
    const cached = await getJson<UserAuthSnapshot>(snapshotKey(userId));
    if (cached) return cached;
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        role: true,
        status: true,
        emailVerifiedAt: true,
        suspendedUntil: true,
        deletedAt: true,
      },
    });
    if (!user) return null;
    const snapshot: UserAuthSnapshot = {
      id: user.id,
      role: user.role,
      status: user.status,
      emailVerified: user.emailVerifiedAt !== null,
      suspendedUntil: user.suspendedUntil?.toISOString() ?? null,
      deleted: user.deletedAt !== null,
    };
    await setJson(snapshotKey(userId), snapshot, SNAPSHOT_TTL);
    return snapshot;
  },

  /** Call after any change to role / status / email verification. */
  async invalidateUser(userId: string): Promise<void> {
    await redis.del(snapshotKey(userId));
  },

  async markSessionsRevoked(sessionIds: string[], ttlSeconds: number): Promise<void> {
    if (sessionIds.length === 0) return;
    const pipeline = redis.pipeline();
    for (const id of sessionIds) pipeline.set(revokedKey(id), '1', 'EX', ttlSeconds);
    await pipeline.exec();
  },

  async isSessionRevoked(sessionId: string): Promise<boolean> {
    return (await redis.exists(revokedKey(sessionId))) === 1;
  },

  /** True at most once per minute per session — throttles `lastActiveAt` writes. */
  async shouldTouchSession(sessionId: string): Promise<boolean> {
    return (await redis.set(touchKey(sessionId), '1', 'EX', 60, 'NX')) === 'OK';
  },
};
