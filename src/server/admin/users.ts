import 'server-only';
import { prisma, type Prisma } from '@/server/db/prisma';
import { audit } from '@/server/audit/audit';
import { authCache } from '@/server/auth/auth-cache';
import { sessions } from '@/server/auth/sessions';
import { ApiError, ErrorCode } from '@/server/http/errors';
import type { AuthenticatedUser, ClientMeta } from '@/server/http/context';
import { profileSelect, toUserProfile } from '@/server/users/profile';
import { AuditActorType, UserRole, UserStatus } from '@/shared/enums';
import type { PaginatedResponse, SessionInfo, UserProfile } from '@/shared/api';
import type { AdminUserListInput } from '@/shared/validation';

/**
 * Platform Admin user controls delivered in M1: list/search (R13.1 subset), detail, role
 * assignment (R02.9 / R13.4), session revocation (R02.11), suspend / ban / restore and
 * manual email verification (R13.3). Every action is audited with a mandatory reason.
 */
export const adminUsers = {
  async list(input: AdminUserListInput): Promise<PaginatedResponse<UserProfile>> {
    const where: Prisma.UserWhereInput = {
      deletedAt: null,
      ...(input.role ? { role: input.role } : {}),
      ...(input.status ? { status: input.status } : {}),
      ...(input.q
        ? {
            OR: [
              { username: { contains: input.q, mode: 'insensitive' } },
              { email: { contains: input.q, mode: 'insensitive' } },
              { displayName: { contains: input.q, mode: 'insensitive' } },
            ],
          }
        : {}),
    };
    const [rows, total] = await Promise.all([
      prisma.user.findMany({
        where,
        select: profileSelect,
        orderBy: { createdAt: 'desc' },
        skip: (input.page - 1) * input.limit,
        take: input.limit,
      }),
      prisma.user.count({ where }),
    ]);
    const items = await Promise.all(rows.map((r) => toUserProfile(r, true)));
    return { items, total, page: input.page, limit: input.limit };
  },

  async get(userId: string): Promise<{ user: UserProfile; sessions: SessionInfo[] }> {
    const row = await prisma.user.findFirst({
      where: { id: userId, deletedAt: null },
      select: profileSelect,
    });
    if (!row) throw ApiError.notFound(ErrorCode.USER_NOT_FOUND, 'User not found.');
    const [user, sessionList] = await Promise.all([
      toUserProfile(row, true),
      sessions.listForUser(userId, null),
    ]);
    return { user, sessions: sessionList };
  },

  /** R13.4 — platform_admin can never be granted here (DB-only by design). */
  async setRole(
    actor: AuthenticatedUser,
    userId: string,
    role: 'player' | 'club_admin',
    reason: string,
    client: ClientMeta,
  ): Promise<UserProfile> {
    const target = await prisma.user.findFirst({
      where: { id: userId, deletedAt: null },
      select: { role: true },
    });
    if (!target) throw ApiError.notFound(ErrorCode.USER_NOT_FOUND, 'User not found.');
    if (target.role === UserRole.PLATFORM_ADMIN) {
      throw ApiError.forbidden(
        ErrorCode.AUTH_FORBIDDEN_ROLE,
        'Platform Admin roles cannot be changed from the API.',
      );
    }
    await prisma.$transaction(async (tx) => {
      await tx.user.update({ where: { id: userId }, data: { role } });
      await audit.record(
        {
          actorType: AuditActorType.ADMIN,
          actorUserId: actor.id,
          action: 'admin.user.role.change',
          targetType: 'user',
          targetId: userId,
          before: { role: target.role },
          after: { role },
          reason,
          client,
        },
        tx,
      );
    });
    await authCache.invalidateUser(userId);
    return (await adminUsers.get(userId)).user;
  },

  /** R02.11 — admin can revoke all sessions for any user. */
  async revokeAllSessions(
    actor: AuthenticatedUser,
    userId: string,
    reason: string,
    client: ClientMeta,
  ): Promise<number> {
    await assertExists(userId);
    const count = await sessions.revokeAllForUser(userId, `admin:${reason}`);
    await audit.record({
      actorType: AuditActorType.ADMIN,
      actorUserId: actor.id,
      action: 'admin.user.sessions.revoke_all',
      targetType: 'user',
      targetId: userId,
      after: { revoked: count },
      reason,
      client,
    });
    return count;
  },

  async suspend(
    actor: AuthenticatedUser,
    userId: string,
    reason: string,
    until: Date | undefined,
    client: ClientMeta,
  ): Promise<UserProfile> {
    return setStatus(actor, userId, UserStatus.SUSPENDED, reason, client, until ?? null);
  },

  async ban(
    actor: AuthenticatedUser,
    userId: string,
    reason: string,
    client: ClientMeta,
  ): Promise<UserProfile> {
    return setStatus(actor, userId, UserStatus.BANNED, reason, client, null);
  },

  async restore(
    actor: AuthenticatedUser,
    userId: string,
    reason: string,
    client: ClientMeta,
  ): Promise<UserProfile> {
    return setStatus(actor, userId, UserStatus.ACTIVE, reason, client, null);
  },

  /** R13.3 — manual email verification. */
  async verifyEmail(
    actor: AuthenticatedUser,
    userId: string,
    reason: string,
    client: ClientMeta,
  ): Promise<UserProfile> {
    const target = await assertExists(userId);
    if (!target.emailVerifiedAt) {
      await prisma.$transaction(async (tx) => {
        await tx.user.update({ where: { id: userId }, data: { emailVerifiedAt: new Date() } });
        await tx.emailVerificationToken.deleteMany({ where: { userId } });
        await audit.record(
          {
            actorType: AuditActorType.ADMIN,
            actorUserId: actor.id,
            action: 'admin.user.email.verify',
            targetType: 'user',
            targetId: userId,
            reason,
            client,
          },
          tx,
        );
      });
      await authCache.invalidateUser(userId);
    }
    return (await adminUsers.get(userId)).user;
  },
};

async function assertExists(userId: string) {
  const target = await prisma.user.findFirst({
    where: { id: userId, deletedAt: null },
    select: { id: true, role: true, status: true, emailVerifiedAt: true, suspendedUntil: true },
  });
  if (!target) throw ApiError.notFound(ErrorCode.USER_NOT_FOUND, 'User not found.');
  return target;
}

async function setStatus(
  actor: AuthenticatedUser,
  userId: string,
  status: UserStatus,
  reason: string,
  client: ClientMeta,
  until: Date | null,
): Promise<UserProfile> {
  const target = await assertExists(userId);
  if (target.role === UserRole.PLATFORM_ADMIN) {
    throw ApiError.forbidden(
      ErrorCode.AUTH_FORBIDDEN_ROLE,
      'Platform Admin accounts cannot be actioned from the API.',
    );
  }
  if (userId === actor.id)
    throw ApiError.forbidden(ErrorCode.AUTH_FORBIDDEN_ROLE, 'You cannot action your own account.');

  await prisma.$transaction(async (tx) => {
    await tx.user.update({
      where: { id: userId },
      data: {
        status,
        statusReason: status === UserStatus.ACTIVE ? null : reason,
        suspendedUntil: status === UserStatus.SUSPENDED ? until : null,
      },
    });
    await audit.record(
      {
        actorType: AuditActorType.ADMIN,
        actorUserId: actor.id,
        action: `admin.user.${status === UserStatus.ACTIVE ? 'restore' : status === UserStatus.SUSPENDED ? 'suspend' : 'ban'}`,
        targetType: 'user',
        targetId: userId,
        before: {
          status: target.status,
          suspendedUntil: target.suspendedUntil?.toISOString() ?? null,
        },
        after: { status, suspendedUntil: until?.toISOString() ?? null },
        reason,
        client,
      },
      tx,
    );
  });
  await authCache.invalidateUser(userId);
  if (status !== UserStatus.ACTIVE) await sessions.revokeAllForUser(userId, `admin:${status}`);
  return (await adminUsers.get(userId)).user;
}
