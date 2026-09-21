'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Field } from '@/components/ui/field';
import { Input, Select, Textarea } from '@/components/ui/input';
import { api, ApiClientError } from '@/lib/api';
import type { CompetitionDetail, FixtureItem } from '@/shared/api';
import { CompetitionStatus } from '@/shared/enums';

type Target = 'open' | 'active' | 'completed' | 'voided';

const transitions: Record<
  string,
  { to: Target; label: string; variant: 'primary' | 'secondary' | 'danger-outline'; help: string }[]
> = {
  draft: [
    {
      to: 'open',
      label: 'Open entries',
      variant: 'primary',
      help: 'Enrols all active clubs and lets players join.',
    },
    { to: 'voided', label: 'Void', variant: 'danger-outline', help: 'Cancels the draft.' },
  ],
  open: [
    {
      to: 'active',
      label: 'Lock rosters & start',
      variant: 'primary',
      help: 'Locks every roster and generates fixtures. Clubs with no players are excluded.',
    },
    {
      to: 'voided',
      label: 'Void & refund all',
      variant: 'danger-outline',
      help: 'Reverses every entry fee to the players’ wallets.',
    },
  ],
  active: [
    {
      to: 'completed',
      label: 'Complete season',
      variant: 'primary',
      help: 'Requires every fixture to be finished. Finalises standings and the champion.',
    },
    {
      to: 'voided',
      label: 'Void & refund all',
      variant: 'danger-outline',
      help: 'Reverses every entry fee. Logged to the audit trail.',
    },
  ],
};

/** R05.5 status controls with mandatory reason; R05.4 fixture editing; R04.3 transfer. */
export function CompetitionControls({ competition }: { competition: CompetitionDetail }) {
  const router = useRouter();
  const [pending, setPending] = useState<{ to: Target; label: string } | null>(null);
  const [reason, setReason] = useState('');
  const [allowPartial, setAllowPartial] = useState(false);
  const [busy, setBusy] = useState(false);
  const options = transitions[competition.status] ?? [];

  async function confirm() {
    if (!pending) return;
    if (
      pending.to === 'voided' &&
      !window.confirm(
        `Void "${competition.name}"? Every entry fee will be reversed. This cannot be undone.`,
      )
    )
      return;
    setBusy(true);
    try {
      await api(`/admin/competitions/${competition.id}/transition`, {
        method: 'POST',
        body: {
          to: pending.to,
          reason,
          ...(pending.to === 'active' ? { allowPartialRosters: allowPartial } : {}),
        },
      });
      toast.success(`${competition.name} → ${pending.to}.`);
      setPending(null);
      setReason('');
      router.refresh();
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : 'Failed.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="card p-5">
      <p className="label-caps">Controls</p>
      <div className="mt-3 flex flex-wrap gap-2">
        {options.map((o) => (
          <Button
            key={o.to}
            variant={o.variant}
            onClick={() => setPending({ to: o.to, label: o.label })}
            title={o.help}
          >
            {o.label}
          </Button>
        ))}
        {options.length === 0 ? (
          <p className="text-sm text-fg-muted">
            This competition is {competition.status}; no further transitions.
          </p>
        ) : null}
      </div>
      <ul className="mt-3 space-y-1 text-[12px] text-fg-muted">
        {options.map((o) => (
          <li key={o.to}>
            <strong className="text-fg">{o.label}</strong> — {o.help}
          </li>
        ))}
      </ul>

      <Dialog open={!!pending} onClose={() => setPending(null)} title={pending?.label ?? ''}>
        <div className="space-y-4">
          <Field label="Reason (audit log)" htmlFor="reason">
            <Textarea
              id="reason"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="e.g. Entries open for Season 01"
            />
          </Field>
          {pending?.to === 'active' ? (
            <label className="flex items-start gap-2 text-sm">
              <input
                type="checkbox"
                checked={allowPartial}
                onChange={(e) => setAllowPartial(e.target.checked)}
                className="mt-1"
              />
              <span>
                Allow partial rosters — lock in clubs below the minimum of{' '}
                {competition.minRosterToStart} players (R04.1).
              </span>
            </label>
          ) : null}
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setPending(null)} disabled={busy}>
              Cancel
            </Button>
            <Button
              onClick={confirm}
              loading={busy}
              disabled={reason.trim().length < 3}
              variant={pending?.to === 'voided' ? 'danger' : 'primary'}
            >
              Confirm
            </Button>
          </div>
        </div>
      </Dialog>
    </div>
  );
}

export function FixtureEditor({
  competition,
  fixture,
}: {
  competition: CompetitionDetail;
  fixture: FixtureItem;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [home, setHome] = useState(fixture.homeClub.id);
  const [away, setAway] = useState(fixture.awayClub?.id ?? '');
  const [when, setWhen] = useState(
    fixture.scheduledAt ? new Date(fixture.scheduledAt).toISOString().slice(0, 16) : '',
  );
  if (fixture.status !== 'scheduled') return null;

  async function save() {
    setBusy(true);
    try {
      await api(`/admin/competitions/${competition.id}/fixtures/${fixture.id}`, {
        method: 'PATCH',
        body: {
          homeClubId: home,
          awayClubId: away || null,
          scheduledAt: when ? new Date(when).toISOString() : null,
        },
      });
      toast.success('Fixture updated.');
      setOpen(false);
      router.refresh();
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : 'Failed.');
    } finally {
      setBusy(false);
    }
  }
  const clubs = competition.clubs.filter((c) => c.isParticipating);
  return (
    <>
      <Button size="sm" variant="ghost" onClick={() => setOpen(true)}>
        Edit
      </Button>
      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        title={`Round ${fixture.round} · fixture ${fixture.sequence}`}
      >
        <div className="space-y-3">
          <Field label="Home club" htmlFor={`h-${fixture.id}`}>
            <Select id={`h-${fixture.id}`} value={home} onChange={(e) => setHome(e.target.value)}>
              {clubs.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Away club" htmlFor={`a-${fixture.id}`}>
            <Select id={`a-${fixture.id}`} value={away} onChange={(e) => setAway(e.target.value)}>
              <option value="">— bye —</option>
              {clubs.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Scheduled (UTC)" htmlFor={`t-${fixture.id}`}>
            <Input
              id={`t-${fixture.id}`}
              type="datetime-local"
              value={when}
              onChange={(e) => setWhen(e.target.value)}
            />
          </Field>
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button onClick={save} loading={busy}>
              Save
            </Button>
          </div>
        </div>
      </Dialog>
    </>
  );
}

export function TransferForm({ competition }: { competition: CompetitionDetail }) {
  const router = useRouter();
  const [userId, setUserId] = useState('');
  const [toClubId, setToClubId] = useState('');
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  if (competition.status !== CompetitionStatus.OPEN || competition.rosterLocked) return null;

  async function submit() {
    setBusy(true);
    try {
      const res = await api<{ entry: { club: { letter: string } } }>(
        `/admin/competitions/${competition.id}/transfer`,
        { method: 'POST', body: { userId, toClubId, reason } },
      );
      toast.success(`Player moved to Club ${res.entry.club.letter}.`);
      setUserId('');
      setReason('');
      router.refresh();
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : 'Failed.');
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="card p-5">
      <p className="label-caps">Transfer a player (R04.3)</p>
      <div className="mt-3 grid gap-3 sm:grid-cols-3">
        <Field label="Player user ID" htmlFor="tr-user">
          <Input
            id="tr-user"
            value={userId}
            onChange={(e) => setUserId(e.target.value)}
            placeholder="uuid (from Users)"
          />
        </Field>
        <Field label="To club" htmlFor="tr-club">
          <Select id="tr-club" value={toClubId} onChange={(e) => setToClubId(e.target.value)}>
            <option value="">Select…</option>
            {competition.clubs.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name} ({c.seatsFilled}/{competition.rosterCapacity})
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Reason" htmlFor="tr-reason">
          <Input id="tr-reason" value={reason} onChange={(e) => setReason(e.target.value)} />
        </Field>
      </div>
      <Button
        className="mt-3"
        size="sm"
        onClick={submit}
        loading={busy}
        disabled={!userId || !toClubId || reason.trim().length < 3}
      >
        Transfer
      </Button>
      <p className="mt-2 text-[12px] text-fg-muted">
        The player’s wallet is not affected; only the club assignment changes. Audited with your
        reason.
      </p>
    </div>
  );
}
