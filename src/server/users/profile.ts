import 'server-only';
import { prisma, type Prisma } from '@/server/db/prisma';
import { storage } from '@/server/storage';
import { ApiError, ErrorCode } from '@/server/http/errors';
import { CompetitionStatus, RosterMembershipStatus } from '@/shared/enums';
import type { UserProfile } from '@/shared/api';

/** Fields needed to build a UserProfile (R02.7). */
export const profileSelect = {
  id: true,
  email: true,
  username: true,
  displayName: true,
  bio: true,
  country: true,
  avatarKey: true,
  avatarThumbKey: true,
  role: true,
  status: true,
  emailVerifiedAt: true,
  createdAt: true,
  rosterMemberships: {
    where: {
      status: RosterMembershipStatus.ACTIVE,
      competition: { status: { in: [CompetitionStatus.OPEN, CompetitionStatus.ACTIVE] } },
    },
    orderBy: { joinedAt: 'desc' as const },
    take: 1,
    select: {
      clubId: true,
      competitionId: true,
      club: { select: { letter: true, name: true } },
      competition: { select: { name: true } },
    },
  },
} satisfies Prisma.UserSelect;

type ProfileRow = Prisma.UserGetPayload<{ select: typeof profileSelect }>;

/**
 * Maps a user row to the public profile contract. `includeEmail` is true for the owner and
 * for Platform Admins (R04.2: only admins see emails).
 */
export async function toUserProfile(row: ProfileRow, includeEmail: boolean): Promise<UserProfile> {
  const [stats, avatarUrl, avatarThumbUrl] = await Promise.all([
    computeStats(row.id),
    row.avatarKey ? storage.getUrl(row.avatarKey) : null,
    row.avatarThumbKey ? storage.getUrl(row.avatarThumbKey) : null,
  ]);
  const membership = row.rosterMemberships[0];
  return {
    id: row.id,
    username: row.username,
    displayName: row.displayName,
    ...(includeEmail ? { email: row.email } : {}),
    avatarUrl,
    avatarThumbUrl,
    bio: row.bio,
    country: row.country,
    role: row.role,
    status: row.status,
    emailVerified: row.emailVerifiedAt !== null,
    currentClub: membership
      ? {
          clubId: membership.clubId,
          letter: membership.club.letter,
          name: membership.club.name,
          competitionId: membership.competitionId,
          competitionName: membership.competition.name,
        }
      : null,
    stats,
    createdAt: row.createdAt.toISOString(),
  };
}

/** All-time stats from immutable score rows (R02.7). One parameterised query (R16.3). */
async function computeStats(userId: string): Promise<UserProfile['stats']> {
  const rows = await prisma.$queryRaw<
    { matches_played: bigint; wins: bigint; total_points: bigint }[]
  >`
    SELECT
      COUNT(DISTINCT m."id") FILTER (WHERE m."status" = 'completed')                                        AS matches_played,
      COUNT(DISTINCT m."id") FILTER (WHERE m."status" = 'completed' AND m."winner_club_id" = ps."club_id") AS wins,
      COALESCE(SUM(ps."score"), 0)                                                                          AS total_points
    FROM "player_scores" ps
    JOIN "matches" m ON m."id" = ps."match_id"
    WHERE ps."user_id" = ${userId}::uuid AND ps."superseded_by_id" IS NULL`;
  const r = rows[0];
  return {
    matchesPlayed: Number(r?.matches_played ?? 0),
    wins: Number(r?.wins ?? 0),
    totalPoints: Number(r?.total_points ?? 0),
  };
}

export async function getProfileById(userId: string, includeEmail: boolean): Promise<UserProfile> {
  const row = await prisma.user.findFirst({
    where: { id: userId, deletedAt: null },
    select: profileSelect,
  });
  if (!row) throw ApiError.notFound(ErrorCode.USER_NOT_FOUND, 'User not found.');
  return toUserProfile(row, includeEmail);
}

export async function getProfileByUsername(
  username: string,
  viewerIsAdmin: boolean,
): Promise<UserProfile> {
  const row = await prisma.user.findFirst({
    where: { username, deletedAt: null },
    select: profileSelect,
  });
  if (!row) throw ApiError.notFound(ErrorCode.USER_NOT_FOUND, 'User not found.');
  return toUserProfile(row, viewerIsAdmin);
}
