import 'server-only';
import { prisma } from '@/server/db/prisma';
import { env } from '@/server/config/env';
import { redis } from '@/server/redis/redis';
import { ApiError, ErrorCode } from '@/server/http/errors';
import type { AuthenticatedUser, ClientMeta } from '@/server/http/context';
import { audit } from '@/server/audit/audit';
import { sendEmail } from '@/server/mail/mailer';
import { mailTemplates } from '@/server/mail/templates';
import { getProfileById, profileSelect, toUserProfile } from '@/server/users/profile';
import {
  AUTH_RATE_LIMITS,
  DEFAULT_CURRENCY,
  EMAIL_VERIFICATION_TTL_SECONDS,
  PASSWORD_RESET_TTL_SECONDS,
} from '@/shared/constants';
import { AuditActorType, LedgerAccountType, UserStatus } from '@/shared/enums';
import type { AuthResponse, RegisterResponse, UserProfile } from '@/shared/api';
import type { ChangePasswordInput, LoginInput, RegisterInput } from '@/shared/validation';
import { authCache } from './auth-cache';
import { generateOpaqueToken, sha256 } from './crypto';
import { burnPasswordCheck, hashPassword, verifyPassword } from './password';
import { sessions, type IssuedRefresh } from './sessions';
import { signAccessToken } from './tokens';

export interface IssuedAuth extends IssuedRefresh {
  accessToken: string;
  expiresIn: number;
  user: UserProfile;
}

const addSeconds = (d: Date, s: number) => new Date(d.getTime() + s * 1000);
const loginFailKey = (ip: string) => `auth:login:fail:${ip}`;
const loginLockKey = (ip: string) => `auth:login:lock:${ip}`;
const resetCountKey = (email: string) => `auth:reset:${email.toLowerCase()}`;

/** Mints an access token for an existing session and returns the full auth payload. */
async function issue(userId: string, refresh: IssuedRefresh): Promise<IssuedAuth> {
  const user = await getProfileById(userId, true);
  const accessToken = await signAccessToken({
    sub: userId,
    sid: refresh.sessionId,
    role: user.role,
  });
  return { ...refresh, accessToken, expiresIn: env.JWT_ACCESS_TTL_SECONDS, user };
}

export function toAuthResponse(issued: IssuedAuth): AuthResponse {
  return {
    accessToken: issued.accessToken,
    expiresIn: issued.expiresIn,
    tokenType: 'Bearer',
    user: issued.user,
  };
}

export const authService = {
  /**
   * R02.1 — create the account, its wallet and ledger account atomically, start a session
   * (restricted until verified — R02.2) and dispatch the verification email.
   */
  async register(
    input: RegisterInput,
    client: ClientMeta,
  ): Promise<{ issued: IssuedAuth; response: RegisterResponse }> {
    const [emailTaken, usernameTaken] = await Promise.all([
      prisma.user.findUnique({ where: { email: input.email }, select: { id: true } }),
      prisma.user.findUnique({ where: { username: input.username }, select: { id: true } }),
    ]);
    if (emailTaken)
      throw ApiError.conflict(
        ErrorCode.USER_EMAIL_TAKEN,
        'An account with this email already exists.',
      );
    if (usernameTaken)
      throw ApiError.conflict(ErrorCode.USER_USERNAME_TAKEN, 'This username is already taken.');

    const passwordHash = await hashPassword(input.password);
    const verificationToken = generateOpaqueToken();

    const { userId, refresh } = await prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          email: input.email,
          username: input.username,
          displayName: input.displayName ?? input.username,
          passwordHash,
          dateOfBirth: new Date(`${input.dateOfBirth}T00:00:00Z`),
          wallet: { create: { currency: DEFAULT_CURRENCY } },
        },
        select: { id: true },
      });
      // R09.1 — every player gets a double-entry wallet account from day one.
      await tx.ledgerAccount.create({
        data: {
          code: `user:${user.id}:${DEFAULT_CURRENCY}`,
          type: LedgerAccountType.USER_WALLET,
          currency: DEFAULT_CURRENCY,
          userId: user.id,
        },
      });
      await tx.emailVerificationToken.create({
        data: {
          userId: user.id,
          tokenHash: sha256(verificationToken),
          expiresAt: addSeconds(new Date(), EMAIL_VERIFICATION_TTL_SECONDS),
        },
      });
      const refresh = await sessions.create(user.id, client, tx);
      await audit.record(
        {
          actorType: AuditActorType.USER,
          actorUserId: user.id,
          action: 'auth.register',
          targetType: 'user',
          targetId: user.id,
          client,
        },
        tx,
      );
      return { userId: user.id, refresh };
    });

    const issued = await issue(userId, refresh);
    sendEmail(
      issued.user.email!,
      mailTemplates.verifyEmail({
        displayName: issued.user.displayName,
        link: `${env.APP_PUBLIC_URL}/verify-email?token=${verificationToken}`,
        hours: EMAIL_VERIFICATION_TTL_SECONDS / 3600,
      }),
    );
    return { issued, response: { user: issued.user, verificationEmailSent: true } };
  },

  /** R02.2 */
  async verifyEmail(token: string, client: ClientMeta): Promise<UserProfile> {
    const row = await prisma.emailVerificationToken.findUnique({
      where: { tokenHash: sha256(token) },
      include: {
        user: { select: { id: true, emailVerifiedAt: true, displayName: true, email: true } },
      },
    });
    if (!row || row.usedAt || row.expiresAt < new Date()) {
      throw ApiError.badRequest(
        ErrorCode.AUTH_TOKEN_INVALID,
        'This verification link is invalid or has expired.',
      );
    }
    if (row.user.emailVerifiedAt) {
      throw ApiError.conflict(
        ErrorCode.AUTH_EMAIL_ALREADY_VERIFIED,
        'This email address is already verified.',
      );
    }
    await prisma.$transaction([
      prisma.emailVerificationToken.update({ where: { id: row.id }, data: { usedAt: new Date() } }),
      prisma.user.update({ where: { id: row.userId }, data: { emailVerifiedAt: new Date() } }),
      prisma.emailVerificationToken.deleteMany({ where: { userId: row.userId, usedAt: null } }),
    ]);
    await authCache.invalidateUser(row.userId);
    audit.log({
      actorType: AuditActorType.USER,
      actorUserId: row.userId,
      action: 'auth.email.verified',
      targetType: 'user',
      targetId: row.userId,
      client,
    });
    sendEmail(
      row.user.email,
      mailTemplates.welcomeVerified({
        displayName: row.user.displayName,
        link: `${env.APP_PUBLIC_URL}/dashboard`,
      }),
    );
    return getProfileById(row.userId, true);
  },

  async resendVerification(user: AuthenticatedUser): Promise<void> {
    const row = await prisma.user.findUnique({
      where: { id: user.id },
      select: { email: true, displayName: true, emailVerifiedAt: true },
    });
    if (!row) throw ApiError.notFound(ErrorCode.USER_NOT_FOUND, 'User not found.');
    if (row.emailVerifiedAt)
      throw ApiError.conflict(
        ErrorCode.AUTH_EMAIL_ALREADY_VERIFIED,
        'This email address is already verified.',
      );
    const token = generateOpaqueToken();
    await prisma.$transaction([
      prisma.emailVerificationToken.deleteMany({ where: { userId: user.id, usedAt: null } }),
      prisma.emailVerificationToken.create({
        data: {
          userId: user.id,
          tokenHash: sha256(token),
          expiresAt: addSeconds(new Date(), EMAIL_VERIFICATION_TTL_SECONDS),
        },
      }),
    ]);
    sendEmail(
      row.email,
      mailTemplates.verifyEmail({
        displayName: row.displayName,
        link: `${env.APP_PUBLIC_URL}/verify-email?token=${token}`,
        hours: EMAIL_VERIFICATION_TTL_SECONDS / 3600,
      }),
    );
  },

  /**
   * R02.3 + R02.10 — generic error on failure, 5 failures / 15 min per IP → 30 min lockout.
   * Timing is equalised so a missing account is indistinguishable from a wrong password.
   */
  async login(input: LoginInput, client: ClientMeta): Promise<IssuedAuth> {
    const ip = client.ip ?? 'unknown';
    const lockTtl = env.RATE_LIMIT_DISABLED ? 0 : await redis.ttl(loginLockKey(ip));
    if (lockTtl > 0) {
      throw new ApiError(
        429,
        ErrorCode.AUTH_LOCKED_OUT,
        'Too many failed sign-in attempts. Try again later.',
        undefined,
        { 'Retry-After': String(lockTtl) },
      );
    }

    const user = await prisma.user.findUnique({
      where: { email: input.email },
      select: { id: true, passwordHash: true, status: true, suspendedUntil: true, deletedAt: true },
    });

    const valid =
      user && !user.deletedAt
        ? await verifyPassword(input.password, user.passwordHash)
        : (await burnPasswordCheck(), false);
    if (!valid) {
      const fails = await redis.incr(loginFailKey(ip));
      if (fails === 1) await redis.expire(loginFailKey(ip), AUTH_RATE_LIMITS.loginWindowSeconds);
      if (fails >= AUTH_RATE_LIMITS.loginMaxFailures) {
        await redis.set(loginLockKey(ip), '1', 'EX', AUTH_RATE_LIMITS.loginLockoutSeconds);
        await redis.del(loginFailKey(ip));
      }
      audit.log({
        actorType: AuditActorType.USER,
        actorUserId: user?.id ?? null,
        action: 'auth.login.failed',
        targetType: 'user',
        targetId: user?.id,
        client,
      });
      throw ApiError.unauthorized(
        ErrorCode.AUTH_INVALID_CREDENTIALS,
        'Incorrect email or password.',
      );
    }

    if (user!.status === UserStatus.BANNED)
      throw ApiError.forbidden(ErrorCode.AUTH_ACCOUNT_BANNED, 'This account has been banned.');
    if (
      user!.status === UserStatus.SUSPENDED &&
      (!user!.suspendedUntil || user!.suspendedUntil > new Date())
    ) {
      throw ApiError.forbidden(ErrorCode.AUTH_ACCOUNT_SUSPENDED, 'This account is suspended.');
    }

    await redis.del(loginFailKey(ip));
    const refresh = await sessions.create(user!.id, client);
    await prisma.user.update({ where: { id: user!.id }, data: { lastLoginAt: new Date() } });
    audit.log({
      actorType: AuditActorType.USER,
      actorUserId: user!.id,
      action: 'auth.login',
      targetType: 'session',
      targetId: refresh.sessionId,
      client,
    });
    return issue(user!.id, refresh);
  },

  /** R02.5 */
  async refresh(refreshToken: string, client: ClientMeta): Promise<IssuedAuth> {
    const rotated = await sessions.rotate(refreshToken, client);
    return issue(rotated.userId, rotated);
  },

  /** R02.6 */
  async logout(user: AuthenticatedUser, client: ClientMeta): Promise<void> {
    await sessions.revoke(user.sessionId, user.id, 'logout').catch(() => undefined);
    audit.log({
      actorType: AuditActorType.USER,
      actorUserId: user.id,
      action: 'auth.logout',
      targetType: 'session',
      targetId: user.sessionId,
      client,
    });
  },

  async logoutAll(user: AuthenticatedUser, client: ClientMeta): Promise<number> {
    const count = await sessions.revokeAllForUser(user.id, 'logout_all');
    audit.log({
      actorType: AuditActorType.USER,
      actorUserId: user.id,
      action: 'auth.logout_all',
      targetType: 'user',
      targetId: user.id,
      after: { revoked: count },
      client,
    });
    return count;
  },

  /** R02.4 — always responds identically so email addresses cannot be enumerated. */
  async forgotPassword(email: string, client: ClientMeta): Promise<void> {
    const count = await redis.incr(resetCountKey(email));
    if (count === 1) await redis.expire(resetCountKey(email), 3600);
    if (count > AUTH_RATE_LIMITS.passwordResetMaxPerHourPerEmail) return; // silently drop (R02.10)

    const user = await prisma.user.findUnique({
      where: { email },
      select: { id: true, email: true, displayName: true, deletedAt: true, status: true },
    });
    if (!user || user.deletedAt || user.status === UserStatus.BANNED) return;

    const token = generateOpaqueToken();
    await prisma.$transaction([
      prisma.passwordResetToken.deleteMany({ where: { userId: user.id, usedAt: null } }),
      prisma.passwordResetToken.create({
        data: {
          userId: user.id,
          tokenHash: sha256(token),
          expiresAt: addSeconds(new Date(), PASSWORD_RESET_TTL_SECONDS),
        },
      }),
    ]);
    audit.log({
      actorType: AuditActorType.USER,
      actorUserId: user.id,
      action: 'auth.password.reset_requested',
      targetType: 'user',
      targetId: user.id,
      client,
    });
    sendEmail(
      user.email,
      mailTemplates.resetPassword({
        displayName: user.displayName,
        link: `${env.APP_PUBLIC_URL}/reset-password?token=${token}`,
        minutes: PASSWORD_RESET_TTL_SECONDS / 60,
      }),
    );
  },

  /** R02.4 — sets the new password and invalidates every session. */
  async resetPassword(token: string, password: string, client: ClientMeta): Promise<void> {
    const row = await prisma.passwordResetToken.findUnique({
      where: { tokenHash: sha256(token) },
      include: { user: { select: { id: true, email: true, displayName: true } } },
    });
    if (!row || row.usedAt || row.expiresAt < new Date()) {
      throw ApiError.badRequest(
        ErrorCode.AUTH_TOKEN_INVALID,
        'This reset link is invalid or has expired.',
      );
    }
    const passwordHash = await hashPassword(password);
    await prisma.$transaction([
      prisma.passwordResetToken.update({ where: { id: row.id }, data: { usedAt: new Date() } }),
      prisma.user.update({
        where: { id: row.userId },
        data: { passwordHash, passwordChangedAt: new Date() },
      }),
    ]);
    await sessions.revokeAllForUser(row.userId, 'password_reset');
    audit.log({
      actorType: AuditActorType.USER,
      actorUserId: row.userId,
      action: 'auth.password.reset',
      targetType: 'user',
      targetId: row.userId,
      client,
    });
    sendEmail(row.user.email, mailTemplates.passwordChanged({ displayName: row.user.displayName }));
  },

  /** Authenticated password change; other devices are signed out, the current one stays. */
  async changePassword(
    user: AuthenticatedUser,
    input: ChangePasswordInput,
    client: ClientMeta,
  ): Promise<void> {
    const row = await prisma.user.findUnique({
      where: { id: user.id },
      select: { passwordHash: true, email: true, displayName: true },
    });
    if (!row || !(await verifyPassword(input.currentPassword, row.passwordHash))) {
      throw ApiError.badRequest(
        ErrorCode.AUTH_PASSWORD_INCORRECT,
        'Your current password is incorrect.',
        { currentPassword: ['is incorrect'] },
      );
    }
    await prisma.user.update({
      where: { id: user.id },
      data: { passwordHash: await hashPassword(input.newPassword), passwordChangedAt: new Date() },
    });
    await sessions.revokeAllForUser(user.id, 'password_changed', user.sessionId);
    audit.log({
      actorType: AuditActorType.USER,
      actorUserId: user.id,
      action: 'auth.password.changed',
      targetType: 'user',
      targetId: user.id,
      client,
    });
    sendEmail(row.email, mailTemplates.passwordChanged({ displayName: row.displayName }));
  },

  async me(user: AuthenticatedUser): Promise<UserProfile> {
    const row = await prisma.user.findFirst({
      where: { id: user.id, deletedAt: null },
      select: profileSelect,
    });
    if (!row) throw ApiError.notFound(ErrorCode.USER_NOT_FOUND, 'User not found.');
    return toUserProfile(row, true);
  },
};
