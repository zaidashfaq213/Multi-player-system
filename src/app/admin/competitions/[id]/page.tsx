import { notFound } from 'next/navigation';
import Link from 'next/link';
import { Badge } from '@/components/ui/badge';
import { Card, CardBody, CardHeader } from '@/components/ui/card';
import { Crest } from '@/components/ui/crest';
import { CompetitionStatusBadge, MatchStatusBadge } from '@/components/competitions/status-badge';
import { StandingsTable } from '@/components/competitions/standings-table';
import { FeeCard } from '@/components/competitions/fee-card';
import { CompetitionForm } from '@/components/admin/competition-form';
import {
  CompetitionControls,
  FixtureEditor,
  TransferForm,
} from '@/components/admin/competition-controls';
import { getCurrentAuth } from '@/server/auth/current-user';
import { competitions } from '@/server/competitions/service';
import { prisma } from '@/server/db/prisma';
import { ApiError } from '@/server/http/errors';
import { formatDate } from '@/lib/money';

/** R12.1–R12.4 (M2 scope): edit, transitions, seat grid, fixtures with manual adjustment, transfers, participants. */
export default async function AdminCompetitionPage({
  params,
}: PageProps<'/admin/competitions/[id]'>) {
  const [{ id }, auth] = await Promise.all([params, getCurrentAuth()]);
  let detail;
  try {
    detail = await competitions.detail(await competitions.getRowById(id), auth);
  } catch (err) {
    if (err instanceof ApiError && err.status === 404) notFound();
    throw err;
  }
  const events = await prisma.competitionStatusEvent.findMany({
    where: { competitionId: id },
    orderBy: { createdAt: 'asc' },
    include: { actorUser: { select: { username: true } } },
  });
  const members = await prisma.rosterMembership.findMany({
    where: { competitionId: id, status: 'active' },
    include: {
      user: { select: { id: true, username: true, email: true } },
      club: { select: { letter: true, badgeColor: true } },
      entryTransaction: { select: { txnNumber: true } },
    },
    orderBy: [{ club: { letter: 'asc' } }, { joinedAt: 'asc' }],
  });

  const locked: string[] = [];
  if (detail.seatsFilled > 0)
    locked.push('entryFeeMinor', 'platformFeeBps', 'prizePoolMinor', 'currency', 'rosterCapacity');
  if (detail.status !== 'draft') locked.push('format');
  if (detail.status === 'active')
    locked.push(
      'type',
      'entryOpensAt',
      'entryDeadlineAt',
      'rosterLockAt',
      'startsAt',
      'minRosterToStart',
      'roundCount',
      'legs',
      'knockoutSeeding',
    );
  const editable =
    detail.status === 'draft' || detail.status === 'open' || detail.status === 'active';

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <CompetitionStatusBadge status={detail.status} entryOpen={detail.entryOpen} />
            <span className="font-mono text-[11px] text-fg-muted">{detail.slug}</span>
          </div>
          <h1 className="mt-2 text-h1 font-bold">{detail.name}</h1>
          <p className="text-sm text-fg-muted">
            {detail.format.replace('_', ' ')} · {detail.clubsParticipating || detail.clubs.length}{' '}
            clubs · {detail.seatsFilled}/{detail.seatsTotal} seats ·{' '}
            <Link href={`/competitions/${detail.slug}`} className="text-accent underline">
              public page
            </Link>
          </p>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
        <div className="space-y-6">
          <CompetitionControls competition={detail} />

          <Card>
            <CardHeader
              eyebrow={`${detail.clubs.length} clubs`}
              title={detail.status === 'open' || detail.status === 'draft' ? 'Seats' : 'Standings'}
            />
            <CardBody className="p-0">
              <StandingsTable rows={detail.standings} showSeats capacity={detail.rosterCapacity} />
            </CardBody>
          </Card>

          <Card>
            <CardHeader eyebrow={`${detail.fixtures.length} fixtures`} title="Fixtures" />
            <CardBody className="p-0">
              {detail.fixtures.length === 0 ? (
                <p className="px-5 py-6 text-sm text-fg-muted">
                  Generated automatically when the competition is activated.
                </p>
              ) : (
                <ul className="divide-y divide-border">
                  {detail.fixtures.map((f) => (
                    <li key={f.id} className="flex items-center gap-3 px-5 py-2 text-sm">
                      <span className="label-caps w-10">
                        R{f.round}·{f.sequence}
                      </span>
                      <Crest letter={f.homeClub.letter} color={f.homeClub.badgeColor} size="sm" />
                      <span className="font-medium">{f.homeClub.name}</span>
                      <span className="mono-num text-fg-muted">
                        {f.status === 'completed' && f.awayClub
                          ? `${f.homeScore}–${f.awayScore}`
                          : 'vs'}
                      </span>
                      {f.awayClub ? (
                        <>
                          <span className="font-medium">{f.awayClub.name}</span>
                          <Crest
                            letter={f.awayClub.letter}
                            color={f.awayClub.badgeColor}
                            size="sm"
                          />
                        </>
                      ) : (
                        <span className="text-fg-muted">bye</span>
                      )}
                      <span className="ml-auto text-[12px] text-fg-muted">
                        {formatDate(f.scheduledAt)}
                      </span>
                      <MatchStatusBadge status={f.status} />
                      <FixtureEditor competition={detail} fixture={f} />
                    </li>
                  ))}
                </ul>
              )}
            </CardBody>
          </Card>

          <TransferForm competition={detail} />

          <Card>
            <CardHeader eyebrow={`${members.length} players`} title="Participants" />
            <CardBody className="p-0">
              {members.length === 0 ? (
                <p className="px-5 py-6 text-sm text-fg-muted">Nobody has entered yet.</p>
              ) : (
                <ul className="divide-y divide-border">
                  {members.map((m) => (
                    <li key={m.id} className="flex items-center gap-3 px-5 py-2 text-sm">
                      <Crest letter={m.club.letter} color={m.club.badgeColor} size="sm" />
                      <span className="font-medium">@{m.user.username}</span>
                      <span className="text-fg-muted">{m.user.email}</span>
                      {m.role === 'captain' ? <Badge tone="accent">Captain</Badge> : null}
                      <span className="mono-num ml-auto text-[11px] text-fg-muted">
                        {m.entryTransaction
                          ? `TXN·${String(m.entryTransaction.txnNumber).padStart(5, '0')}`
                          : 'free'}{' '}
                        · {m.user.id.slice(0, 8)}…
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </CardBody>
          </Card>
        </div>

        <div className="space-y-6">
          <FeeCard fees={detail.fees} currency={detail.currency} />
          <Card>
            <CardHeader eyebrow="Lifecycle" title="Status history" />
            <CardBody className="p-0">
              <ul className="divide-y divide-border">
                {events.map((e) => (
                  <li key={e.id} className="px-5 py-2 text-sm">
                    <p>
                      <span className="font-mono text-[12px]">
                        {e.fromStatus ?? '∅'} → {e.toStatus}
                      </span>{' '}
                      <span className="text-fg-muted">
                        by {e.actorUser?.username ?? e.actorType}
                      </span>
                    </p>
                    <p className="text-[12px] text-fg-muted">
                      {e.reason} · {formatDate(e.createdAt.toISOString())}
                    </p>
                  </li>
                ))}
              </ul>
            </CardBody>
          </Card>
          {editable ? (
            <Card>
              <CardHeader eyebrow="Configuration" title="Edit" />
              <CardBody>
                <CompetitionForm existing={detail} lockedFields={locked} />
              </CardBody>
            </Card>
          ) : null}
        </div>
      </div>
    </div>
  );
}
