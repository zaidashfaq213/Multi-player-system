import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Crest } from '@/components/ui/crest';
import { listClubs } from '@/server/clubs/service';
import { DEFAULT_ROSTER_CAPACITY, INITIAL_CLUB_COUNT } from '@/shared/constants';

const steps = [
  { n: '01', title: 'Join a club', body: 'Choose A to Z. Ten seats, first come.' },
  {
    n: '02',
    title: 'Practice free',
    body: 'Learn the game before any competition asks for a fee.',
  },
  { n: '03', title: 'Play rounds', body: 'Your score feeds the club total live.' },
  { n: '04', title: 'Win the pool', body: "Top club's ten players split the prize." },
];

export default async function LandingPage() {
  const clubs = await listClubs();
  const seats = INITIAL_CLUB_COUNT * DEFAULT_ROSTER_CAPACITY;

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 lg:py-16">
      <div className="grid gap-12 lg:grid-cols-[1.1fr_1fr] lg:gap-16">
        {/* Hero */}
        <section>
          <Badge tone="live" className="mb-5">
            <span className="live-dot inline-block h-1.5 w-1.5 rounded-full bg-white" />
            Season 01 · Founding clubs forming
          </Badge>
          <h1 className="text-display font-bold uppercase text-fg">
            Pick a club.
            <br />
            Play for it.
          </h1>
          <p className="mt-5 max-w-md text-base text-fg-muted">
            Twenty-six clubs. Ten players each. Every round your score feeds your club&apos;s total.
            One table decides the season.
          </p>
          <div className="mt-7 flex flex-wrap gap-3">
            <Link href="/register">
              <Button size="lg">
                Join the league <ArrowRight className="h-4 w-4" />
              </Button>
            </Link>
            <Link href="/rules">
              <Button size="lg" variant="secondary">
                How it works
              </Button>
            </Link>
          </div>

          <dl className="mt-10 grid grid-cols-3 gap-4 border-t border-border pt-6">
            <div>
              <dt className="label-caps">Clubs</dt>
              <dd className="mt-1 mono-num text-3xl font-semibold">{clubs.length}</dd>
            </div>
            <div>
              <dt className="label-caps">Seats total</dt>
              <dd className="mt-1 mono-num text-3xl font-semibold">{seats}</dd>
            </div>
            <div>
              <dt className="label-caps">Entry</dt>
              <dd className="mt-1 mono-num text-3xl font-semibold text-accent">Free</dd>
            </div>
          </dl>

          <p className="label-caps mt-10 mb-4">How a season runs</p>
          <ol className="grid gap-4 sm:grid-cols-4">
            {steps.map((s) => (
              <li key={s.n} className="border-l-2 border-accent pl-3">
                <p className="font-mono text-[11px] text-accent">{s.n}</p>
                <p className="mt-1 text-sm font-semibold">{s.title}</p>
                <p className="mt-1 text-[13px] text-fg-muted">{s.body}</p>
              </li>
            ))}
          </ol>
        </section>

        {/* Club grid */}
        <section className="card p-5">
          <div className="mb-4 flex items-center justify-between">
            <p className="label-caps">The 26 clubs · A – Z</p>
            <Badge tone="accent">{DEFAULT_ROSTER_CAPACITY} seats each</Badge>
          </div>
          <ul className="grid grid-cols-4 gap-2 sm:grid-cols-6 lg:grid-cols-5 xl:grid-cols-6">
            {clubs.map((c) => (
              <li key={c.id}>
                <Link
                  href={`/clubs/${c.letter.toLowerCase()}`}
                  className="flex flex-col items-center gap-2 rounded-md border border-border bg-surface-2 p-3 transition-colors hover:border-accent"
                >
                  <Crest letter={c.letter} color={c.badgeColor} size="lg" />
                  <span className="mono-num text-[11px] text-fg-muted">
                    0/{DEFAULT_ROSTER_CAPACITY}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
          <p className="mt-4 text-[13px] text-fg-muted">
            Rosters open when the first competition is published. Captains for clubs B–Z are being
            onboarded now.
          </p>
        </section>
      </div>
    </div>
  );
}
