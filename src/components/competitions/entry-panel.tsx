'use client';

import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { useMemo, useState } from 'react';
import { toast } from 'sonner';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Crest } from '@/components/ui/crest';
import { Dialog } from '@/components/ui/dialog';
import { api, ApiClientError } from '@/lib/api';
import { formatMoney } from '@/lib/money';
import type {
  CompetitionDetail,
  JoinCompetitionResponse,
  UserProfile,
  WalletSummary,
} from '@/shared/api';

/**
 * R03.6 entry flow: pick a club with free seats → confirm (fee, balance after, pool share) →
 * atomic debit. Also handles leave (R04.4) while the roster is unlocked.
 */
export function EntryPanel({
  competition,
  user,
  wallet,
  preselectClubId,
}: {
  competition: CompetitionDetail;
  user: UserProfile | null;
  wallet: WalletSummary | null;
  preselectClubId?: string;
}) {
  const router = useRouter();
  const [selected, setSelected] = useState<string | null>(preselectClubId ?? null);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const c = competition;
  const fee = BigInt(c.fees.entryFee.minor);
  const balance = wallet ? BigInt(wallet.balance.minor) : 0n;
  const club = useMemo(() => c.clubs.find((x) => x.id === selected) ?? null, [c.clubs, selected]);
  const insufficient = fee > balance;

  async function join() {
    if (!club) return;
    setBusy(true);
    try {
      const key = crypto.randomUUID();
      const res = await api<JoinCompetitionResponse>(`/competitions/${c.slug}/join`, {
        method: 'POST',
        body: { clubId: club.id, idempotencyKey: key },
      });
      toast.success(
        `You're in Club ${res.entry.club.letter}${res.transaction ? ` · ${res.transaction.reference}` : ''}.`,
      );
      setConfirming(false);
      router.refresh();
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : 'Could not enter.');
    } finally {
      setBusy(false);
    }
  }

  async function leave() {
    if (!window.confirm('Leave this competition? Your entry fee will be refunded to your wallet.'))
      return;
    setBusy(true);
    try {
      const res = await api<{ refunded: boolean }>(`/competitions/${c.slug}/leave`, {
        method: 'POST',
        body: {},
      });
      toast.success(
        res.refunded
          ? 'You have left. The entry fee is back in your wallet.'
          : 'You have left the competition.',
      );
      router.refresh();
    } catch (err) {
      toast.error(err instanceof ApiClientError ? err.message : 'Could not leave.');
    } finally {
      setBusy(false);
    }
  }

  if (c.myEntry) {
    return (
      <div className="card p-5">
        <p className="label-caps">Your entry</p>
        <div className="mt-3 flex items-center gap-3">
          <Crest letter={c.myEntry.club.letter} color={c.myEntry.club.badgeColor} size="lg" />
          <div>
            <p className="font-semibold">{c.myEntry.club.name}</p>
            <p className="text-[12px] text-fg-muted">
              {c.myEntry.role === 'captain' ? 'Captain' : 'Player'} ·{' '}
              {c.myEntry.entryTransactionRef ?? 'free entry'}
            </p>
          </div>
        </div>
        {c.myEntry.canLeave ? (
          <Button
            variant="danger-outline"
            size="sm"
            className="mt-4"
            loading={busy}
            onClick={leave}
          >
            Leave (refund entry fee)
          </Button>
        ) : (
          <p className="mt-4 text-[12px] text-fg-muted">
            Roster locked — no withdrawals or refunds now (per the competition rules).
          </p>
        )}
      </div>
    );
  }

  if (!c.entryOpen) {
    return (
      <div className="card p-5">
        <p className="label-caps">Entry</p>
        <p className="mt-2 text-sm text-fg-muted">
          {c.status === 'open'
            ? 'Entry is not open yet.'
            : c.status === 'active'
              ? 'This competition has started — rosters are locked.'
              : 'Entry is closed.'}
        </p>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="card p-5">
        <p className="label-caps">Enter this competition</p>
        <p className="mt-2 text-sm text-fg-muted">Create an account or sign in to pick a club.</p>
        <div className="mt-4 flex gap-2">
          <Link href={`/login?next=/competitions/${c.slug}`}>
            <Button variant="secondary">Sign in</Button>
          </Link>
          <Link href="/register">
            <Button>Join now</Button>
          </Link>
        </div>
      </div>
    );
  }

  if (!user.emailVerified) {
    return (
      <Alert tone="warning" title="Verify your email to enter">
        Check your inbox for the verification link, then come back to choose a club.
      </Alert>
    );
  }

  return (
    <div className="card p-5">
      <div className="flex items-center justify-between">
        <p className="label-caps">Choose your club</p>
        <Badge tone="accent">{c.rosterCapacity} seats each</Badge>
      </div>
      <ul className="mt-3 grid grid-cols-5 gap-1.5 sm:grid-cols-6 lg:grid-cols-5">
        {c.clubs.map((k) => {
          const full = k.seatsFilled >= c.rosterCapacity;
          const active = selected === k.id;
          return (
            <li key={k.id}>
              <button
                type="button"
                disabled={full}
                onClick={() => setSelected(k.id)}
                aria-pressed={active}
                className={`flex w-full flex-col items-center gap-1 rounded-md border p-2 transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${active ? 'border-accent bg-accent-soft' : 'border-border hover:border-border-strong'}`}
              >
                <Crest letter={k.letter} color={k.badgeColor} size="md" />
                <span className="mono-num text-[10px] text-fg-muted">
                  {k.seatsFilled}/{c.rosterCapacity}
                </span>
              </button>
            </li>
          );
        })}
      </ul>

      {club ? (
        <div className="mt-4 rounded-md border border-accent/40 bg-accent-soft p-3">
          <div className="flex items-center gap-3">
            <Crest letter={club.letter} color={club.badgeColor} size="lg" />
            <div className="flex-1">
              <p className="font-semibold">{club.name}</p>
              <p className="text-[12px] text-fg-muted">
                {c.name} · entry{' '}
                {fee === 0n ? 'free' : formatMoney(c.fees.entryFee.minor, c.currency)}
              </p>
            </div>
          </div>
          <Button
            className="mt-3 w-full"
            onClick={() => setConfirming(true)}
            disabled={insufficient}
          >
            {fee === 0n
              ? 'Confirm and join'
              : `Confirm and pay ${formatMoney(c.fees.entryFee.minor, c.currency)}`}
          </Button>
          {wallet ? (
            <p
              className={`mt-2 text-center text-[12px] ${insufficient ? 'text-danger' : 'text-fg-muted'}`}
            >
              Balance {formatMoney(wallet.balance.minor, wallet.currency)} →{' '}
              {formatMoney((balance - fee).toString(), wallet.currency)}
              {insufficient ? ' · insufficient balance' : ''}
            </p>
          ) : null}
          {insufficient ? (
            <Link
              href="/wallet"
              className="mt-1 block text-center text-[12px] text-accent underline"
            >
              Top up your wallet
            </Link>
          ) : null}
        </div>
      ) : (
        <p className="mt-3 text-[12px] text-fg-muted">
          Ten seats each. Seats lock once the season starts. You can leave for a full refund until
          roster lock.
        </p>
      )}

      <Dialog open={confirming} onClose={() => setConfirming(false)} title="Confirm your entry">
        {club ? (
          <div className="space-y-3 text-sm">
            <div className="flex items-center gap-3">
              <Crest letter={club.letter} color={club.badgeColor} size="lg" />
              <div>
                <p className="font-semibold">{club.name}</p>
                <p className="text-[12px] text-fg-muted">{c.name}</p>
              </div>
            </div>
            <dl className="space-y-1.5 rounded-md border border-border p-3">
              <Row
                k="Entry fee"
                v={fee === 0n ? 'Free' : formatMoney(c.fees.entryFee.minor, c.currency)}
              />
              <Row
                k={`Platform fee (${c.fees.platformFeeBps / 100}%)`}
                v={formatMoney(c.fees.platformFeePerEntry.minor, c.currency)}
              />
              <Row
                k="Goes to the prize pool"
                v={formatMoney(c.fees.poolContributionPerEntry.minor, c.currency)}
                accent
              />
              {wallet ? (
                <Row
                  k="Wallet after entry"
                  v={formatMoney((balance - fee).toString(), wallet.currency)}
                />
              ) : null}
            </dl>
            <p className="text-[12px] text-fg-muted">
              You can leave for a full refund until the roster locks
              {c.rosterLockAt ? ` (${new Date(c.rosterLockAt).toLocaleString()})` : ''}. After that,
              no withdrawals.
            </p>
            <div className="flex justify-end gap-2 pt-1">
              <Button variant="ghost" onClick={() => setConfirming(false)} disabled={busy}>
                Cancel
              </Button>
              <Button onClick={join} loading={busy}>
                {fee === 0n ? 'Join club' : `Pay ${formatMoney(c.fees.entryFee.minor, c.currency)}`}
              </Button>
            </div>
          </div>
        ) : null}
      </Dialog>
    </div>
  );
}

function Row({ k, v, accent }: { k: string; v: string; accent?: boolean }) {
  return (
    <div className="flex justify-between">
      <dt className="text-fg-muted">{k}</dt>
      <dd className={`mono-num font-medium ${accent ? 'text-accent' : ''}`}>{v}</dd>
    </div>
  );
}
