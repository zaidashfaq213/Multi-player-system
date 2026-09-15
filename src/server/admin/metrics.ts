import 'server-only';
import { prisma } from '@/server/db/prisma';
import { DEFAULT_ROSTER_CAPACITY } from '@/shared/constants';
import { CompetitionStatus, RosterMembershipStatus } from '@/shared/enums';

/** Dashboard numbers available from M1 data (R11.1 / R11.5 / R11.6 evolve through M5). */
export async function getAdminMetrics() {
  const now = new Date();
  const startOfToday = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()),
  );
  const startOfYesterday = new Date(startOfToday.getTime() - 86_400_000);
  const activeWindow = new Date(now.getTime() - 15 * 60_000);

  const [
    totalUsers,
    verifiedUsers,
    registrationsToday,
    registrationsYesterday,
    activeSessions,
    clubs,
    liveCompetitions,
    seatsFilled,
    recentAudit,
  ] = await Promise.all([
    prisma.user.count({ where: { deletedAt: null } }),
    prisma.user.count({ where: { deletedAt: null, emailVerifiedAt: { not: null } } }),
    prisma.user.count({ where: { createdAt: { gte: startOfToday } } }),
    prisma.user.count({ where: { createdAt: { gte: startOfYesterday, lt: startOfToday } } }),
    prisma.session.count({ where: { revokedAt: null, lastActiveAt: { gte: activeWindow } } }),
    prisma.club.count({ where: { isActive: true } }),
    prisma.competition.count({ where: { status: CompetitionStatus.ACTIVE } }),
    prisma.rosterMembership.count({
      where: {
        status: RosterMembershipStatus.ACTIVE,
        competition: { status: { in: [CompetitionStatus.OPEN, CompetitionStatus.ACTIVE] } },
      },
    }),
    prisma.auditLog.findMany({
      orderBy: { createdAt: 'desc' },
      take: 8,
      include: { actorUser: { select: { username: true } } },
    }),
  ]);

  return {
    totalUsers,
    verifiedUsers,
    registrationsToday,
    registrationsYesterday,
    activeSessions,
    clubs,
    liveCompetitions,
    seatsFilled,
    seatsTotal: clubs * DEFAULT_ROSTER_CAPACITY,
    recentAudit: recentAudit.map((a) => ({
      id: a.id,
      actorType: a.actorType,
      actor: a.actorUser?.username ?? (a.actorType === 'system' ? 'System' : 'Unknown'),
      action: a.action,
      reason: a.reason,
      targetType: a.targetType,
      targetId: a.targetId,
      createdAt: a.createdAt.toISOString(),
    })),
  };
}
