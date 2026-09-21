import 'server-only';
import { prisma, type Prisma } from '@/server/db/prisma';
import { ApiError, ErrorCode } from '@/server/http/errors';
import { audit } from '@/server/audit/audit';
import type { AuthenticatedUser, ClientMeta } from '@/server/http/context';
import { getPlatformSettings } from '@/server/settings/settings';
import { ledger, money } from '@/server/ledger/ledger';
import { storage } from '@/server/storage';
import {
  AuditActorType,
  CompetitionFormat,
  CompetitionStatus,
  MatchStatus,
  RosterMembershipStatus,
  UserRole,
} from '@/shared/enums';
import type {
  ClubSummary,
  CompetitionDetail,
  CompetitionListItem,
  FeeBreakdown,
  FixtureItem,
  MyEntry,
  PaginatedResponse,
  StandingRow,
} from '@/shared/api';
import type {
  CreateCompetitionInput,
  TransitionCompetitionInput,
  UpdateCompetitionInput,
} from '@/shared/validation';
import {
  computeStandingStats,
  generateKnockoutFirstRound,
  generateRoundRobin,
  knockoutRoundCount,
  rankStandings,
  roundRobinRoundCount,
  scheduleRound,
  slugify,
  type TieBreak,
} from './engine';

// ---------------------------------------------------------------- shared selects

export const competitionInclude = {
  winnerClub: {
    select: { id: true, letter: true, name: true, description: true, badgeColor: true },
  },
  clubs: {
    include: {
      club: { select: { id: true, letter: true, name: true, description: true, badgeColor: true } },
    },
    orderBy: [{ position: 'asc' as const }, { club: { letter: 'asc' as const } }],
  },
  _count: { select: { rosterMemberships: { where: { status: RosterMembershipStatus.ACTIVE } } } },
} satisfies Prisma.CompetitionInclude;

type CompetitionRow = Prisma.CompetitionGetPayload<{ include: typeof competitionInclude }>;

const clubSummary = (c: {
  id: string;
  letter: string;
  name: string;
  description: string | null;
  badgeColor: string;
}): ClubSummary => ({
  id: c.id,
  letter: c.letter,
  name: c.name,
  description: c.description,
  badgeColor: c.badgeColor,
});

// ---------------------------------------------------------------- state helpers

export function isRosterLocked(
  c: { status: CompetitionStatus; rosterLockAt: Date | null },
  now = new Date(),
): boolean {
  if (c.status !== CompetitionStatus.OPEN) return true;
  return !!c.rosterLockAt && c.rosterLockAt <= now;
}

export function isEntryOpen(
  c: {
    status: CompetitionStatus;
    entryOpensAt: Date | null;
    entryDeadlineAt: Date | null;
    rosterLockAt: Date | null;
  },
  now = new Date(),
): boolean {
  if (c.status !== CompetitionStatus.OPEN) return false;
  if (c.entryOpensAt && c.entryOpensAt > now) return false;
  if (c.entryDeadlineAt && c.entryDeadlineAt <= now) return false;
  return !isRosterLocked(c, now);
}

export function feeBreakdown(
  c: {
    entryFeeMinor: bigint;
    platformFeeBps: number;
    prizePoolMinor: bigint;
    currency: string;
    rosterCapacity: number;
  },
  entries: number,
  participatingClubs: number,
): FeeBreakdown {
  const fee = c.entryFeeMinor;
  const platformShare = (fee * BigInt(c.platformFeeBps)) / 10_000n;
  const poolShare = fee - platformShare;
  const seatsTotal = participatingClubs * c.rosterCapacity;
  return {
    entryFee: money(fee, c.currency),
    platformFeeBps: c.platformFeeBps,
    platformFeePerEntry: money(platformShare, c.currency),
    poolContributionPerEntry: money(poolShare, c.currency),
    basePrizePool: money(c.prizePoolMinor, c.currency),
    currentPrizePool: money(c.prizePoolMinor + poolShare * BigInt(entries), c.currency),
    maxPrizePool: money(c.prizePoolMinor + poolShare * BigInt(seatsTotal), c.currency),
    entriesSoFar: entries,
    seatsTotal,
  };
}

// ---------------------------------------------------------------- mappers

export function toListItem(
  c: CompetitionRow,
  seatCounts: Map<string, number>,
): CompetitionListItem {
  const participating = c.clubs.filter((cc) => cc.isParticipating);
  const seatsFilled = c._count.rosterMemberships;
  const entries = seatsFilled;
  const fees = feeBreakdown(c, entries, participating.length || c.clubs.length);
  void seatCounts;
  return {
    id: c.id,
    slug: c.slug,
    name: c.name,
    type: c.type,
    format: c.format,
    status: c.status,
    gameMode: c.gameMode,
    currency: c.currency,
    entryFee: fees.entryFee,
    prizePool: fees.currentPrizePool,
    rosterCapacity: c.rosterCapacity,
    clubsParticipating: participating.length,
    seatsFilled,
    seatsTotal: fees.seatsTotal,
    roundCount: c.roundCount,
    entryOpensAt: c.entryOpensAt?.toISOString() ?? null,
    entryDeadlineAt: c.entryDeadlineAt?.toISOString() ?? null,
    rosterLockAt: c.rosterLockAt?.toISOString() ?? null,
    startsAt: c.startsAt?.toISOString() ?? null,
    endsAt: c.endsAt?.toISOString() ?? null,
    rosterLocked: isRosterLocked(c),
    entryOpen: isEntryOpen(c),
    winnerClub: c.winnerClub ? clubSummary(c.winnerClub) : null,
    createdAt: c.createdAt.toISOString(),
  };
}

const fixtureInclude = {
  homeClub: { select: { id: true, letter: true, name: true, description: true, badgeColor: true } },
  awayClub: { select: { id: true, letter: true, name: true, description: true, badgeColor: true } },
} satisfies Prisma.MatchInclude;

export function toFixtureItem(
  m: Prisma.MatchGetPayload<{ include: typeof fixtureInclude }>,
): FixtureItem {
  return {
    id: m.id,
    round: m.round,
    sequence: m.sequence,
    status: m.status,
    scheduledAt: m.scheduledAt?.toISOString() ?? null,
    startedAt: m.startedAt?.toISOString() ?? null,
    completedAt: m.completedAt?.toISOString() ?? null,
    homeClub: clubSummary(m.homeClub),
    awayClub: m.awayClub ? clubSummary(m.awayClub) : null,
    homeScore: m.homeScore,
    awayScore: m.awayScore,
    winnerClubId: m.winnerClubId,
  };
}

// ---------------------------------------------------------------- reads

async function seatCountsFor(competitionId: string): Promise<Map<string, number>> {
  const rows = await prisma.rosterMembership.groupBy({
    by: ['clubId'],
    where: { competitionId, status: RosterMembershipStatus.ACTIVE },
    _count: { _all: true },
  });
  return new Map(rows.map((r) => [r.clubId, r._count._all]));
}

export const competitions = {
  async list(
    input: { status?: CompetitionStatus; type?: string; page: number; limit: number },
    viewerIsAdmin = false,
  ): Promise<PaginatedResponse<CompetitionListItem>> {
    const where: Prisma.CompetitionWhereInput = {
      ...(input.status
        ? { status: input.status }
        : viewerIsAdmin
          ? {}
          : { status: { not: CompetitionStatus.DRAFT } }),
      ...(input.type ? { type: input.type as never } : {}),
    };
    const [rows, total] = await Promise.all([
      prisma.competition.findMany({
        where,
        include: competitionInclude,
        orderBy: [{ status: 'asc' }, { startsAt: 'desc' }, { createdAt: 'desc' }],
        skip: (input.page - 1) * input.limit,
        take: input.limit,
      }),
      prisma.competition.count({ where }),
    ]);
    return {
      items: rows.map((r) => toListItem(r, new Map())),
      total,
      page: input.page,
      limit: input.limit,
    };
  },

  async getRowBySlug(slug: string, viewer: AuthenticatedUser | null) {
    const row = await prisma.competition.findUnique({
      where: { slug },
      include: competitionInclude,
    });
    if (
      !row ||
      (row.status === CompetitionStatus.DRAFT && viewer?.role !== UserRole.PLATFORM_ADMIN)
    ) {
      throw ApiError.notFound(ErrorCode.COMPETITION_NOT_FOUND, 'Competition not found.');
    }
    return row;
  },

  async getRowById(id: string) {
    const row = await prisma.competition.findUnique({ where: { id }, include: competitionInclude });
    if (!row) throw ApiError.notFound(ErrorCode.COMPETITION_NOT_FOUND, 'Competition not found.');
    return row;
  },

  /** R05.2 / R05.3 — full detail incl. transparent fee breakdown, standings, fixtures and the viewer's entry. */
  async detail(row: CompetitionRow, viewer: AuthenticatedUser | null): Promise<CompetitionDetail> {
    const [seatCounts, fixtures, myMembership] = await Promise.all([
      seatCountsFor(row.id),
      prisma.match.findMany({
        where: { competitionId: row.id },
        include: fixtureInclude,
        orderBy: [{ round: 'asc' }, { sequence: 'asc' }],
      }),
      viewer
        ? prisma.rosterMembership.findFirst({
            where: {
              competitionId: row.id,
              userId: viewer.id,
              status: RosterMembershipStatus.ACTIVE,
            },
            include: { club: true, entryTransaction: { select: { txnNumber: true } } },
          })
        : null,
    ]);
    const base = toListItem(row, seatCounts);
    const standings: StandingRow[] = row.clubs.map((cc) => ({
      position: cc.position,
      club: clubSummary(cc.club),
      played: cc.played,
      won: cc.won,
      drawn: cc.drawn,
      lost: cc.lost,
      scoreFor: cc.scoreFor,
      scoreAgainst: cc.scoreAgainst,
      points: cc.points,
      form: cc.form,
      seatsFilled: seatCounts.get(cc.clubId) ?? 0,
      isParticipating: cc.isParticipating,
      isChampion: cc.isChampion,
      eliminatedInRound: cc.eliminatedInRound,
    }));
    const myEntry: MyEntry | null = myMembership
      ? {
          membershipId: myMembership.id,
          club: clubSummary(myMembership.club),
          role: myMembership.role,
          joinedAt: myMembership.joinedAt.toISOString(),
          entryTransactionRef: myMembership.entryTransaction
            ? `TXN·${String(myMembership.entryTransaction.txnNumber).padStart(5, '0')}`
            : null,
          canLeave: !isRosterLocked(row),
        }
      : null;
    return {
      ...base,
      description: row.description,
      rules: row.rules,
      platformFeeBps: row.platformFeeBps,
      minRosterToStart: row.minRosterToStart,
      legs: row.legs,
      tieBreakRules: (row.tieBreakRules as string[]) ?? [],
      fees: feeBreakdown(row, base.seatsFilled, base.clubsParticipating || row.clubs.length),
      standings,
      fixtures: fixtures.map(toFixtureItem),
      myEntry,
      clubs: row.clubs.map((cc) => ({
        ...clubSummary(cc.club),
        seatsFilled: seatCounts.get(cc.clubId) ?? 0,
        isParticipating: cc.isParticipating,
      })),
    };
  },

  async fixtures(competitionId: string, round?: number): Promise<FixtureItem[]> {
    const rows = await prisma.match.findMany({
      where: { competitionId, ...(round ? { round } : {}) },
      include: fixtureInclude,
      orderBy: [{ round: 'asc' }, { sequence: 'asc' }],
    });
    return rows.map(toFixtureItem);
  },

  /** The competition that club listings/pages should describe: active first, then open, newest first. */
  async contextCompetition() {
    return (
      (await prisma.competition.findFirst({
        where: { status: CompetitionStatus.ACTIVE },
        orderBy: { startsAt: 'desc' },
        include: competitionInclude,
      })) ??
      (await prisma.competition.findFirst({
        where: { status: CompetitionStatus.OPEN },
        orderBy: [{ entryOpensAt: 'asc' }, { createdAt: 'desc' }],
        include: competitionInclude,
      }))
    );
  },

  // ---------------------------------------------------------------- admin create / update

  async create(input: CreateCompetitionInput, admin: AuthenticatedUser, client: ClientMeta) {
    const settings = await getPlatformSettings();
    const slugBase = input.slug ?? slugify(input.name);
    let slug = slugBase;
    for (
      let i = 2;
      await prisma.competition.findUnique({ where: { slug }, select: { id: true } });
      i++
    )
      slug = `${slugBase}-${i}`;

    const row = await prisma.$transaction(async (tx) => {
      const created = await tx.competition.create({
        data: {
          name: input.name,
          slug,
          description: input.description ?? null,
          rules: input.rules ?? null,
          type: input.type,
          format: input.format,
          gameMode: input.gameMode,
          currency: input.currency,
          entryFeeMinor: BigInt(input.entryFeeMinor),
          platformFeeBps: input.platformFeeBps,
          prizePoolMinor: BigInt(input.prizePoolMinor),
          rosterCapacity: input.rosterCapacity ?? settings.rosterCapacity,
          minRosterToStart: Math.min(
            input.minRosterToStart ?? settings.minRosterToStart,
            input.rosterCapacity ?? settings.rosterCapacity,
          ),
          maxClubs: input.maxClubs ?? null,
          roundCount: input.roundCount ?? 1,
          roundIntervalMinutes: input.roundIntervalMinutes,
          legs: input.legs,
          knockoutSeeding: input.knockoutSeeding,
          allowPartialRosters: input.allowPartialRosters,
          entryOpensAt: input.entryOpensAt ? new Date(input.entryOpensAt) : null,
          entryDeadlineAt: input.entryDeadlineAt ? new Date(input.entryDeadlineAt) : null,
          rosterLockAt: input.rosterLockAt ? new Date(input.rosterLockAt) : null,
          startsAt: input.startsAt ? new Date(input.startsAt) : null,
          endsAt: input.endsAt ? new Date(input.endsAt) : null,
          tieBreakRules: input.tieBreakRules,
          gameSettings: input.gameSettings as Prisma.InputJsonValue,
          createdById: admin.id,
        },
        include: competitionInclude,
      });
      await tx.competitionStatusEvent.create({
        data: {
          competitionId: created.id,
          fromStatus: null,
          toStatus: CompetitionStatus.DRAFT,
          actorType: AuditActorType.ADMIN,
          actorUserId: admin.id,
          reason: 'created',
        },
      });
      await audit.record(
        {
          actorType: AuditActorType.ADMIN,
          actorUserId: admin.id,
          action: 'admin.competition.create',
          targetType: 'competition',
          targetId: created.id,
          after: { name: input.name, format: input.format, entryFeeMinor: input.entryFeeMinor },
          client,
        },
        tx,
      );
      return created;
    });
    return row;
  },

  /** R12.2 — field locks by status / entries. */
  async update(
    id: string,
    input: UpdateCompetitionInput,
    admin: AuthenticatedUser,
    client: ClientMeta,
  ) {
    const row = await competitions.getRowById(id);
    const entries = row._count.rosterMemberships;
    const keys = Object.keys(input) as (keyof UpdateCompetitionInput)[];

    if (row.status === CompetitionStatus.COMPLETED || row.status === CompetitionStatus.VOIDED) {
      throw ApiError.conflict(
        ErrorCode.COMPETITION_LOCKED_FIELD,
        'Completed or voided competitions cannot be edited.',
      );
    }
    const activeEditable = new Set<keyof UpdateCompetitionInput>([
      'name',
      'description',
      'rules',
      'endsAt',
      'roundIntervalMinutes',
    ]);
    if (row.status === CompetitionStatus.ACTIVE) {
      const illegal = keys.filter((k) => !activeEditable.has(k));
      if (illegal.length)
        throw ApiError.conflict(
          ErrorCode.COMPETITION_LOCKED_FIELD,
          `Only name, description, rules and schedule can change while active (got ${illegal.join(', ')}).`,
        );
    }
    if (row.status === CompetitionStatus.OPEN && input.format && input.format !== row.format) {
      throw ApiError.conflict(
        ErrorCode.COMPETITION_LOCKED_FIELD,
        'Format cannot change after entry opens (R05.1).',
      );
    }
    if (entries > 0) {
      const locked: (keyof UpdateCompetitionInput)[] = [
        'entryFeeMinor',
        'platformFeeBps',
        'prizePoolMinor',
        'currency',
        'rosterCapacity',
      ];
      const hit = keys.filter((k) => locked.includes(k) && input[k] !== undefined);
      if (hit.length)
        throw ApiError.conflict(
          ErrorCode.COMPETITION_LOCKED_FIELD,
          `${hit.join(', ')} are locked once a player has entered (R12.2).`,
        );
    }

    const date = (v: string | null | undefined) =>
      v === undefined ? undefined : v === null ? null : new Date(v);
    const data: Prisma.CompetitionUpdateInput = {
      name: input.name,
      slug: input.slug,
      description: input.description,
      rules: input.rules,
      type: input.type,
      format: input.format,
      gameMode: input.gameMode,
      currency: input.currency,
      entryFeeMinor: input.entryFeeMinor !== undefined ? BigInt(input.entryFeeMinor) : undefined,
      platformFeeBps: input.platformFeeBps,
      prizePoolMinor: input.prizePoolMinor !== undefined ? BigInt(input.prizePoolMinor) : undefined,
      rosterCapacity: input.rosterCapacity,
      minRosterToStart: input.minRosterToStart,
      maxClubs: input.maxClubs,
      roundCount: input.roundCount,
      roundIntervalMinutes: input.roundIntervalMinutes,
      legs: input.legs,
      knockoutSeeding: input.knockoutSeeding,
      allowPartialRosters: input.allowPartialRosters,
      entryOpensAt: date(input.entryOpensAt),
      entryDeadlineAt: date(input.entryDeadlineAt),
      rosterLockAt: date(input.rosterLockAt),
      startsAt: date(input.startsAt),
      endsAt: date(input.endsAt),
      tieBreakRules: input.tieBreakRules,
      gameSettings: input.gameSettings as Prisma.InputJsonValue | undefined,
    };
    const updated = await prisma.$transaction(async (tx) => {
      const u = await tx.competition.update({ where: { id }, data, include: competitionInclude });
      await audit.record(
        {
          actorType: AuditActorType.ADMIN,
          actorUserId: admin.id,
          action: 'admin.competition.update',
          targetType: 'competition',
          targetId: id,
          after: input as Prisma.InputJsonValue,
          client,
        },
        tx,
      );
      return u;
    });
    return updated;
  },

  // ---------------------------------------------------------------- lifecycle (R05.5)

  async transition(
    id: string,
    input: TransitionCompetitionInput,
    admin: AuthenticatedUser,
    client: ClientMeta,
  ) {
    const row = await competitions.getRowById(id);
    const from = row.status;
    const to = input.to;
    const allowed: Record<CompetitionStatus, CompetitionStatus[]> = {
      draft: [CompetitionStatus.OPEN, CompetitionStatus.VOIDED],
      open: [CompetitionStatus.ACTIVE, CompetitionStatus.VOIDED],
      active: [CompetitionStatus.COMPLETED, CompetitionStatus.VOIDED],
      completed: [],
      voided: [],
    };
    if (!allowed[from].includes(to)) {
      throw ApiError.conflict(
        ErrorCode.COMPETITION_INVALID_TRANSITION,
        `Cannot move a ${from} competition to ${to}.`,
      );
    }

    await prisma.$transaction(
      async (tx) => {
        if (to === CompetitionStatus.OPEN) await openCompetition(tx, row);
        else if (to === CompetitionStatus.ACTIVE)
          await activateCompetition(tx, row, input.allowPartialRosters ?? row.allowPartialRosters);
        else if (to === CompetitionStatus.COMPLETED) await completeCompetition(tx, row);
        else if (to === CompetitionStatus.VOIDED)
          await voidCompetition(tx, row, input.reason, admin.id);

        await tx.competitionStatusEvent.create({
          data: {
            competitionId: id,
            fromStatus: from,
            toStatus: to,
            actorType: AuditActorType.ADMIN,
            actorUserId: admin.id,
            reason: input.reason,
          },
        });
        await audit.record(
          {
            actorType: AuditActorType.ADMIN,
            actorUserId: admin.id,
            action: 'competition.status.change',
            targetType: 'competition',
            targetId: id,
            before: { status: from },
            after: { status: to },
            reason: input.reason,
            client,
          },
          tx,
        );
      },
      { timeout: 30_000 },
    );
    return competitions.getRowById(id);
  },

  /** Recomputes standings from completed matches and writes positions (used on completion and by M3 after each match). */
  async recomputeStandings(tx: Prisma.TransactionClient, competitionId: string) {
    return recomputeStandings(tx, competitionId);
  },
};

// ---------------------------------------------------------------- transition implementations

type TxC = Prisma.TransactionClient;

/** Draft → Open: enrol clubs, create the pool account. */
async function openCompetition(tx: TxC, row: CompetitionRow) {
  if (row.clubs.length === 0) {
    const clubs = await tx.club.findMany({
      where: { isActive: true },
      orderBy: { letter: 'asc' },
      take: row.maxClubs ?? undefined,
      select: { id: true },
    });
    if (clubs.length < 2)
      throw ApiError.conflict(
        ErrorCode.COMPETITION_NOT_READY,
        'At least two active clubs are required.',
      );
    await tx.competitionClub.createMany({
      data: clubs.map((c) => ({ competitionId: row.id, clubId: c.id })),
    });
  }
  await ledger.competitionPool(row.id, row.currency, tx);
  await tx.competition.update({
    where: { id: row.id },
    data: { status: CompetitionStatus.OPEN, entryOpensAt: row.entryOpensAt ?? new Date() },
  });
}

/** Open → Active: lock rosters, validate minimums, generate fixtures (R05.4, R04.1). */
async function activateCompetition(tx: TxC, row: CompetitionRow, allowPartial: boolean) {
  const counts = await tx.rosterMembership.groupBy({
    by: ['clubId'],
    where: { competitionId: row.id, status: RosterMembershipStatus.ACTIVE },
    _count: { _all: true },
  });
  const seatMap = new Map(counts.map((c) => [c.clubId, c._count._all]));
  const enrolled = row.clubs.filter((cc) => (seatMap.get(cc.clubId) ?? 0) > 0);
  const short = enrolled.filter((cc) => (seatMap.get(cc.clubId) ?? 0) < row.minRosterToStart);
  if (short.length && !allowPartial) {
    throw ApiError.conflict(
      ErrorCode.COMPETITION_NOT_READY,
      `${short.map((cc) => `Club ${cc.club.letter} (${seatMap.get(cc.clubId)}/${row.minRosterToStart})`).join(', ')} below the minimum roster. Pass allowPartialRosters to lock them in anyway.`,
    );
  }
  if (enrolled.length < 2)
    throw ApiError.conflict(
      ErrorCode.COMPETITION_NOT_READY,
      'At least two clubs with players are required to start.',
    );

  const engineClubs = enrolled.map((cc) => ({ clubId: cc.clubId, letter: cc.club.letter }));
  const now = new Date();
  const startsAt = row.startsAt && row.startsAt > now ? row.startsAt : now;
  let fixtures;
  let roundCount: number;
  let seeds = new Map<string, number>();

  if (row.format === CompetitionFormat.ROUND_ROBIN) {
    const legs = (row.legs === 2 ? 2 : 1) as 1 | 2;
    const full = roundRobinRoundCount(engineClubs.length, legs);
    roundCount = row.roundCount > 1 && row.roundCount < full ? row.roundCount : full;
    fixtures = generateRoundRobin(engineClubs, { legs, maxRounds: roundCount });
    engineClubs.forEach((c, i) => seeds.set(c.clubId, i + 1));
  } else {
    const result = generateKnockoutFirstRound(
      engineClubs,
      row.knockoutSeeding === 'random' ? 'random' : 'alphabetical',
    );
    fixtures = result.fixtures;
    seeds = result.seeds;
    roundCount = knockoutRoundCount(engineClubs.length);
  }

  await tx.match.deleteMany({ where: { competitionId: row.id, status: MatchStatus.SCHEDULED } });
  await tx.match.createMany({
    data: fixtures.map((f) => ({
      competitionId: row.id,
      round: f.round,
      sequence: f.sequence,
      homeClubId: f.homeClubId,
      awayClubId: f.awayClubId,
      scheduledAt: scheduleRound(startsAt, f.round, row.roundIntervalMinutes),
      // A knockout bye is decided immediately: the seeded club advances.
      ...(f.awayClubId === null && row.format === CompetitionFormat.KNOCKOUT
        ? { status: MatchStatus.COMPLETED, winnerClubId: f.homeClubId, completedAt: now }
        : {}),
    })),
  });

  for (const cc of row.clubs) {
    const participating = (seatMap.get(cc.clubId) ?? 0) > 0;
    await tx.competitionClub.update({
      where: { id: cc.id },
      data: { isParticipating: participating, seed: seeds.get(cc.clubId) ?? null },
    });
  }
  await tx.competition.update({
    where: { id: row.id },
    data: {
      status: CompetitionStatus.ACTIVE,
      rosterLockAt: row.rosterLockAt && row.rosterLockAt <= now ? row.rosterLockAt : now,
      startsAt,
      roundCount,
      allowPartialRosters: allowPartial,
    },
  });
}

/** Active → Completed: every fixture decided, standings final, champion marked (R03.8, R05.7). */
async function completeCompetition(tx: TxC, row: CompetitionRow) {
  const pending = await tx.match.count({
    where: {
      competitionId: row.id,
      status: { in: [MatchStatus.SCHEDULED, MatchStatus.LIVE, MatchStatus.DISPUTED] },
    },
  });
  if (pending > 0)
    throw ApiError.conflict(
      ErrorCode.COMPETITION_NOT_READY,
      `${pending} fixture(s) are not yet completed or voided.`,
    );

  const ranked = await recomputeStandings(tx, row.id);
  let winnerClubId: string | null = null;
  if (row.format === CompetitionFormat.KNOCKOUT) {
    const final = await tx.match.findFirst({
      where: { competitionId: row.id, status: MatchStatus.COMPLETED },
      orderBy: [{ round: 'desc' }, { sequence: 'asc' }],
    });
    winnerClubId = final?.winnerClubId ?? null;
  } else {
    winnerClubId = ranked[0]?.clubId ?? null;
  }
  await tx.competitionClub.updateMany({
    where: { competitionId: row.id },
    data: { isChampion: false },
  });
  if (winnerClubId)
    await tx.competitionClub.updateMany({
      where: { competitionId: row.id, clubId: winnerClubId },
      data: { isChampion: true },
    });
  await tx.competition.update({
    where: { id: row.id },
    data: {
      status: CompetitionStatus.COMPLETED,
      winnerClubId,
      endsAt: row.endsAt && row.endsAt <= new Date() ? row.endsAt : new Date(),
    },
  });
}

/** → Voided: every entry fee reversed to the wallet, one ledger transaction per original debit (R04.5). */
async function voidCompetition(tx: TxC, row: CompetitionRow, reason: string, adminId: string) {
  const memberships = await tx.rosterMembership.findMany({
    where: { competitionId: row.id, entryTransactionId: { not: null } },
    select: { entryTransactionId: true, userId: true },
  });
  for (const m of memberships) {
    await ledger.reverseEntryFee(tx, {
      originalTransactionId: m.entryTransactionId!,
      type: 'void_reversal',
      description: `Void reversal — ${row.name}`,
      initiatedById: adminId,
    });
  }
  await tx.match.updateMany({
    where: {
      competitionId: row.id,
      status: { in: [MatchStatus.SCHEDULED, MatchStatus.LIVE, MatchStatus.DISPUTED] },
    },
    data: { status: MatchStatus.VOIDED, voidReason: reason },
  });
  await tx.competition.update({
    where: { id: row.id },
    data: { status: CompetitionStatus.VOIDED, voidedAt: new Date(), voidReason: reason },
  });
}

async function recomputeStandings(tx: TxC, competitionId: string) {
  const comp = await tx.competition.findUniqueOrThrow({
    where: { id: competitionId },
    include: { clubs: { include: { club: { select: { letter: true } } } } },
  });
  const matches = await tx.match.findMany({
    where: { competitionId, status: MatchStatus.COMPLETED },
    select: {
      homeClubId: true,
      awayClubId: true,
      homeScore: true,
      awayScore: true,
      winnerClubId: true,
      completedAt: true,
    },
  });
  const best = await tx.playerScore.groupBy({
    by: ['clubId'],
    where: { match: { competitionId }, supersededById: null },
    _max: { score: true },
  });

  const participating = comp.clubs.filter((cc) => cc.isParticipating);
  const stats = computeStandingStats(
    participating.map((cc) => cc.clubId),
    matches,
  );
  const ranked = rankStandings({
    stats: [...stats.values()],
    matches,
    tieBreakRules: (comp.tieBreakRules as TieBreak[]) ?? ['total_points'],
    letters: new Map(comp.clubs.map((cc) => [cc.clubId, cc.club.letter])),
    highestIndividual: new Map(best.map((b) => [b.clubId, b._max.score ?? 0])),
  });

  for (const [i, s] of ranked.entries()) {
    await tx.competitionClub.updateMany({
      where: { competitionId, clubId: s.clubId },
      data: {
        played: s.played,
        won: s.won,
        drawn: s.drawn,
        lost: s.lost,
        scoreFor: s.scoreFor,
        scoreAgainst: s.scoreAgainst,
        points: s.points,
        form: s.form,
        position: i + 1,
      },
    });
  }
  await tx.competitionClub.updateMany({
    where: { competitionId, isParticipating: false },
    data: { position: null },
  });
  return ranked;
}

export { clubSummary, fixtureInclude };

/** Signed avatar URL helper reused by roster views. */
export async function avatarUrl(key: string | null): Promise<string | null> {
  return key ? storage.getUrl(key) : null;
}
