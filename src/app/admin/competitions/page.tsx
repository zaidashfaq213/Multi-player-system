import type { Metadata } from 'next';
import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { CompetitionStatusBadge } from '@/components/competitions/status-badge';
import { competitions } from '@/server/competitions/service';
import { formatDate, formatMoney } from '@/lib/money';

export const metadata: Metadata = { title: 'Competitions' };

export default async function AdminCompetitionsPage() {
  const { items } = await competitions.list({ page: 1, limit: 100 }, true);
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-h1 font-bold uppercase">Competition management</h1>
        <Link href="/admin/competitions/new">
          <Button>+ New competition</Button>
        </Link>
      </div>
      <div className="card overflow-x-auto">
        <table className="w-full min-w-[760px] text-sm">
          <thead>
            <tr className="border-b border-border text-left">
              {[
                'Competition',
                'Format',
                'Clubs',
                'Seats',
                'Entry',
                'Prize pool',
                'Starts',
                'Status',
              ].map((h) => (
                <th key={h} className="label-caps px-4 py-3 font-normal">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {items.length === 0 ? (
              <tr>
                <td colSpan={8} className="px-4 py-8 text-center text-fg-muted">
                  No competitions yet — create the first draft.
                </td>
              </tr>
            ) : (
              items.map((c) => (
                <tr key={c.id} className="hover:bg-surface-2/60">
                  <td className="px-4 py-3">
                    <Link
                      href={`/admin/competitions/${c.id}`}
                      className="font-medium hover:underline"
                    >
                      {c.name}
                    </Link>
                    <p className="font-mono text-[11px] text-fg-muted">{c.slug}</p>
                  </td>
                  <td className="px-4 py-3 text-fg-muted">{c.format.replace('_', ' ')}</td>
                  <td className="mono-num px-4 py-3">{c.clubsParticipating}</td>
                  <td className="mono-num px-4 py-3">
                    {c.seatsFilled} / {c.seatsTotal}
                  </td>
                  <td className="mono-num px-4 py-3">
                    {c.entryFee.minor === '0' ? 'Free' : formatMoney(c.entryFee.minor, c.currency)}
                  </td>
                  <td className="mono-num px-4 py-3 text-accent">
                    {formatMoney(c.prizePool.minor, c.currency, { compact: true })}
                  </td>
                  <td className="px-4 py-3 text-fg-muted">{formatDate(c.startsAt)}</td>
                  <td className="px-4 py-3">
                    <CompetitionStatusBadge status={c.status} entryOpen={c.entryOpen} />
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
