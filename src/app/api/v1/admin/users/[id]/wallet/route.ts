import { route } from '@/server/http/route';
import { prisma } from '@/server/db/prisma';
import { ApiError, ErrorCode } from '@/server/http/errors';
import { audit } from '@/server/audit/audit';
import { ledger } from '@/server/ledger/ledger';
import { AuditActorType, LedgerEntryDirection, UserRole } from '@/shared/enums';
import { walletAdjustSchema } from '@/shared/validation';
import type { z } from 'zod';

export const GET = route<undefined, undefined, { id: string }>(
  {
    roles: [UserRole.PLATFORM_ADMIN],
    openapi: {
      method: 'get',
      path: '/admin/users/{id}/wallet',
      tag: 'Admin',
      summary: 'A user wallet (admin)',
    },
  },
  async (ctx) => ctx.json({ wallet: await ledger.walletSummary(ctx.params.id, 25) }),
);

/** Manual credit/debit (admin adjustment) until the payment gateway module is commissioned. */
export const POST = route<z.infer<typeof walletAdjustSchema>, undefined, { id: string }>(
  {
    roles: [UserRole.PLATFORM_ADMIN],
    body: walletAdjustSchema,
    openapi: {
      method: 'post',
      path: '/admin/users/{id}/wallet',
      tag: 'Admin',
      summary: 'Credit or debit a wallet (audited adjustment)',
    },
  },
  async (ctx) => {
    const user = await prisma.user.findFirst({
      where: { id: ctx.params.id, deletedAt: null },
      select: { id: true },
    });
    if (!user) throw ApiError.notFound(ErrorCode.USER_NOT_FOUND, 'User not found.');
    const key = ctx.body.idempotencyKey
      ? `adjust:${ctx.params.id}:${ctx.body.idempotencyKey}`
      : undefined;
    if (key) {
      const existing = await ledger.findByIdempotencyKey(key);
      if (existing)
        return ctx.json({
          transaction: ledger.toItem(
            existing,
            ctx.body.amountMinor > 0 ? LedgerEntryDirection.CREDIT : LedgerEntryDirection.DEBIT,
            existing.amountMinor,
          ),
          wallet: await ledger.walletSummary(ctx.params.id),
        });
    }
    const wallet = await prisma.wallet.upsert({
      where: { userId: user.id },
      update: {},
      create: { userId: user.id },
    });
    const txn = await prisma.$transaction(async (tx) => {
      const t = await ledger.adjust(tx, {
        userId: user.id,
        amountMinor: BigInt(ctx.body.amountMinor),
        currency: wallet.currency,
        reason: ctx.body.reason,
        adminId: ctx.user!.id,
        idempotencyKey: key,
      });
      await audit.record(
        {
          actorType: AuditActorType.ADMIN,
          actorUserId: ctx.user!.id,
          action: 'admin.wallet.adjust',
          targetType: 'user',
          targetId: user.id,
          after: { amountMinor: ctx.body.amountMinor, transactionId: t.id },
          reason: ctx.body.reason,
          client: ctx.client,
        },
        tx,
      );
      return t;
    });
    return ctx.json(
      {
        transaction: ledger.toItem(
          txn,
          ctx.body.amountMinor > 0 ? LedgerEntryDirection.CREDIT : LedgerEntryDirection.DEBIT,
          txn.amountMinor,
        ),
        wallet: await ledger.walletSummary(user.id),
      },
      { status: 201 },
    );
  },
);
