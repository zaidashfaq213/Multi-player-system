import { formatMoney } from '@/lib/money';
import type { FeeBreakdown } from '@/shared/api';

/** R05.3 — "Transparency is very important": every number a player should know before entering. */
export function FeeCard({ fees, currency }: { fees: FeeBreakdown; currency: string }) {
  const free = fees.entryFee.minor === '0';
  return (
    <div className="card p-5">
      <p className="label-caps">Where the money goes</p>
      <dl className="mt-3 space-y-2 text-sm">
        <Line
          k="Entry fee per player"
          v={free ? 'Free' : formatMoney(fees.entryFee.minor, currency)}
        />
        {!free ? (
          <>
            <Line
              k={`Platform fee (${fees.platformFeeBps / 100}%)`}
              v={formatMoney(fees.platformFeePerEntry.minor, currency)}
              muted
            />
            <Line
              k="To the prize pool per entry"
              v={formatMoney(fees.poolContributionPerEntry.minor, currency)}
            />
          </>
        ) : null}
        <Line k="Guaranteed base pool" v={formatMoney(fees.basePrizePool.minor, currency)} />
        <div className="border-t border-border pt-2">
          <Line
            k={`Prize pool now (${fees.entriesSoFar} entered)`}
            v={formatMoney(fees.currentPrizePool.minor, currency)}
            accent
          />
          <Line
            k={`If all ${fees.seatsTotal} seats fill`}
            v={formatMoney(fees.maxPrizePool.minor, currency)}
            muted
          />
        </div>
      </dl>
      <p className="mt-3 text-[12px] text-fg-muted">
        The winning club&apos;s players split the pool. Distribution rules are published before the
        final round.
      </p>
    </div>
  );
}

function Line({
  k,
  v,
  accent,
  muted,
}: {
  k: string;
  v: string;
  accent?: boolean;
  muted?: boolean;
}) {
  return (
    <div className="flex items-baseline justify-between gap-3">
      <dt className={muted ? 'text-fg-subtle' : 'text-fg-muted'}>{k}</dt>
      <dd
        className={`mono-num font-semibold ${accent ? 'text-lg text-accent' : muted ? 'text-fg-muted' : ''}`}
      >
        {v}
      </dd>
    </div>
  );
}
