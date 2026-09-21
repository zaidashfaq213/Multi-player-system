'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { toast } from 'sonner';
import { Avatar } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { api, ApiClientError } from '@/lib/api';
import type { ClubDetail } from '@/shared/api';

/** R04.2 roster slots; captains get a remove control while the roster is unlocked. */
export function RosterPanel({
  club,
  viewerId,
  viewerIsCaptain,
  viewerIsAdmin,
}: {
  club: ClubDetail;
  viewerId: string | null;
  viewerIsCaptain: boolean;
  viewerIsAdmin: boolean;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const canManage =
    (viewerIsCaptain || viewerIsAdmin) && !club.rosterLocked && club.contextCompetition;

  async function remove(userId: string, name: string) {
    const reason = window.prompt(
      `Remove ${name} from ${club.name}? Their entry fee is refunded.\n\nReason:`,
    );
    if (!reason || reason.trim().length < 3) return;
    setBusy(userId);
    try {
      await api(`/clubs/${club.letter.toLowerCase()}/roster/${userId}`, {
        method: 'DELETE',
        body: { competitionId: club.contextCompetition!.id, reason: reason.trim() },
      });
      toast.success(`${name} removed and refunded.`);
      router.refresh();
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : 'Failed.');
    } finally {
      setBusy(null);
    }
  }

  return (
    <ol className="grid gap-2 sm:grid-cols-2">
      {club.roster.map((slot) => (
        <li
          key={slot.slot}
          className={`flex items-center gap-3 rounded-md border px-3 py-2 text-sm ${slot.member ? 'border-border' : 'border-dashed border-border'}`}
        >
          <span className="mono-num w-6 text-fg-subtle">{String(slot.slot).padStart(2, '0')}</span>
          {slot.member ? (
            <>
              <Avatar name={slot.member.displayName} src={slot.member.avatarThumbUrl} size="sm" />
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium">
                  {slot.member.displayName}
                  {slot.member.userId === viewerId ? (
                    <span className="text-fg-muted"> (you)</span>
                  ) : null}
                </p>
                <p className="mono-num text-[11px] text-fg-muted">
                  @{slot.member.username} · {slot.member.stats.totalPoints} pts ·{' '}
                  {slot.member.stats.wins}W
                </p>
              </div>
              {slot.member.role === 'captain' ? <Badge tone="accent">Captain</Badge> : null}
              {canManage && slot.member.userId !== viewerId ? (
                <Button
                  size="sm"
                  variant="ghost"
                  loading={busy === slot.member.userId}
                  onClick={() => remove(slot.member!.userId, slot.member!.displayName)}
                >
                  Remove
                </Button>
              ) : null}
            </>
          ) : (
            <>
              <span className="flex-1 text-fg-muted">
                {slot.slot === 1 ? 'Captain seat' : 'Open seat'}
              </span>
              <span className="label-caps">available</span>
            </>
          )}
        </li>
      ))}
    </ol>
  );
}
