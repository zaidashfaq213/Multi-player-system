import { Crest } from '@/components/ui/crest';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';
import type { StandingRow } from '@/shared/api';

/** R08.1 layout per mockup: POS · CLUB · P · W · FORM · PTS (+ seats while entries are open). */
export function StandingsTable({
  rows,
  highlightClubId,
  showSeats,
  capacity,
}: {
  rows: StandingRow[];
  highlightClubId?: string | null;
  showSeats?: boolean;
  capacity?: number;
}) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[520px] text-sm">
        <thead>
          <tr className="border-b border-border text-left">
            <th className="label-caps w-10 px-3 py-2 font-normal">Pos</th>
            <th className="label-caps px-3 py-2 font-normal">Club</th>
            {showSeats ? (
              <th className="label-caps px-3 py-2 text-right font-normal">Seats</th>
            ) : null}
            <th className="label-caps px-3 py-2 text-right font-normal">P</th>
            <th className="label-caps px-3 py-2 text-right font-normal">W</th>
            <th className="label-caps hidden px-3 py-2 text-right font-normal sm:table-cell">
              Form
            </th>
            <th className="label-caps px-3 py-2 text-right font-normal">Pts</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {rows.map((r, i) => (
            <tr
              key={r.club.id}
              className={cn(
                r.club.id === highlightClubId && 'bg-accent-soft',
                !r.isParticipating && 'opacity-50',
              )}
            >
              <td className="mono-num px-3 py-2 text-fg-muted">{r.position ?? i + 1}</td>
              <td className="px-3 py-2">
                <div className="flex items-center gap-2">
                  <Crest letter={r.club.letter} color={r.club.badgeColor} size="sm" />
                  <span className="font-medium">{r.club.name}</span>
                  {r.isChampion ? <Badge tone="accent">Champion</Badge> : null}
                  {r.eliminatedInRound ? (
                    <Badge tone="outline">Out R{r.eliminatedInRound}</Badge>
                  ) : null}
                </div>
              </td>
              {showSeats ? (
                <td className="mono-num px-3 py-2 text-right text-fg-muted">
                  {r.seatsFilled}/{capacity ?? 10}
                </td>
              ) : null}
              <td className="mono-num px-3 py-2 text-right text-fg-muted">{r.played}</td>
              <td className="mono-num px-3 py-2 text-right text-fg-muted">{r.won}</td>
              <td className="mono-num hidden px-3 py-2 text-right text-[11px] tracking-widest text-fg-muted sm:table-cell">
                {r.form || '—'}
              </td>
              <td className="mono-num px-3 py-2 text-right font-semibold text-accent">
                {r.points}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
