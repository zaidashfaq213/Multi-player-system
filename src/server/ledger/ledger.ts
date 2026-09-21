import 'server-only';
import { prisma, type Prisma } from '@/server/db/prisma';
import { ApiError, ErrorCode } from '@/server/http/errors';
import { DEFAULT_CURRENCY } from '@/shared/constants';
import {
  LedgerAccountType,
  LedgerEntryDirection,
  LedgerTransactionStatus,
  LedgerTransactionType,
  WalletStatus,
} from '@/shared/enums';
import type { MoneyAmount, WalletSummary, WalletTransactionItem } from '@/shared/api';

/**
 * Double-entry ledger (R09.1–R09.4). Balances are never stored: they are SUM(credits) −
 * SUM(debits) over `ledger_entries`, read under a row lock when money is about to move
 * (R16.7). Every posting is one `ledger_transactions` header + ≥2 immutable legs whose
 * debits equal credits. Reversals are new transactions pointing at the original via
 * `reversesId`.
 */

export type Tx = Prisma.TransactionClient;

export interface LedgerLeg {
  accountId: string;
  direction: LedgerEntryDirection;
  amountMinor: bigint;
}

export interface PostInput {
  type: LedgerTransactionType;
  amountMinor: bigint;
  currency: string;
  description?: string;
  idempotencyKey?: string;
  referenceType?: string;
  referenceId?: string;
  reversesId?: string;
  initiatedById?: string | null;
  metadata?: Prisma.InputJsonValue;
  legs: LedgerLeg[];
}

export const money = (minor: bigint | number, currency: string): MoneyAmount => ({
  minor: BigInt(minor).toString(),
  currency,
});

export const ledger = {
  // ---------------------------------------------------------------- accounts

  async userAccount(userId: string, currency = DEFAULT_CURRENCY, tx: Tx | typeof prisma = prisma) {
    const code = `user:${userId}:${currency}`;
    return tx.ledgerAccount.upsert({
      where: { code },
      update: {},
      create: { code, type: LedgerAccountType.USER_WALLET, currency, userId },
    });
  },

  async competitionPool(competitionId: string, currency: string, tx: Tx | typeof prisma = prisma) {
    const code = `pool:${competitionId}`;
    return tx.ledgerAccount.upsert({
      where: { code },
      update: {},
      create: { code, type: LedgerAccountType.COMPETITION_POOL, currency, competitionId },
    });
  },

  async platformRevenue(currency = DEFAULT_CURRENCY, tx: Tx | typeof prisma = prisma) {
    const code = `platform:revenue:${currency}`;
    return tx.ledgerAccount.upsert({
      where: { code },
      update: {},
      create: { code, type: LedgerAccountType.PLATFORM_REVENUE, currency },
    });
  },

  /** Counter-party for money entering/leaving the platform (deposits, withdrawals, admin adjustments). */
  async externalAccount(currency = DEFAULT_CURRENCY, tx: Tx | typeof prisma = prisma) {
    const code = `external:${currency}`;
    return tx.ledgerAccount.upsert({
      where: { code },
      update: {},
      create: { code, type: LedgerAccountType.EXTERNAL, currency },
    });
  },

  // ---------------------------------------------------------------- balances

  /**
   * Row-locks the account for the rest of the transaction, then returns its balance. Two
   * concurrent debits therefore serialise: the second sees the first's effect (R16.7).
   */
  async lockAndBalance(tx: Tx, accountId: string): Promise<bigint> {
    await tx.$queryRaw`SELECT "id" FROM "ledger_accounts" WHERE "id" = ${accountId}::uuid FOR UPDATE`;
    return ledger.balance(accountId, tx);
  },

  async balance(accountId: string, tx: Tx | typeof prisma = prisma): Promise<bigint> {
    const rows = await tx.$queryRaw<{ balance: bigint | null }[]>`
      SELECT COALESCE(SUM(CASE WHEN "direction" = 'credit' THEN "amount_minor" ELSE -"amount_minor" END), 0)::bigint AS balance
      FROM "ledger_entries" WHERE "account_id" = ${accountId}::uuid`;
    return BigInt(rows[0]?.balance ?? 0);
  },

  // ---------------------------------------------------------------- postings

  /**
   * Posts a balanced transaction. Must be called inside a `$transaction` so the header,
   * the legs and the caller's domain rows commit or roll back together (R09.3).
   */
  async post(tx: Tx, input: PostInput) {
    if (input.amountMinor <= 0n) throw new Error('Ledger amount must be positive');
    const debits = input.legs
      .filter((l) => l.direction === LedgerEntryDirection.DEBIT)
      .reduce((s, l) => s + l.amountMinor, 0n);
    const credits = input.legs
      .filter((l) => l.direction === LedgerEntryDirection.CREDIT)
      .reduce((s, l) => s + l.amountMinor, 0n);
    if (debits !== credits)
      throw new Error(`Unbalanced ledger posting: debits ${debits} ≠ credits ${credits}`);
    if (input.legs.some((l) => l.amountMinor <= 0n))
      throw new Error('Ledger legs must be positive');

    return tx.ledgerTransaction.create({
      data: {
        type: input.type,
        status: LedgerTransactionStatus.COMPLETED,
        amountMinor: input.amountMinor,
        currency: input.currency,
        description: input.description ?? null,
        idempotencyKey: input.idempotencyKey ?? null,
        referenceType: input.referenceType ?? null,
        referenceId: input.referenceId ?? null,
        reversesId: input.reversesId ?? null,
        initiatedById: input.initiatedById ?? null,
        metadata: input.metadata,
        completedAt: new Date(),
        entries: {
          create: input.legs.map((l) => ({
            accountId: l.accountId,
            direction: l.direction,
            amountMinor: l.amountMinor,
          })),
        },
      },
    });
  },

  /** Returns the existing transaction for an idempotency key, or null (R09.4). */
  async findByIdempotencyKey(key: string, tx: Tx | typeof prisma = prisma) {
    return tx.ledgerTransaction.findUnique({ where: { idempotencyKey: key } });
  },

  /**
   * Debits a user's wallet into a competition pool for an entry fee. Throws
   * `WALLET_INSUFFICIENT_FUNDS` (402) when the balance is short; the caller's transaction is
   * rolled back so no partial state can exist.
   */
  async chargeEntryFee(
    tx: Tx,
    params: {
      userId: string;
      competitionId: string;
      amountMinor: bigint;
      currency: string;
      idempotencyKey?: string;
      description: string;
    },
  ) {
    const [wallet, account, pool] = await Promise.all([
      tx.wallet.findUnique({ where: { userId: params.userId }, select: { status: true } }),
      ledger.userAccount(params.userId, params.currency, tx),
      ledger.competitionPool(params.competitionId, params.currency, tx),
    ]);
    if (wallet?.status === WalletStatus.FROZEN) {
      throw ApiError.forbidden(ErrorCode.WALLET_FROZEN, 'Your wallet is frozen. Contact support.');
    }
    const balance = await ledger.lockAndBalance(tx, account.id);
    if (balance < params.amountMinor) {
      throw new ApiError(
        402,
        ErrorCode.WALLET_INSUFFICIENT_FUNDS,
        'Insufficient wallet balance for this entry fee.',
        {
          _: [`balance ${balance.toString()} < fee ${params.amountMinor.toString()}`],
        },
      );
    }
    return ledger.post(tx, {
      type: LedgerTransactionType.ENTRY_FEE,
      amountMinor: params.amountMinor,
      currency: params.currency,
      description: params.description,
      idempotencyKey: params.idempotencyKey,
      referenceType: 'competition',
      referenceId: params.competitionId,
      initiatedById: params.userId,
      legs: [
        {
          accountId: account.id,
          direction: LedgerEntryDirection.DEBIT,
          amountMinor: params.amountMinor,
        },
        {
          accountId: pool.id,
          direction: LedgerEntryDirection.CREDIT,
          amountMinor: params.amountMinor,
        },
      ],
    });
  },

  /**
   * Reverses an entry-fee debit (R04.4 refund on leave, R04.5 void reversal). Idempotent per
   * original transaction thanks to the unique `reversesId`.
   */
  async reverseEntryFee(
    tx: Tx,
    params: {
      originalTransactionId: string;
      type: 'refund' | 'void_reversal';
      description: string;
      initiatedById?: string | null;
    },
  ) {
    const original = await tx.ledgerTransaction.findUnique({
      where: { id: params.originalTransactionId },
      include: { entries: true },
    });
    if (!original) throw new Error('Original transaction not found');
    const already = await tx.ledgerTransaction.findUnique({ where: { reversesId: original.id } });
    if (already) return already;

    const legs: LedgerLeg[] = original.entries.map((e) => ({
      accountId: e.accountId,
      direction:
        e.direction === LedgerEntryDirection.DEBIT
          ? LedgerEntryDirection.CREDIT
          : LedgerEntryDirection.DEBIT,
      amountMinor: e.amountMinor,
    }));
    const reversal = await ledger.post(tx, {
      type:
        params.type === 'refund'
          ? LedgerTransactionType.REFUND
          : LedgerTransactionType.VOID_REVERSAL,
      amountMinor: original.amountMinor,
      currency: original.currency,
      description: params.description,
      referenceType: original.referenceType ?? undefined,
      referenceId: original.referenceId ?? undefined,
      reversesId: original.id,
      initiatedById: params.initiatedById ?? null,
      legs,
    });
    await tx.ledgerTransaction.update({
      where: { id: original.id },
      data: { status: LedgerTransactionStatus.REVERSED },
    });
    return reversal;
  },

  /** Admin credit/debit against the external account (manual top-up while no gateway is connected). */
  async adjust(
    tx: Tx,
    params: {
      userId: string;
      amountMinor: bigint;
      currency: string;
      reason: string;
      adminId: string;
      idempotencyKey?: string;
    },
  ) {
    const [account, external] = await Promise.all([
      ledger.userAccount(params.userId, params.currency, tx),
      ledger.externalAccount(params.currency, tx),
    ]);
    const credit = params.amountMinor > 0n;
    const abs = credit ? params.amountMinor : -params.amountMinor;
    if (!credit) {
      const balance = await ledger.lockAndBalance(tx, account.id);
      if (balance < abs)
        throw new ApiError(
          402,
          ErrorCode.WALLET_INSUFFICIENT_FUNDS,
          'Debit exceeds the wallet balance.',
        );
    }
    return ledger.post(tx, {
      type: LedgerTransactionType.ADJUSTMENT,
      amountMinor: abs,
      currency: params.currency,
      description: params.reason,
      idempotencyKey: params.idempotencyKey,
      referenceType: 'admin_adjustment',
      initiatedById: params.adminId,
      metadata: { adminId: params.adminId, direction: credit ? 'credit' : 'debit' },
      legs: credit
        ? [
            { accountId: external.id, direction: LedgerEntryDirection.DEBIT, amountMinor: abs },
            { accountId: account.id, direction: LedgerEntryDirection.CREDIT, amountMinor: abs },
          ]
        : [
            { accountId: account.id, direction: LedgerEntryDirection.DEBIT, amountMinor: abs },
            { accountId: external.id, direction: LedgerEntryDirection.CREDIT, amountMinor: abs },
          ],
    });
  },

  // ---------------------------------------------------------------- read models

  async walletSummary(userId: string, recentLimit = 10): Promise<WalletSummary> {
    const wallet = await prisma.wallet.upsert({
      where: { userId },
      update: {},
      create: { userId, currency: DEFAULT_CURRENCY },
    });
    const account = await ledger.userAccount(userId, wallet.currency);
    const [totals, recent] = await Promise.all([
      prisma.ledgerEntry.groupBy({
        by: ['direction'],
        where: { accountId: account.id },
        _sum: { amountMinor: true },
      }),
      ledger.history(userId, 1, recentLimit),
    ]);
    const credits =
      totals.find((t) => t.direction === LedgerEntryDirection.CREDIT)?._sum.amountMinor ?? 0n;
    const debits =
      totals.find((t) => t.direction === LedgerEntryDirection.DEBIT)?._sum.amountMinor ?? 0n;
    return {
      currency: wallet.currency,
      status: wallet.status,
      balance: money(credits - debits, wallet.currency),
      totalCredits: money(credits, wallet.currency),
      totalDebits: money(debits, wallet.currency),
      recent: recent.items,
    };
  },

  async history(
    userId: string,
    page: number,
    limit: number,
  ): Promise<{ items: WalletTransactionItem[]; total: number }> {
    const account = await ledger.userAccount(userId);
    const where: Prisma.LedgerEntryWhereInput = { accountId: account.id };
    const [rows, total] = await Promise.all([
      prisma.ledgerEntry.findMany({
        where,
        include: { transaction: true },
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
      prisma.ledgerEntry.count({ where }),
    ]);
    return {
      total,
      items: rows.map((e) => ledger.toItem(e.transaction, e.direction, e.amountMinor)),
    };
  },

  toItem(
    t: Prisma.LedgerTransactionGetPayload<object>,
    direction: LedgerEntryDirection,
    amountMinor: bigint,
  ): WalletTransactionItem {
    return {
      id: t.id,
      reference: `TXN·${String(t.txnNumber).padStart(5, '0')}`,
      type: t.type,
      status: t.status,
      signedAmountMinor: `${direction === LedgerEntryDirection.CREDIT ? '' : '-'}${amountMinor.toString()}`,
      currency: t.currency,
      description: t.description,
      referenceType: t.referenceType,
      referenceId: t.referenceId,
      createdAt: t.createdAt.toISOString(),
    };
  },
};
