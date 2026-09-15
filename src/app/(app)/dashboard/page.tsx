import type { Metadata } from 'next';
import Link from 'next/link';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardBody, CardHeader } from '@/components/ui/card';
import { Crest } from '@/components/ui/crest';
import { Stat } from '@/components/ui/stat';
import { VerifyBanner } from '@/components/settings/verify-banner';
import { getCurrentUser } from '@/server/auth/current-user';
import { listClubs } from '@/server/clubs/service';

export const metadata: Metadata = { title: 'Home' };

export default async function DashboardPage({ searchParams }: PageProps<'/dashboard'>) {
  const [user, clubs, params] = await Promise.all([getCurrentUser(), listClubs(), searchParams]);
  if (!user) return null;
  const hour = new Date().getHours();
  const greeting = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div>
        <p className="label-caps">{greeting}</p>
        <h1 className="mt-1 text-h1 font-bold">{user.displayName}</h1>
      </div>

      {params.denied === 'admin' ? (
        <Badge tone="danger">Admin area requires a Platform Admin account</Badge>
      ) : null}
      {!user.emailVerified ? <VerifyBanner email={user.email ?? ''} /> : null}

      <div className="grid gap-4 sm:grid-cols-3">
        <Stat label="Club points" value={user.stats.totalPoints} />
        <Stat label="Matches played" value={user.stats.matchesPlayed} />
        <Stat label="Wins" value={user.stats.wins} accent />
      </div>

      <div className="grid gap-4 lg:grid-cols-[1.2fr_1fr]">
        <Card>
          <CardHeader
            eyebrow="Your club"
            title={user.currentClub ? user.currentClub.name : 'No club yet'}
            action={user.currentClub ? <Badge tone="accent">Member</Badge> : <Badge>Open</Badge>}
          />
          <CardBody>
            {user.currentClub ? (
              <div className="flex items-center gap-4">
                <Crest letter={user.currentClub.letter} size="xl" />
                <div>
                  <p className="font-semibold">{user.currentClub.name}</p>
                  <p className="text-sm text-fg-muted">{user.currentClub.competitionName}</p>
                </div>
              </div>
            ) : (
              <>
                <p className="text-sm text-fg-muted">
                  Club rosters open with the first competition. Browse the 26 clubs now and be ready
                  to claim a seat — ten per club, first come.
                </p>
                <div className="mt-4 flex flex-wrap gap-1.5">
                  {clubs.slice(0, 13).map((c) => (
                    <Crest key={c.id} letter={c.letter} color={c.badgeColor} size="sm" />
                  ))}
                  <span className="mono-num self-center px-1 text-[11px] text-fg-subtle">+13</span>
                </div>
                <Link href="/clubs" className="mt-4 inline-block">
                  <Button variant="secondary" size="sm">
                    Browse clubs
                  </Button>
                </Link>
              </>
            )}
          </CardBody>
        </Card>

        <Card>
          <CardHeader eyebrow="Competitions" title="Nothing live yet" />
          <CardBody>
            <ul className="space-y-3 text-sm">
              <li className="flex items-center justify-between rounded-md border border-border px-3 py-2">
                <div>
                  <p className="font-semibold">Practice Ladder</p>
                  <p className="text-[12px] text-fg-muted">
                    Unranked · free · opens in Milestone 3
                  </p>
                </div>
                <span className="font-mono text-accent">Free</span>
              </li>
              <li className="flex items-center justify-between rounded-md border border-border px-3 py-2">
                <div>
                  <p className="font-semibold">Season 01 Main</p>
                  <p className="text-[12px] text-fg-muted">
                    Round robin · 26 clubs · opens in Milestone 2
                  </p>
                </div>
                <Badge>Scheduled</Badge>
              </li>
            </ul>
          </CardBody>
        </Card>
      </div>
    </div>
  );
}
