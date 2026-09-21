import type { Metadata } from 'next';
import { ClubsGrid } from '@/components/admin/clubs-grid';
import { clubs } from '@/server/clubs/service';

export const metadata: Metadata = { title: 'Clubs & rosters' };

export default async function AdminClubsPage() {
  const list = await clubs.list({});
  const filled = list.reduce((s, c) => s + c.seatsFilled, 0);
  const total = list.reduce((s, c) => s + c.seatCapacity, 0);
  const ctx = list[0]?.contextCompetition;
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-h1 font-bold uppercase">Clubs & rosters</h1>
        <p className="mt-1 text-sm text-fg-muted">
          {filled} / {total} seats filled{ctx ? ` in ${ctx.name}` : ''}. Click a club to edit its
          name, colour, description or captain. Rosters are managed from each competition.
        </p>
      </div>
      <ClubsGrid clubs={list} />
    </div>
  );
}
