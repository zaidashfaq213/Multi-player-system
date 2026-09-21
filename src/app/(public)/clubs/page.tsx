import type { Metadata } from 'next';
import Link from 'next/link';
import { Crest } from '@/components/ui/crest';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { clubs } from '@/server/clubs/service';

export const metadata: Metadata = { title: 'Clubs' };

/** R03.4 — crest, name, current season position, points, seat availability, champion badge; alphabetical; filter by seats. */
export default async function ClubsPage({ searchParams }: PageProps<'/clubs'>) {
  const sp = await searchParams;
  const availableOnly = sp.available === '1';
  const list = await clubs.list({ availableOnly });
  const ctx = list[0]?.contextCompetition ?? null;

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="label-caps">Choose your club</p>
          <h1 className="mt-2 text-h1 font-bold">26 clubs, A to Z</h1>
          <p className="mt-2 max-w-xl text-fg-muted">
            {ctx ? (
              <>
                Seats and points shown for{' '}
                <Link href={`/competitions/${ctx.slug}`} className="text-accent underline">
                  {ctx.name}
                </Link>
                . Ten seats each; seats lock once the season starts.
              </>
            ) : (
              'Ten seats each. Seats open when a competition is published.'
            )}
          </p>
        </div>
        <div className="flex gap-2">
          <Link href="/clubs">
            <Button size="sm" variant={availableOnly ? 'ghost' : 'secondary'}>
              All clubs
            </Button>
          </Link>
          <Link href="/clubs?available=1">
            <Button size="sm" variant={availableOnly ? 'secondary' : 'ghost'}>
              Seats available
            </Button>
          </Link>
        </div>
      </div>

      <ul className="mt-8 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {list.map((c) => {
          const full = c.seatsFilled >= c.seatCapacity;
          const pct = Math.round((c.seatsFilled / c.seatCapacity) * 100);
          return (
            <li key={c.id}>
              <Link
                href={`/clubs/${c.letter.toLowerCase()}`}
                className="card flex items-center gap-4 p-4 transition-colors hover:border-accent"
              >
                <Crest letter={c.letter} color={c.badgeColor} size="xl" />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <p className="truncate font-semibold">{c.name}</p>
                    {c.isChampion ? <Badge tone="accent">Champion</Badge> : null}
                  </div>
                  <p className="mono-num text-[12px] text-fg-muted">
                    {c.position
                      ? `${c.position}${c.position === 1 ? 'st' : c.position === 2 ? 'nd' : c.position === 3 ? 'rd' : 'th'} · `
                      : ''}
                    {c.points} pts · {c.played} played
                  </p>
                  <div className="mt-2 flex items-center gap-2">
                    <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-surface-3">
                      <div
                        className={`h-full ${full ? 'bg-danger' : pct >= 80 ? 'bg-accent' : 'bg-success'}`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                    <span className="mono-num text-[11px] text-fg-muted">
                      {c.seatsFilled}/{c.seatCapacity}
                    </span>
                  </div>
                </div>
                <Badge tone={full ? 'danger' : pct >= 80 ? 'accent' : 'success'}>
                  {full
                    ? 'Full'
                    : `${c.seatCapacity - c.seatsFilled} seat${c.seatCapacity - c.seatsFilled === 1 ? '' : 's'}`}
                </Badge>
              </Link>
            </li>
          );
        })}
      </ul>
      {list.length === 0 ? (
        <p className="mt-8 text-fg-muted">Every club is full for this competition.</p>
      ) : null}
    </div>
  );
}
