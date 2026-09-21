import { route } from '@/server/http/route';
import { ledger } from '@/server/ledger/ledger';

/** R09.5 (basic) — balance + recent movements. Full statement/export lands in M4. */
export const GET = route(
  {
    allowUnverified: true,
    openapi: {
      method: 'get',
      path: '/wallet',
      tag: 'Wallet',
      summary: 'Wallet balance and recent transactions',
    },
  },
  async (ctx) => ctx.json({ wallet: await ledger.walletSummary(ctx.user!.id) }),
);
