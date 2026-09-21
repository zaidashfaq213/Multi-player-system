import 'server-only';
import { prisma, type Prisma } from '@/server/db/prisma';
import { ApiError, ErrorCode } from '@/server/http/errors';
import { audit } from '@/server/audit/audit';
import type { AuthenticatedUser, ClientMeta } from '@/server/http/context';
import { ledger } from '@/server/ledger/ledger';
import {
  AuditActorType,
  LedgerEntryDirection,
  MatchStatus,
  RosterMembershipStatus,
  RosterRole,
} from '@/shared/enums';
import type { JoinCompetitionResponse, MyEntry } from '@/shared/api';
import { clubSummary, competitions, isEntryOpen, isRosterLocked } from './service';

type Tx = Prisma.TransactionClient;

const txnRef = (n: number | null | undefined) =>
  n == null ? null : `TXN·${String(n).padStart(5, '0')}`;

/**
 * Locks the competition_clubs row and returns the number of active seats. Concurrent joins
 * to the same club serialise on this lock, so the 11th join always sees 10 (R03.3).
 */
async function lockSeats(
  tx: Tx,
  competitionId: string,
  clubId: string,
): Promise<{ competitionClubId: string; filled: number }> {
  const rows = await tx.$queryRaw<{ id: string }[]>`
    SELECT "id" FROM "competition_clubs" WHERE "competition_id" = ${competitionId}::uuid AND "club_id" = ${clubId}::uuid FOR UPDATE`;
  const cc = rows[0];
  if (!cc)
    throw ApiError.badRequest(
      ErrorCode.CLUB_NOT_FOUND,
      'This club is not part of the competition.',
    );
  const filled = await tx.rosterMembership.count({
    where: { competitionId, clubId, status: RosterMembershipStatus.ACTIVE },
  });
  return { competitionClubId: cc.id, filled };
}

async function toMyEntry(
  m: Prisma.RosterMembershipGetPayload<{
    include: { club: true; entryTransaction: { select: { txnNumber: true } } };
  }>,
  locked: boolean,
): Promise<MyEntry> {
  return {
    membershipId: m.id,
    club: clubSummary(m.club),
    role: m.role,
    joinedAt: m.joinedAt.toISOString(),
    entryTransactionRef: txnRef(m.entryTransaction?.txnNumber),
    canLeave: !locked,
  };
}

const membershipInclude = {
  club: true,
  entryTransaction: { select: { txnNumber: true } },
} satisfies Prisma.RosterMembershipInclude;

export const entries = {
  /**
   * R03.6 — select club → confirm fee → atomic debit → seat. One club per competition
   * (partial unique index + explicit check). Idempotent when the client supplies a key (R09.4).
   */
  async join(
    slug: string,
    user: AuthenticatedUser,
    input: { clubId: string; idempotencyKey?: string },
    client: ClientMeta,
  ): Promise<JoinCompetitionResponse> {
    const comp = await competitions.getRowBySlug(slug, user);
    if (!isEntryOpen(comp)) {
      throw ApiError.conflict(
        isRosterLocked(comp)
          ? ErrorCode.COMPETITION_ROSTER_LOCKED
          : ErrorCode.COMPETITION_ENTRY_CLOSED,
        'Entry to this competition is closed.',
      );
    }
    const club = await prisma.club.findUnique({ where: { id: input.clubId } });
    if (!club) throw ApiError.notFound(ErrorCode.CLUB_NOT_FOUND, 'Club not found.');
    if (!club.isActive)
      throw ApiError.conflict(ErrorCode.CLUB_INACTIVE, 'This club is not accepting players.');

    // Idempotent replay: same key → same result, no second debit.
    const idempotencyKey = input.idempotencyKey
      ? `join:${user.id}:${input.idempotencyKey}`
      : undefined;
    if (idempotencyKey) {
      const existingTxn = await ledger.findByIdempotencyKey(idempotencyKey);
      if (existingTxn) {
        const existing = await prisma.rosterMembership.findFirst({
          where: { entryTransactionId: existingTxn.id },
          include: membershipInclude,
        });
        if (existing)
          return {
            entry: await toMyEntry(existing, isRosterLocked(comp)),
            transaction: null,
            wallet: await ledger.walletSummary(user.id),
          };
      }
    }

    const fee = comp.entryFeeMinor;
    const result = await prisma
      .$transaction(async (tx) => {
        const already = await tx.rosterMembership.findFirst({
          where: { competitionId: comp.id, userId: user.id, status: RosterMembershipStatus.ACTIVE },
          select: { id: true },
        });
        if (already)
          throw ApiError.conflict(
            ErrorCode.COMPETITION_ALREADY_ENTERED,
            'You are already in a club for this competition.',
          );

        const { filled } = await lockSeats(tx, comp.id, club.id);
        if (filled >= comp.rosterCapacity)
          throw ApiError.conflict(
            ErrorCode.CLUB_FULL,
            `Club ${club.letter} is full (${filled}/${comp.rosterCapacity}).`,
          );

        const txn =
          fee > 0n
            ? await ledger.chargeEntryFee(tx, {
                userId: user.id,
                competitionId: comp.id,
                amountMinor: fee,
                currency: comp.currency,
                idempotencyKey,
                description: `Entry — ${comp.name} (Club ${club.letter})`,
              })
            : null;

        const membership = await tx.rosterMembership.create({
          data: {
            competitionId: comp.id,
            clubId: club.id,
            userId: user.id,
            role: club.captainId === user.id ? RosterRole.CAPTAIN : RosterRole.PLAYER,
            entryTransactionId: txn?.id ?? null,
          },
          include: membershipInclude,
        });
        await audit.record(
          {
            actorType: AuditActorType.USER,
            actorUserId: user.id,
            action: 'competition.entry.join',
            targetType: 'competition',
            targetId: comp.id,
            after: { clubId: club.id, feeMinor: fee.toString(), transactionId: txn?.id ?? null },
            client,
          },
          tx,
        );
        return { membership, txn };
      })
      .catch((err: unknown) => {
        const e = err as { code?: string };
        if (e?.code === 'P2002')
          throw ApiError.conflict(
            ErrorCode.COMPETITION_ALREADY_ENTERED,
            'You are already in a club for this competition.',
          );
        throw err;
      });

    return {
      entry: await toMyEntry(result.membership, false),
      transaction: result.txn
        ? ledger.toItem(result.txn, LedgerEntryDirection.DEBIT, result.txn.amountMinor)
        : null,
      wallet: await ledger.walletSummary(user.id),
    };
  },

  /** R04.4 — leave before roster lock; the entry fee is reversed with a linked TXN. */
  async leave(
    slug: string,
    user: AuthenticatedUser,
    reason: string | undefined,
    client: ClientMeta,
  ): Promise<{ refunded: boolean }> {
    const comp = await competitions.getRowBySlug(slug, user);
    if (isRosterLocked(comp))
      throw ApiError.conflict(
        ErrorCode.COMPETITION_ROSTER_LOCKED,
        'The roster is locked — you can no longer leave this competition.',
      );
    return prisma.$transaction(async (tx) => {
      const m = await tx.rosterMembership.findFirst({
        where: { competitionId: comp.id, userId: user.id, status: RosterMembershipStatus.ACTIVE },
      });
      if (!m)
        throw ApiError.notFound(
          ErrorCode.COMPETITION_NOT_ENTERED,
          'You have not entered this competition.',
        );
      let refunded = false;
      if (m.entryTransactionId) {
        await ledger.reverseEntryFee(tx, {
          originalTransactionId: m.entryTransactionId,
          type: 'refund',
          description: `Refund — left ${comp.name}`,
          initiatedById: user.id,
        });
        refunded = true;
      }
      await tx.rosterMembership.update({
        where: { id: m.id },
        data: {
          status: RosterMembershipStatus.LEFT,
          leftAt: new Date(),
          leaveReason: reason ?? null,
        },
      });
      await audit.record(
        {
          actorType: AuditActorType.USER,
          actorUserId: user.id,
          action: 'competition.entry.leave',
          targetType: 'competition',
          targetId: comp.id,
          after: { clubId: m.clubId, refunded },
          reason,
          client,
        },
        tx,
      );
      return { refunded };
    });
  },

  /** Captain (R03 captain features) or Platform Admin removes a player from the club before lock; fee refunded. */
  async removeMember(
    clubId: string,
    competitionId: string,
    targetUserId: string,
    actor: AuthenticatedUser,
    reason: string,
    client: ClientMeta,
  ): Promise<{ refunded: boolean }> {
    const comp = await competitions.getRowById(competitionId);
    const club = await prisma.club.findUnique({ where: { id: clubId } });
    if (!club) throw ApiError.notFound(ErrorCode.CLUB_NOT_FOUND, 'Club not found.');
    const isAdmin = actor.role === 'platform_admin';
    if (!isAdmin && club.captainId !== actor.id)
      throw ApiError.forbidden(
        ErrorCode.CLUB_NOT_CAPTAIN,
        'Only the club captain can manage this roster.',
      );
    if (isRosterLocked(comp))
      throw ApiError.conflict(ErrorCode.COMPETITION_ROSTER_LOCKED, 'The roster is locked.');
    if (targetUserId === actor.id && !isAdmin)
      throw ApiError.conflict(ErrorCode.COMPETITION_NOT_ENTERED, 'Use "leave" to remove yourself.');

    return prisma.$transaction(async (tx) => {
      const m = await tx.rosterMembership.findFirst({
        where: {
          competitionId,
          clubId,
          userId: targetUserId,
          status: RosterMembershipStatus.ACTIVE,
        },
      });
      if (!m)
        throw ApiError.notFound(
          ErrorCode.COMPETITION_NOT_ENTERED,
          'That player is not on this roster.',
        );
      let refunded = false;
      if (m.entryTransactionId) {
        await ledger.reverseEntryFee(tx, {
          originalTransactionId: m.entryTransactionId,
          type: 'refund',
          description: `Refund — removed from Club ${club.letter} (${comp.name})`,
          initiatedById: actor.id,
        });
        refunded = true;
      }
      await tx.rosterMembership.update({
        where: { id: m.id },
        data: { status: RosterMembershipStatus.REMOVED, leftAt: new Date(), leaveReason: reason },
      });
      await audit.record(
        {
          actorType: isAdmin ? AuditActorType.ADMIN : AuditActorType.USER,
          actorUserId: actor.id,
          action: 'club.roster.remove',
          targetType: 'user',
          targetId: targetUserId,
          after: { competitionId, clubId, refunded },
          reason,
          client,
        },
        tx,
      );
      return { refunded };
    });
  },

  /** R04.3 — Platform Admin moves a player between clubs before lock. Wallet untouched. */
  async transfer(
    competitionId: string,
    input: { userId: string; toClubId: string; reason: string },
    admin: AuthenticatedUser,
    client: ClientMeta,
  ) {
    const comp = await competitions.getRowById(competitionId);
    if (isRosterLocked(comp))
      throw ApiError.conflict(
        ErrorCode.COMPETITION_ROSTER_LOCKED,
        'The roster is locked — transfers are no longer possible.',
      );
    const toClub = await prisma.club.findUnique({ where: { id: input.toClubId } });
    if (!toClub || !toClub.isActive)
      throw ApiError.notFound(ErrorCode.CLUB_NOT_FOUND, 'Destination club not found.');

    return prisma.$transaction(async (tx) => {
      const current = await tx.rosterMembership.findFirst({
        where: { competitionId, userId: input.userId, status: RosterMembershipStatus.ACTIVE },
        include: { club: true },
      });
      if (!current)
        throw ApiError.notFound(
          ErrorCode.COMPETITION_NOT_ENTERED,
          'That player has not entered this competition.',
        );
      if (current.clubId === toClub.id)
        throw ApiError.conflict(
          ErrorCode.COMPETITION_ALREADY_ENTERED,
          'Player is already in that club.',
        );

      const { filled } = await lockSeats(tx, competitionId, toClub.id);
      if (filled >= comp.rosterCapacity)
        throw ApiError.conflict(ErrorCode.CLUB_FULL, `Club ${toClub.letter} is full.`);

      await tx.rosterMembership.update({
        where: { id: current.id },
        data: {
          status: RosterMembershipStatus.TRANSFERRED,
          leftAt: new Date(),
          leaveReason: `transfer → Club ${toClub.letter}`,
        },
      });
      const created = await tx.rosterMembership.create({
        data: {
          competitionId,
          clubId: toClub.id,
          userId: input.userId,
          role: toClub.captainId === input.userId ? RosterRole.CAPTAIN : RosterRole.PLAYER,
          entryTransactionId: current.entryTransactionId,
        },
        include: membershipInclude,
      });
      await audit.record(
        {
          actorType: AuditActorType.ADMIN,
          actorUserId: admin.id,
          action: 'admin.roster.transfer',
          targetType: 'user',
          targetId: input.userId,
          before: { clubId: current.clubId, letter: current.club.letter },
          after: { clubId: toClub.id, letter: toClub.letter, competitionId },
          reason: input.reason,
          client,
        },
        tx,
      );
      return toMyEntry(created, false);
    });
  },

  /** Player's own entries across competitions (dashboard "my competitions"). */
  async mine(userId: string) {
    const rows = await prisma.rosterMembership.findMany({
      where: { userId, status: RosterMembershipStatus.ACTIVE },
      include: {
        club: true,
        entryTransaction: { select: { txnNumber: true } },
        competition: {
          select: {
            id: true,
            slug: true,
            name: true,
            status: true,
            format: true,
            startsAt: true,
            rosterLockAt: true,
            roundCount: true,
          },
        },
      },
      orderBy: { joinedAt: 'desc' },
    });
    return Promise.all(
      rows.map(async (m) => ({
        competition: {
          ...m.competition,
          startsAt: m.competition.startsAt?.toISOString() ?? null,
          rosterLockAt: m.competition.rosterLockAt?.toISOString() ?? null,
        },
        entry: await toMyEntry(m, isRosterLocked(m.competition)),
      })),
    );
  },

  /** R05.4 — admin adjusts a fixture (time / clubs) while it is still scheduled. */
  async updateFixture(
    competitionId: string,
    matchId: string,
    input: { scheduledAt?: string | null; homeClubId?: string; awayClubId?: string | null },
    admin: AuthenticatedUser,
    client: ClientMeta,
  ) {
    const match = await prisma.match.findFirst({ where: { id: matchId, competitionId } });
    if (!match) throw ApiError.notFound(ErrorCode.FIXTURE_NOT_FOUND, 'Fixture not found.');
    if (match.status !== MatchStatus.SCHEDULED)
      throw ApiError.conflict(
        ErrorCode.FIXTURE_NOT_EDITABLE,
        'Only scheduled fixtures can be edited.',
      );
    const home = input.homeClubId ?? match.homeClubId;
    const away = input.awayClubId === undefined ? match.awayClubId : input.awayClubId;
    if (away && home === away)
      throw ApiError.badRequest(ErrorCode.VALIDATION_FAILED, 'A club cannot play itself.', {
        awayClubId: ['must differ from homeClubId'],
      });
    for (const clubId of [home, away].filter(Boolean) as string[]) {
      const cc = await prisma.competitionClub.findUnique({
        where: { competitionId_clubId: { competitionId, clubId } },
      });
      if (!cc)
        throw ApiError.badRequest(ErrorCode.CLUB_NOT_FOUND, 'Club is not in this competition.');
    }
    return prisma.$transaction(async (tx) => {
      const updated = await tx.match.update({
        where: { id: matchId },
        data: {
          homeClubId: home,
          awayClubId: away,
          scheduledAt:
            input.scheduledAt === undefined
              ? undefined
              : input.scheduledAt
                ? new Date(input.scheduledAt)
                : null,
        },
      });
      await audit.record(
        {
          actorType: AuditActorType.ADMIN,
          actorUserId: admin.id,
          action: 'admin.fixture.update',
          targetType: 'match',
          targetId: matchId,
          before: {
            homeClubId: match.homeClubId,
            awayClubId: match.awayClubId,
            scheduledAt: match.scheduledAt?.toISOString() ?? null,
          },
          after: input as Prisma.InputJsonValue,
          client,
        },
        tx,
      );
      return updated;
    });
  },
};
