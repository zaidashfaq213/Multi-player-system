import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Crest } from '@/components/ui/crest';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Avatar } from '@/components/ui/avatar';
import { Card, CardBody, CardHeader } from '@/components/ui/card';
import { RosterPanel } from '@/components/clubs/roster-panel';
import { getCurrentAuth } from '@/server/auth/current-user';
import { clubs } from '@/server/clubs/service';
import { ApiError } from '@/server/http/errors';
import { UserRole } from '@/shared/enums';
import { formatDate } from '@/lib/money';

/** R03.5 / R04.2 — club profile: crest, standing, 10 roster slots, history, all-time wins. */
export default async function ClubDetailPage({ params }: PageProps<'/clubs/[letter]'>) {
  const [{ letter }, auth] = await Promise.all([params, getCurrentAuth()]);
  let club;
  try {
    club = await clubs.detail(letter, auth);
  } catch (err) {
    if (err instanceof ApiError && err.status === 404) notFound();
    throw err;
  }
  const isCaptain = !!auth && club.captain?.id === auth.id;
  const full = club.seatsFilled >= club.seatCapacity;
  const ctx = club.contextCompetition;

  return (
    <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6">
      <div className="flex flex-wrap items-start justify-between gap-6">
        <div className="flex items-center gap-5">
          <Crest letter={club.letter} color={club.badgeColor} size="xl" />
          <div>
            <div className="flex items-center gap-2">
              <p className="label-caps">Club profile</p>
              {club.isChampion ? <Badge tone="accent">Champion</Badge> : null}
            </div>
            <h1 className="text-h1 font-bold">{club.name}</h1>
            <p className="mt-1 max-w-lg text-fg-muted">
              {club.description ?? 'No description yet — the captain can add one.'}
            </p>
            {club.captain ? (
              <p className="mt-2 flex items-center gap-2 text-sm">
                <Avatar
                  name={club.captain.displayName}
                  src={club.captain.avatarThumbUrl}
                  size="sm"
                />
                <span className="text-fg-muted">Captain</span>{' '}
                <Link
                  href={`/players/${club.captain.username}`}
                  className="font-medium hover:underline"
                >
                  {club.captain.displayName}
                </Link>
              </p>
            ) : (
              <p className="mt-2 text-[12px] text-fg-subtle">Captain not yet assigned.</p>
            )}
          </div>
        </div>
        {ctx && ctx.status === 'open' ? (
          <Link href={`/competitions/${ctx.slug}?club=${club.letter.toLowerCase()}`}>
            <Button disabled={full} size="lg">
              {full ? 'Club full' : `Join ${club.name}`}
            </Button>
          </Link>
        ) : null}
      </div>

      <div className="mt-8 grid gap-4 sm:grid-cols-4">
        {[
          ['Season position', club.position ? `${club.position}` : '—'],
          ['Points', `${club.points}`],
          ['All-time wins', `${club.allTimeWins}`],
          ['Championships', `${club.allTimeChampionships}`],
        ].map(([k, v]) => (
          <div key={k} className="card px-5 py-4">
            <p className="label-caps">{k}</p>
            <p className="mt-2 mono-num text-3xl font-semibold">{v}</p>
          </div>
        ))}
      </div>

      <Card className="mt-6">
        <CardHeader
          eyebrow={ctx ? `Roster · ${ctx.name}` : 'Roster'}
          title={`${club.seatsFilled} of ${club.seatCapacity} seats filled`}
          action={
            <Badge tone={club.rosterLocked ? 'neutral' : full ? 'danger' : 'success'}>
              {club.rosterLocked ? 'Locked' : full ? 'Full' : 'Open'}
            </Badge>
          }
        />
        <CardBody>
          <RosterPanel
            club={club}
            viewerId={auth?.id ?? null}
            viewerIsCaptain={isCaptain}
            viewerIsAdmin={auth?.role === UserRole.PLATFORM_ADMIN}
          />
          {isCaptain && !club.rosterLocked ? (
            <p className="mt-3 text-[12px] text-fg-muted">
              As captain you can remove players until roster lock; their entry fee is refunded
              automatically.
            </p>
          ) : null}
        </CardBody>
      </Card>

      <Card className="mt-6">
        <CardHeader eyebrow="History" title="Competition record" />
        <CardBody className="p-0">
          {club.history.length === 0 ? (
            <p className="px-5 py-6 text-sm text-fg-muted">No completed competitions yet.</p>
          ) : (
            <ul className="divide-y divide-border">
              {club.history.map((h) => (
                <li
                  key={h.competitionId}
                  className="flex items-center justify-between px-5 py-3 text-sm"
                >
                  <div>
                    <Link
                      href={`/competitions/${h.competitionSlug}`}
                      className="font-medium hover:underline"
                    >
                      {h.competitionName}
                    </Link>
                    <p className="text-[12px] text-fg-muted">{formatDate(h.completedAt, false)}</p>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="mono-num text-fg-muted">
                      {h.position ? `#${h.position}` : '—'} · {h.points} pts
                    </span>
                    {h.isChampion ? <Badge tone="accent">Champion</Badge> : null}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </CardBody>
      </Card>
    </div>
  );
}
