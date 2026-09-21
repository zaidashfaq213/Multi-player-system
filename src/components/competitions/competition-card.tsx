import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { formatMoney, formatDate } from '@/lib/money';
import type { CompetitionListItem } from '@/shared/api';
import { CompetitionStatusBadge } from './status-badge';

const formatLabel: Record<string, string> = { round_robin: 'Round robin', knockout: 'Knockout' };
const typeLabel: Record<string, string> = {
  main_championship: 'Main championship',
  weekend: 'Weekend',
  special_event: 'Special event',
  practice: 'Practice',
};

/** Lobby card — mirrors the "OPEN NOW" cards in the approved landing mockup. */
export function CompetitionCard({ c, highlight }: { c: CompetitionListItem; highlight?: boolean }) {
  const free = c.entryFee.minor === '0';
  return (
    <div className={`card flex flex-col p-5 ${highlight ? 'border-accent' : ''}`}>
      <div className="flex items-start justify-between gap-3">
        <CompetitionStatusBadge status={c.status} entryOpen={c.entryOpen} />
        <span className="label-caps">{typeLabel[c.type] ?? c.type}</span>
      </div>
      <h3 className="mt-3 text-h3 font-semibold">{c.name}</h3>
      <p className="text-[12px] text-fg-muted">
        {formatLabel[c.format]} · {c.clubsParticipating || '—'} clubs · {c.roundCount} round
        {c.roundCount === 1 ? '' : 's'}
      </p>
      <dl className="mt-4 grid grid-cols-3 gap-2 text-sm">
        <div>
          <dt className="label-caps">Entry</dt>
          <dd className="mono-num mt-1 font-semibold">
            {free ? 'Free' : formatMoney(c.entryFee.minor, c.currency)}
          </dd>
        </div>
        <div>
          <dt className="label-caps">Prize</dt>
          <dd className="mono-num mt-1 font-semibold text-accent">
            {formatMoney(c.prizePool.minor, c.currency, { compact: true })}
          </dd>
        </div>
        <div>
          <dt className="label-caps">Seats</dt>
          <dd className="mono-num mt-1 font-semibold">
            {c.seatsFilled}/{c.seatsTotal}
          </dd>
        </div>
      </dl>
      <p className="mt-3 text-[12px] text-fg-muted">
        {c.status === 'open'
          ? `Entry closes ${formatDate(c.entryDeadlineAt ?? c.rosterLockAt)}`
          : c.status === 'active'
            ? `Started ${formatDate(c.startsAt)}`
            : c.status === 'completed' && c.winnerClub
              ? `Champion: ${c.winnerClub.name}`
              : ''}
      </p>
      <Link href={`/competitions/${c.slug}`} className="mt-4">
        <Button className="w-full" variant={c.entryOpen ? 'primary' : 'secondary'}>
          {c.entryOpen ? 'Enter' : 'View'}
        </Button>
      </Link>
    </div>
  );
}
