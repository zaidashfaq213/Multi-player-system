import type { Metadata } from 'next';
import Link from 'next/link';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardBody, CardHeader } from '@/components/ui/card';
import { Crest } from '@/components/ui/crest';
import { Stat } from '@/components/ui/stat';
import { VerifyBanner } from '@/components/settings/verify-banner';
import { CompetitionCard } from '@/components/competitions/competition-card';
import { CompetitionStatusBadge } from '@/components/competitions/status-badge';
import { getCurrentUser } from '@/server/auth/current-user';
import { competitions } from '@/server/competitions/service';
import { entries } from '@/server/competitions/entries';
import { ledger } from '@/server/ledger/ledger';
import { formatMoney } from '@/lib/money';

export const metadata: Metadata = { title: 'Home' };

export default async function DashboardPage({ searchParams }: PageProps<'/dashboard'>) {
  const [user, params] = await Promise.all([getCurrentUser(), searchParams]);
  if (!user) return null;
  const [mine, wallet, lobby] = await Promise.all([
    entries.mine(user.id),
    ledger.walletSummary(user.id, 3),
    competitions.list({ page: 1, limit: 6 }),
  ]);
  const open = lobby.items.filter(
    (c) => c.status === 'open' && !mine.some((m) => m.competition.id === c.id),
  );
  const hour = new Date().getHours();
  const greeting = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="label-caps">{greeting}</p>
          <h1 className="mt-1 text-h1 font-bold">{user.displayName}</h1>
        </div>
        <Link href="/wallet" className="card px-4 py-2 text-right hover:border-accent">
          <p className="label-caps">Wallet</p>
          <p className="mono-num text-xl font-semibold text-accent">
            {formatMoney(wallet.balance.minor, wallet.currency)}
          </p>
        </Link>
      </div>

      {params.denied === 'admin' ? (
        <Badge tone="danger">Admin area requires a Platform Admin account</Badge>
      ) : null}
      {!user.emailVerified ? <VerifyBanner email={user.email ?? ''} /> : null}

      <div className="grid gap-4 sm:grid-cols-3">
        <Stat label="Total points" value={user.stats.totalPoints} />
        <Stat label="Matches played" value={user.stats.matchesPlayed} />
        <Stat label="Wins" value={user.stats.wins} accent />
      </div>

      <Card>
        <CardHeader
          eyebrow="Your clubs"
          title={
            mine.length
              ? `${mine.length} competition${mine.length === 1 ? '' : 's'} entered`
              : 'No club yet'
          }
          action={
            <Link href="/clubs">
              <Button size="sm" variant="secondary">
                Browse clubs
              </Button>
            </Link>
          }
        />
        <CardBody className="p-0">
          {mine.length === 0 ? (
            <p className="px-5 py-6 text-sm text-fg-muted">
              Pick a club in an open competition — ten seats per club, first come. You can leave for
              a full refund until roster lock.
            </p>
          ) : (
            <ul className="divide-y divide-border">
              {mine.map((m) => (
                <li key={m.entry.membershipId} className="flex items-center gap-4 px-5 py-3">
                  <Crest letter={m.entry.club.letter} color={m.entry.club.badgeColor} size="lg" />
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold">
                      {m.entry.club.name}{' '}
                      {m.entry.role === 'captain' ? <Badge tone="accent">Captain</Badge> : null}
                    </p>
                    <p className="text-[12px] text-fg-muted">
                      <Link
                        href={`/competitions/${m.competition.slug}`}
                        className="hover:underline"
                      >
                        {m.competition.name}
                      </Link>{' '}
                      · {m.entry.entryTransactionRef ?? 'free entry'}
                    </p>
                  </div>
                  <CompetitionStatusBadge status={m.competition.status} />
                </li>
              ))}
            </ul>
          )}
        </CardBody>
      </Card>

      {open.length ? (
        <section>
          <p className="label-caps mb-3">Open competitions</p>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {open.map((c) => (
              <CompetitionCard key={c.id} c={c} highlight />
            ))}
          </div>
        </section>
      ) : null}
    </div>
  );
}
