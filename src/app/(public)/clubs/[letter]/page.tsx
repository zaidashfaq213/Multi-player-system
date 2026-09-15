import { notFound } from 'next/navigation';
import { Crest } from '@/components/ui/crest';
import { Badge } from '@/components/ui/badge';
import { Card, CardBody, CardHeader } from '@/components/ui/card';
import { prisma } from '@/server/db/prisma';
import { DEFAULT_ROSTER_CAPACITY } from '@/shared/constants';

/** R03.5 — club detail. Roster slots render empty until competitions open in M2. */
export default async function ClubDetailPage({ params }: PageProps<'/clubs/[letter]'>) {
  const { letter } = await params;
  const club = await prisma.club.findUnique({ where: { letter: letter.toUpperCase() } });
  if (!club) notFound();

  return (
    <div className="mx-auto max-w-4xl px-4 py-10 sm:px-6">
      <div className="flex items-center gap-5">
        <Crest letter={club.letter} color={club.badgeColor} size="xl" />
        <div>
          <p className="label-caps">Club profile</p>
          <h1 className="text-h1 font-bold">{club.name}</h1>
          <p className="mt-1 text-fg-muted">
            {club.description ?? 'No description yet — the captain can add one.'}
          </p>
        </div>
      </div>

      <div className="mt-8 grid gap-4 sm:grid-cols-3">
        {[
          ['Season position', '—'],
          ['Points', '0'],
          ['All-time wins', '0'],
        ].map(([k, v]) => (
          <div key={k} className="card px-5 py-4">
            <p className="label-caps">{k}</p>
            <p className="mt-2 mono-num text-3xl font-semibold">{v}</p>
          </div>
        ))}
      </div>

      <Card className="mt-6">
        <CardHeader
          eyebrow="Roster"
          title={`${DEFAULT_ROSTER_CAPACITY} seats`}
          action={<Badge tone="success">0 filled</Badge>}
        />
        <CardBody>
          <ol className="grid gap-2 sm:grid-cols-2">
            {Array.from({ length: DEFAULT_ROSTER_CAPACITY }, (_, i) => (
              <li
                key={i}
                className="flex items-center justify-between rounded-md border border-dashed border-border px-3 py-2 text-sm"
              >
                <span className="text-fg-muted">
                  <span className="mono-num mr-2 text-fg-subtle">
                    {String(i + 1).padStart(2, '0')}
                  </span>
                  {i === 0 ? 'Captain seat' : 'Open seat'}
                </span>
                <span className="label-caps">available</span>
              </li>
            ))}
          </ol>
        </CardBody>
      </Card>
    </div>
  );
}
