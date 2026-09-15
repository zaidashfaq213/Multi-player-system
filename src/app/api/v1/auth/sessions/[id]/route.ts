import { route } from '@/server/http/route';
import { sessions } from '@/server/auth/sessions';
import { audit } from '@/server/audit/audit';
import { AuditActorType } from '@/shared/enums';

/** R02.11 — revoke an individual session. */
export const DELETE = route<undefined, undefined, { id: string }>(
  {
    allowUnverified: true,
    openapi: {
      method: 'delete',
      path: '/auth/sessions/{id}',
      tag: 'Auth',
      summary: 'Revoke one session',
    },
  },
  async (ctx) => {
    await sessions.revoke(ctx.params.id, ctx.user!.id, 'user_revoked');
    audit.log({
      actorType: AuditActorType.USER,
      actorUserId: ctx.user!.id,
      action: 'auth.session.revoke',
      targetType: 'session',
      targetId: ctx.params.id,
      client: ctx.client,
    });
    return ctx.noContent();
  },
);
