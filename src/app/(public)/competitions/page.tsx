import type { Metadata } from 'next';
import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { CompetitionCard } from '@/components/competitions/competition-card';
import { competitions } from '@/server/competitions/service';

export const metadata: Metadata = { title: 'Competitions' };

/** Competition lobby — open first, then live, then history. */
export default async function CompetitionsPage() {
  const { items } = await competitions.list({ page: 1, limit: 100 });
  const open = items.filter((c) => c.status === 'open');
  const live = items.filter((c) => c.status === 'active');
  const past = items.filter((c) => c.status === 'completed' || c.status === 'voided');

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
      <p className="label-caps">Competition lobby</p>
      <h1 className="mt-2 text-h1 font-bold">Competitions</h1>
      <p className="mt-2 max-w-xl text-fg-muted">
        Every competition shows its entry fee, prize pool and rules before you pay. Practice
        competitions are always free.
      </p>

      {items.length === 0 ? (
        <div className="card mt-8 p-10 text-center">
          <p className="text-fg-muted">
            No competitions have been published yet. Create your account so you are ready when
            entries open.
          </p>
          <Link href="/register" className="mt-4 inline-block">
            <Button>Create account</Button>
          </Link>
        </div>
      ) : null}

      {[
        ['Open now', open],
        ['Live', live],
        ['Past', past],
      ].map(([title, list]) =>
        (list as typeof items).length ? (
          <section key={title as string} className="mt-8">
            <p className="label-caps mb-3">{title as string}</p>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {(list as typeof items).map((c) => (
                <CompetitionCard key={c.id} c={c} highlight={c.entryOpen} />
              ))}
            </div>
          </section>
        ) : null,
      )}
    </div>
  );
}
