import type { Metadata } from 'next';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardBody, CardHeader } from '@/components/ui/card';
import { TransactionList } from '@/components/wallet/transaction-list';
import { getCurrentUser } from '@/server/auth/current-user';
import { ledger } from '@/server/ledger/ledger';
import { formatMoney } from '@/lib/money';

export const metadata: Metadata = { title: 'Wallet' };

/** R09.5 basic view: balance, won/spent, ledger. Deposits/withdrawals connect with the payments module. */
export default async function WalletPage() {
  const user = await getCurrentUser();
  if (!user) return null;
  const [wallet, history] = await Promise.all([
    ledger.walletSummary(user.id),
    ledger.history(user.id, 1, 50),
  ]);
  const won = history.items
    .filter((t) => t.type === 'prize_credit')
    .reduce((s, t) => s + Number(t.signedAmountMinor), 0);
  const spent = history.items
    .filter((t) => t.type === 'entry_fee' && t.status !== 'reversed')
    .reduce((s, t) => s - Number(t.signedAmountMinor), 0);

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div className="card p-6">
        <p className="label-caps">Available balance</p>
        <p className="mono-num mt-2 text-5xl font-semibold">
          {formatMoney(wallet.balance.minor, wallet.currency)}
        </p>
        <div className="mt-4 flex gap-2">
          <Button disabled>Deposit</Button>
          <Button variant="secondary" disabled>
            Withdraw
          </Button>
        </div>
        <dl className="mt-5 grid grid-cols-3 gap-4 border-t border-border pt-4 text-center">
          <div>
            <dd className="mono-num text-lg font-semibold text-accent">
              {formatMoney(won, wallet.currency, { compact: true })}
            </dd>
            <dt className="label-caps mt-1">Won</dt>
          </div>
          <div>
            <dd className="mono-num text-lg font-semibold">
              {formatMoney(spent, wallet.currency, { compact: true })}
            </dd>
            <dt className="label-caps mt-1">Spent</dt>
          </div>
          <div>
            <dd
              className={`mono-num text-lg font-semibold ${won - spent >= 0 ? 'text-success' : 'text-danger'}`}
            >
              {won - spent >= 0 ? '+' : ''}
              {formatMoney(won - spent, wallet.currency, { compact: true })}
            </dd>
            <dt className="label-caps mt-1">Net</dt>
          </div>
        </dl>
      </div>

      <Alert tone="info" title="Deposits and withdrawals arrive with the payments module">
        Until the payment gateway is connected, a Platform Admin can credit test balances. Every
        movement is recorded in the double-entry ledger below.
      </Alert>

      <Card>
        <CardHeader eyebrow="Ledger" title="Transactions" />
        <CardBody className="p-0">
          <TransactionList items={history.items} />
        </CardBody>
      </Card>
    </div>
  );
}
