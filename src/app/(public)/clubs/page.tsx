import type { Metadata } from 'next';
import Link from 'next/link';
import { Crest } from '@/components/ui/crest';
import { Badge } from '@/components/ui/badge';
import { listClubs } from '@/server/clubs/service';
import { DEFAULT_ROSTER_CAPACITY } from '@/shared/constants';

export const metadata: Metadata = { title: 'Clubs' };

/** R03.4 — public club browser. Seat counts and standings connect in M2. */
export default async function ClubsPage() {
  const clubs = await listClubs();
  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
      <p className="label-caps">Choose your club</p>
      <h1 className="mt-2 text-h1 font-bold">26 clubs, A to Z</h1>
      <p className="mt-2 max-w-xl text-fg-muted">
        Ten seats each. Seats lock once the season starts. Every player&apos;s score counts toward
        the club total.
      </p>
      <ul className="mt-8 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
        {clubs.map((c) => (
          <li key={c.id}>
            <Link
              href={`/clubs/${c.letter.toLowerCase()}`}
              className="card flex items-center gap-4 p-4 transition-colors hover:border-accent"
            >
              <Crest letter={c.letter} color={c.badgeColor} size="xl" />
              <div className="min-w-0">
                <p className="truncate font-semibold">{c.name}</p>
                <p className="mono-num text-[12px] text-fg-muted">
                  0 / {DEFAULT_ROSTER_CAPACITY} seats
                </p>
                <Badge tone="success" className="mt-2">
                  Open
                </Badge>
              </div>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
