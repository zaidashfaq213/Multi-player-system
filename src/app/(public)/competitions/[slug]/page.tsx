import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { Badge } from '@/components/ui/badge';
import { Card, CardBody, CardHeader } from '@/components/ui/card';
import { CompetitionStatusBadge } from '@/components/competitions/status-badge';
import { StandingsTable } from '@/components/competitions/standings-table';
import { FixtureList } from '@/components/competitions/fixture-list';
import { FeeCard } from '@/components/competitions/fee-card';
import { EntryPanel } from '@/components/competitions/entry-panel';
import { getCurrentAuth, getCurrentUser } from '@/server/auth/current-user';
import { competitions } from '@/server/competitions/service';
import { ledger } from '@/server/ledger/ledger';
import { ApiError } from '@/server/http/errors';
import { formatDate } from '@/lib/money';

export async function generateMetadata({
  params,
}: PageProps<'/competitions/[slug]'>): Promise<Metadata> {
  const { slug } = await params;
  return { title: slug.replace(/-/g, ' ') };
}

const formatLabel: Record<string, string> = { round_robin: 'Round robin', knockout: 'Knockout' };

/** R05.2 / R05.3 — everything before entry; standings + fixtures once live. */
export default async function CompetitionPage({
  params,
  searchParams,
}: PageProps<'/competitions/[slug]'>) {
  const [{ slug }, sp, auth, user] = await Promise.all([
    params,
    searchParams,
    getCurrentAuth(),
    getCurrentUser(),
  ]);
  let detail;
  try {
    detail = await competitions.detail(await competitions.getRowBySlug(slug, auth), auth);
  } catch (err) {
    if (err instanceof ApiError && err.status === 404) notFound();
    throw err;
  }
  const wallet = user ? await ledger.walletSummary(user.id, 3) : null;
  const clubParam = typeof sp.club === 'string' ? sp.club.toLowerCase() : null;
  const preselect = clubParam
    ? detail.clubs.find((c) => c.letter.toLowerCase() === clubParam)?.id
    : undefined;

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <CompetitionStatusBadge status={detail.status} entryOpen={detail.entryOpen} />
            {detail.status === 'active' ? (
              <Badge tone="outline">{detail.roundCount} rounds</Badge>
            ) : null}
          </div>
          <h1 className="mt-2 text-h1 font-bold">{detail.name}</h1>
          <p className="mt-1 text-sm text-fg-muted">
            {formatLabel[detail.format]} · {detail.clubsParticipating || detail.clubs.length} clubs
            · {detail.seatsTotal} seats · entry{' '}
            {detail.entryFee.minor === '0'
              ? 'free'
              : `${formatMoneyShort(detail.entryFee.minor, detail.currency)}`}
          </p>
        </div>
        <div className="flex gap-6 text-right">
          <div>
            <p className="mono-num text-3xl font-semibold text-accent">
              {formatMoneyShort(detail.prizePool.minor, detail.currency)}
            </p>
            <p className="label-caps">Prize pool</p>
          </div>
          {detail.myEntry ? (
            <div>
              <p className="mono-num text-3xl font-semibold">
                {ordinal(
                  detail.standings.find((s) => s.club.id === detail.myEntry!.club.id)?.position,
                )}
              </p>
              <p className="label-caps">Your club</p>
            </div>
          ) : null}
        </div>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-[1.4fr_1fr]">
        <div className="space-y-6">
          <Card>
            <CardHeader
              eyebrow={
                detail.status === 'open'
                  ? 'Clubs · seats filling'
                  : `Table · ${detail.clubsParticipating} clubs`
              }
              title={detail.status === 'open' ? 'Who is in' : 'Standings'}
            />
            <CardBody className="p-0">
              <StandingsTable
                rows={detail.standings}
                highlightClubId={detail.myEntry?.club.id}
                showSeats={detail.status === 'open'}
                capacity={detail.rosterCapacity}
              />
            </CardBody>
          </Card>
          <Card>
            <CardHeader eyebrow="Schedule" title="Fixtures" />
            <CardBody>
              <FixtureList
                fixtures={detail.fixtures}
                emptyText={
                  detail.status === 'open'
                    ? `Fixtures are generated at roster lock${detail.rosterLockAt ? ` (${formatDate(detail.rosterLockAt)})` : ''}.`
                    : 'No fixtures.'
                }
              />
            </CardBody>
          </Card>
          {detail.rules || detail.description ? (
            <Card>
              <CardHeader eyebrow="Before you enter" title="Rules" />
              <CardBody className="space-y-3 text-sm text-fg-muted">
                {detail.description ? <p>{detail.description}</p> : null}
                {detail.rules ? <p className="whitespace-pre-line">{detail.rules}</p> : null}
                <p className="text-[12px]">
                  Tie-breaks: {detail.tieBreakRules.map((t) => t.replace(/_/g, ' ')).join(' → ')}.
                </p>
              </CardBody>
            </Card>
          ) : null}
        </div>
        <div className="space-y-6">
          <EntryPanel
            competition={detail}
            user={user}
            wallet={wallet}
            preselectClubId={preselect}
          />
          <FeeCard fees={detail.fees} currency={detail.currency} />
          <div className="card p-5 text-sm">
            <p className="label-caps">Key dates</p>
            <dl className="mt-2 space-y-1.5">
              {[
                ['Entry opens', detail.entryOpensAt],
                ['Entry deadline', detail.entryDeadlineAt],
                ['Roster lock', detail.rosterLockAt],
                ['Starts', detail.startsAt],
                ['Ends', detail.endsAt],
              ].map(([k, v]) => (
                <div key={k} className="flex justify-between">
                  <dt className="text-fg-muted">{k}</dt>
                  <dd className="mono-num">{formatDate(v as string | null)}</dd>
                </div>
              ))}
            </dl>
          </div>
        </div>
      </div>
    </div>
  );
}

function formatMoneyShort(minor: string, currency: string) {
  const n = Number(minor) / 100;
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency,
    maximumFractionDigits: Number.isInteger(n) ? 0 : 2,
  }).format(n);
}

function ordinal(n: number | null | undefined) {
  if (!n) return '—';
  const s = ['th', 'st', 'nd', 'rd'] as const;
  const v = n % 100;
  return `${n}${s[(v - 20) % 10] ?? s[v] ?? s[0]}`;
}
