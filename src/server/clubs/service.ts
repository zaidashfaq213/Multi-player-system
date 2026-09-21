import 'server-only';
import { prisma, type Prisma } from '@/server/db/prisma';
import { ApiError, ErrorCode } from '@/server/http/errors';
import { audit } from '@/server/audit/audit';
import { authCache } from '@/server/auth/auth-cache';
import type { AuthenticatedUser, ClientMeta } from '@/server/http/context';
import { storage } from '@/server/storage';
import {
  AuditActorType,
  CompetitionStatus,
  RosterMembershipStatus,
  RosterRole,
  UserRole,
} from '@/shared/enums';
import type { ClubDetail, ClubHonour, ClubListItem, ClubSummary, RosterSlot } from '@/shared/api';
import type { z } from 'zod';
import type { createClubSchema, UpdateClubInput } from '@/shared/validation';
import { competitions, isRosterLocked } from '@/server/competitions/service';
import { getPlatformSettings } from '@/server/settings/settings';

type CreateClubInput = z.infer<typeof createClubSchema>;

const summarySelect = {
  id: true,
  letter: true,
  name: true,
  description: true,
  badgeColor: true,
} satisfies Prisma.ClubSelect;

/** R03.4 (read-only summary, used by the landing page). */
export async function listClubs(): Promise<ClubSummary[]> {
  return prisma.club.findMany({
    where: { isActive: true },
    orderBy: { letter: 'asc' },
    select: summarySelect,
  });
}

const captainSelect = {
  id: true,
  username: true,
  displayName: true,
  avatarThumbKey: true,
} satisfies Prisma.UserSelect;

async function captainSummary(c: Prisma.UserGetPayload<{ select: typeof captainSelect }> | null) {
  if (!c) return null;
  return {
    id: c.id,
    username: c.username,
    displayName: c.displayName,
    avatarThumbUrl: c.avatarThumbKey ? await storage.getUrl(c.avatarThumbKey) : null,
  };
}

/** Champion = winner of the most recently completed competition (R03.8). */
async function latestChampionClubId(): Promise<string | null> {
  const latest = await prisma.competition.findFirst({
    where: { status: CompetitionStatus.COMPLETED, winnerClubId: { not: null } },
    orderBy: { endsAt: 'desc' },
    select: { winnerClubId: true },
  });
  return latest?.winnerClubId ?? null;
}

export const clubs = {
  /** R03.4 — crest, name, position, points, seats, champion badge; alphabetical; filter by availability. */
  async list(input: { availableOnly?: boolean; competitionId?: string }): Promise<ClubListItem[]> {
    const context = input.competitionId
      ? await competitions.getRowById(input.competitionId)
      : await competitions.contextCompetition();
    const [rows, championId, seatRows] = await Promise.all([
      prisma.club.findMany({
        where: { isActive: true },
        orderBy: { letter: 'asc' },
        include: { captain: { select: captainSelect } },
      }),
      latestChampionClubId(),
      context
        ? prisma.rosterMembership.groupBy({
            by: ['clubId'],
            where: { competitionId: context.id, status: RosterMembershipStatus.ACTIVE },
            _count: { _all: true },
          })
        : Promise.resolve([]),
    ]);
    const seats = new Map(seatRows.map((r) => [r.clubId, r._count._all]));
    const standing = new Map(context?.clubs.map((cc) => [cc.clubId, cc]) ?? []);
    const cap = context?.rosterCapacity ?? (await getPlatformSettings()).rosterCapacity;

    const items = await Promise.all(
      rows.map(async (c): Promise<ClubListItem> => {
        const cc = standing.get(c.id);
        return {
          id: c.id,
          letter: c.letter,
          name: c.name,
          description: c.description,
          badgeColor: c.badgeColor,
          captain: await captainSummary(c.captain),
          seatsFilled: seats.get(c.id) ?? 0,
          seatCapacity: cap,
          position: cc?.position ?? null,
          points: cc?.points ?? 0,
          played: cc?.played ?? 0,
          isChampion: championId === c.id,
          contextCompetition: context
            ? { id: context.id, slug: context.slug, name: context.name, status: context.status }
            : null,
        };
      }),
    );
    return input.availableOnly ? items.filter((i) => i.seatsFilled < i.seatCapacity) : items;
  },

  /** R03.5 / R04.2 — detail with the 10 roster slots for the context competition, history and all-time wins. */
  async detail(
    letter: string,
    viewer: AuthenticatedUser | null,
    competitionId?: string,
  ): Promise<ClubDetail> {
    const club = await prisma.club.findUnique({
      where: { letter: letter.toUpperCase() },
      include: { captain: { select: captainSelect } },
    });
    if (!club) throw ApiError.notFound(ErrorCode.CLUB_NOT_FOUND, 'Club not found.');
    const list = (await clubs.list({ competitionId })).find((i) => i.id === club.id);
    if (!list) throw ApiError.notFound(ErrorCode.CLUB_NOT_FOUND, 'Club is not active.');
    const context = competitionId
      ? await competitions.getRowById(competitionId)
      : await competitions.contextCompetition();

    const roster: RosterSlot[] = [];
    if (context) {
      const members = await prisma.rosterMembership.findMany({
        where: {
          competitionId: context.id,
          clubId: club.id,
          status: RosterMembershipStatus.ACTIVE,
        },
        orderBy: [{ role: 'asc' }, { joinedAt: 'asc' }],
        include: {
          user: {
            select: {
              id: true,
              username: true,
              displayName: true,
              email: true,
              avatarThumbKey: true,
            },
          },
        },
      });
      const stats = await memberStats(members.map((m) => m.userId));
      const includeEmail = viewer?.role === UserRole.PLATFORM_ADMIN;
      for (let slot = 1; slot <= list.seatCapacity; slot++) {
        const m = members[slot - 1];
        roster.push({
          slot,
          member: m
            ? {
                userId: m.userId,
                username: m.user.username,
                displayName: m.user.displayName,
                avatarThumbUrl: m.user.avatarThumbKey
                  ? await storage.getUrl(m.user.avatarThumbKey)
                  : null,
                ...(includeEmail ? { email: m.user.email } : {}),
                role: m.role,
                joinedAt: m.joinedAt.toISOString(),
                stats: stats.get(m.userId) ?? { matchesPlayed: 0, wins: 0, totalPoints: 0 },
              }
            : null,
        });
      }
    } else {
      for (let slot = 1; slot <= list.seatCapacity; slot++) roster.push({ slot, member: null });
    }

    const historyRows = await prisma.competitionClub.findMany({
      where: { clubId: club.id, competition: { status: CompetitionStatus.COMPLETED } },
      include: { competition: { select: { id: true, name: true, slug: true, endsAt: true } } },
      orderBy: { competition: { endsAt: 'desc' } },
    });
    const history: ClubHonour[] = historyRows.map((h) => ({
      competitionId: h.competition.id,
      competitionName: h.competition.name,
      competitionSlug: h.competition.slug,
      completedAt: h.competition.endsAt?.toISOString() ?? '',
      position: h.position,
      isChampion: h.isChampion,
      points: h.points,
    }));
    const allTimeWins = await prisma.match.count({
      where: { winnerClubId: club.id, status: 'completed' },
    });

    return {
      ...list,
      roster,
      rosterLocked: context ? isRosterLocked(context) : true,
      history,
      allTimeWins,
      allTimeChampionships: history.filter((h) => h.isChampion).length,
    };
  },

  /** Captain may edit description; Platform Admin may edit everything (R12.6). */
  async update(
    letter: string,
    input: UpdateClubInput,
    actor: AuthenticatedUser,
    client: ClientMeta,
  ): Promise<ClubSummary> {
    const club = await prisma.club.findUnique({ where: { letter: letter.toUpperCase() } });
    if (!club) throw ApiError.notFound(ErrorCode.CLUB_NOT_FOUND, 'Club not found.');
    const isAdmin = actor.role === UserRole.PLATFORM_ADMIN;
    if (!isAdmin) {
      if (club.captainId !== actor.id)
        throw ApiError.forbidden(
          ErrorCode.CLUB_NOT_CAPTAIN,
          'Only the club captain can edit this club.',
        );
      const illegal = Object.keys(input).filter((k) => k !== 'description');
      if (illegal.length)
        throw ApiError.forbidden(
          ErrorCode.CLUB_NOT_CAPTAIN,
          'Captains can only edit the club description.',
        );
    }
    if (input.captainId) {
      const u = await prisma.user.findFirst({
        where: { id: input.captainId, deletedAt: null },
        select: { id: true, role: true },
      });
      if (!u) throw ApiError.notFound(ErrorCode.USER_NOT_FOUND, 'Captain user not found.');
      const other = await prisma.club.findUnique({
        where: { captainId: input.captainId },
        select: { letter: true },
      });
      if (other && other.letter !== club.letter)
        throw ApiError.conflict(
          ErrorCode.CONFLICT,
          `That user already captains Club ${other.letter}.`,
        );
    }
    if (input.isActive === false) {
      const history = await prisma.competitionClub.count({ where: { clubId: club.id } });
      if (history > 0)
        throw ApiError.conflict(
          ErrorCode.CONFLICT,
          'A club with competition history cannot be deactivated (R12.6).',
        );
    }

    return prisma.$transaction(async (tx) => {
      const updated = await tx.club.update({
        where: { id: club.id },
        data: input,
        select: summarySelect,
      });
      // Captains are Club Admins (R02.9): promote on assignment; demote the previous captain if they hold no other club.
      if (input.captainId !== undefined) {
        const openRosters = {
          clubId: club.id,
          status: RosterMembershipStatus.ACTIVE,
          competition: { status: { in: [CompetitionStatus.OPEN, CompetitionStatus.ACTIVE] } },
        };
        if (club.captainId && club.captainId !== input.captainId) {
          await tx.user.updateMany({
            where: { id: club.captainId, role: UserRole.CLUB_ADMIN },
            data: { role: UserRole.PLAYER },
          });
          await tx.rosterMembership.updateMany({
            where: { ...openRosters, userId: club.captainId },
            data: { role: RosterRole.PLAYER },
          });
          await authCache.invalidateUser(club.captainId);
        }
        if (input.captainId) {
          await tx.user.updateMany({
            where: { id: input.captainId, role: UserRole.PLAYER },
            data: { role: UserRole.CLUB_ADMIN },
          });
          // Seats already held by the new captain in open/active competitions become captain seats.
          await tx.rosterMembership.updateMany({
            where: { ...openRosters, userId: input.captainId },
            data: { role: RosterRole.CAPTAIN },
          });
          await authCache.invalidateUser(input.captainId);
        }
      }
      await audit.record(
        {
          actorType: isAdmin ? AuditActorType.ADMIN : AuditActorType.USER,
          actorUserId: actor.id,
          action: isAdmin ? 'admin.club.update' : 'club.update',
          targetType: 'club',
          targetId: club.id,
          before: {
            name: club.name,
            description: club.description,
            badgeColor: club.badgeColor,
            captainId: club.captainId,
          },
          after: input as Prisma.InputJsonValue,
          client,
        },
        tx,
      );
      return updated;
    });
  },

  /** R03.1 — admin can add clubs beyond the initial 26 without a code change. */
  async create(
    input: CreateClubInput,
    admin: AuthenticatedUser,
    client: ClientMeta,
  ): Promise<ClubSummary> {
    const exists = await prisma.club.findUnique({ where: { letter: input.letter } });
    if (exists) throw ApiError.conflict(ErrorCode.CONFLICT, `Club ${input.letter} already exists.`);
    return prisma.$transaction(async (tx) => {
      const created = await tx.club.create({
        data: {
          letter: input.letter,
          name: input.name,
          slug: `club-${input.letter.toLowerCase()}`,
          description: input.description ?? null,
          badgeColor: input.badgeColor ?? '#E8A33C',
        },
        select: summarySelect,
      });
      await audit.record(
        {
          actorType: AuditActorType.ADMIN,
          actorUserId: admin.id,
          action: 'admin.club.create',
          targetType: 'club',
          targetId: created.id,
          after: input as Prisma.InputJsonValue,
          client,
        },
        tx,
      );
      return created;
    });
  },
};

async function memberStats(userIds: string[]) {
  if (userIds.length === 0)
    return new Map<string, { matchesPlayed: number; wins: number; totalPoints: number }>();
  const rows = await prisma.$queryRaw<
    { user_id: string; matches_played: bigint; wins: bigint; total_points: bigint }[]
  >`
    SELECT ps."user_id",
      COUNT(DISTINCT m."id") FILTER (WHERE m."status" = 'completed')                                        AS matches_played,
      COUNT(DISTINCT m."id") FILTER (WHERE m."status" = 'completed' AND m."winner_club_id" = ps."club_id") AS wins,
      COALESCE(SUM(ps."score"), 0)                                                                          AS total_points
    FROM "player_scores" ps JOIN "matches" m ON m."id" = ps."match_id"
    WHERE ps."user_id" = ANY(${userIds}::uuid[]) AND ps."superseded_by_id" IS NULL
    GROUP BY ps."user_id"`;
  return new Map(
    rows.map((r) => [
      r.user_id,
      {
        matchesPlayed: Number(r.matches_played),
        wins: Number(r.wins),
        totalPoints: Number(r.total_points),
      },
    ]),
  );
}
