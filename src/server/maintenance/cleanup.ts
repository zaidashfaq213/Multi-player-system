import 'server-only';
import { prisma } from '@/server/db/prisma';

/**
 * Housekeeping for auth tables: consumed/expired one-time tokens and long-expired sessions.
 * Triggered by an external cron hitting POST /api/v1/internal/maintenance (see infra docs).
 */
export async function runAuthCleanup(): Promise<Record<string, number>> {
  const now = new Date();
  const thirtyDaysAgo = new Date(now.getTime() - 30 * 24 * 3600 * 1000);
  const [verification, reset, refresh, sessionsDeleted] = await prisma.$transaction([
    prisma.emailVerificationToken.deleteMany({
      where: { OR: [{ expiresAt: { lt: now } }, { usedAt: { not: null } }] },
    }),
    prisma.passwordResetToken.deleteMany({
      where: { OR: [{ expiresAt: { lt: now } }, { usedAt: { not: null } }] },
    }),
    prisma.refreshToken.deleteMany({ where: { expiresAt: { lt: thirtyDaysAgo } } }),
    prisma.session.deleteMany({
      where: { OR: [{ expiresAt: { lt: thirtyDaysAgo } }, { revokedAt: { lt: thirtyDaysAgo } }] },
    }),
  ]);
  return {
    emailVerificationTokens: verification.count,
    passwordResetTokens: reset.count,
    refreshTokens: refresh.count,
    sessions: sessionsDeleted.count,
  };
}
