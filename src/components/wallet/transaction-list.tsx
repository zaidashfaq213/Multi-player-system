import { formatDate, formatMoney } from '@/lib/money';
import type { WalletTransactionItem } from '@/shared/api';

const labels: Record<string, string> = {
  deposit: 'Deposit',
  withdrawal: 'Withdrawal',
  entry_fee: 'Entry',
  prize_credit: 'Prize',
  refund: 'Entry refund',
  void_reversal: 'Refund — competition voided',
  platform_fee: 'Platform fee',
  adjustment: 'Adjustment',
};

/** Wallet ledger list per mockup: title · TXN ref · date · signed amount. */
export function TransactionList({ items }: { items: WalletTransactionItem[] }) {
  if (items.length === 0)
    return <p className="px-5 py-6 text-sm text-fg-muted">No transactions yet.</p>;
  return (
    <ul className="divide-y divide-border">
      {items.map((t) => {
        const credit = !t.signedAmountMinor.startsWith('-');
        return (
          <li key={t.id} className="flex items-center justify-between px-5 py-3 text-sm">
            <div className="min-w-0">
              <p className="truncate font-medium">{t.description ?? labels[t.type] ?? t.type}</p>
              <p className="mono-num text-[11px] text-fg-muted">
                {t.reference} · {formatDate(t.createdAt)}
                {t.status === 'reversed' ? ' · reversed' : ''}
              </p>
            </div>
            <span className={`mono-num font-semibold ${credit ? 'text-success' : 'text-fg'}`}>
              {credit ? '+' : '−'}
              {formatMoney(t.signedAmountMinor.replace('-', ''), t.currency)}
            </span>
          </li>
        );
      })}
    </ul>
  );
}
