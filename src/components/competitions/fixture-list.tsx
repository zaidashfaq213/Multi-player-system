import { Crest } from '@/components/ui/crest';
import { formatDate } from '@/lib/money';
import type { FixtureItem } from '@/shared/api';
import { MatchStatusBadge } from './status-badge';

export function FixtureList({
  fixtures,
  emptyText = 'Fixtures are generated when the competition starts.',
}: {
  fixtures: FixtureItem[];
  emptyText?: string;
}) {
  if (fixtures.length === 0) return <p className="text-sm text-fg-muted">{emptyText}</p>;
  const rounds = [...new Set(fixtures.map((f) => f.round))].sort((a, b) => a - b);
  return (
    <div className="space-y-5">
      {rounds.map((r) => (
        <section key={r}>
          <p className="label-caps mb-2">Round {r}</p>
          <ul className="space-y-2">
            {fixtures
              .filter((f) => f.round === r)
              .map((f) => (
                <li
                  key={f.id}
                  className="flex items-center justify-between gap-3 rounded-md border border-border px-3 py-2 text-sm"
                >
                  <div className="flex min-w-0 items-center gap-2">
                    <Crest letter={f.homeClub.letter} color={f.homeClub.badgeColor} size="sm" />
                    <span className="truncate font-medium">{f.homeClub.name}</span>
                    <span className="mono-num px-2 text-fg-muted">
                      {f.status === 'completed' && f.awayClub
                        ? `${f.homeScore}–${f.awayScore}`
                        : 'vs'}
                    </span>
                    {f.awayClub ? (
                      <>
                        <span className="truncate font-medium">{f.awayClub.name}</span>
                        <Crest letter={f.awayClub.letter} color={f.awayClub.badgeColor} size="sm" />
                      </>
                    ) : (
                      <span className="text-fg-muted">bye</span>
                    )}
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <span className="hidden text-[12px] text-fg-muted sm:inline">
                      {formatDate(f.scheduledAt)}
                    </span>
                    <MatchStatusBadge status={f.status} />
                  </div>
                </li>
              ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
