import { route } from '@/server/http/route';
import { ledger } from '@/server/ledger/ledger';
import { walletHistoryQuerySchema } from '@/shared/validation';

export const GET = route(
  {
    allowUnverified: true,
    query: walletHistoryQuerySchema,
    openapi: {
      method: 'get',
      path: '/wallet/history',
      tag: 'Wallet',
      summary: 'Paginated transaction history',
    },
  },
  async (ctx) => {
    const { items, total } = await ledger.history(ctx.user!.id, ctx.query.page, ctx.query.limit);
    return ctx.json({ items, total, page: ctx.query.page, limit: ctx.query.limit });
  },
);
