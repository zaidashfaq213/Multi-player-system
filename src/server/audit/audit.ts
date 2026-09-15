import 'server-only';
import { prisma, type Prisma } from '@/server/db/prisma';
import { logger } from '@/server/http/logger';
import type { ClientMeta } from '@/server/http/context';
import type { AuditActorType } from '@/shared/enums';

export interface AuditEntry {
  actorType: AuditActorType;
  actorUserId?: string | null;
  /** Dotted verb: "auth.login", "admin.user.role.change", … */
  action: string;
  targetType?: string;
  targetId?: string;
  before?: Prisma.InputJsonValue;
  after?: Prisma.InputJsonValue;
  reason?: string | null;
  client?: Pick<ClientMeta, 'ip' | 'userAgent' | 'requestId'> | null;
}

/**
 * Append-only audit trail (R13.8). The table has a trigger that rejects UPDATE/DELETE.
 * `record` is awaited when the caller needs the guarantee (admin actions, inside the same
 * transaction); `log` is fire-and-forget for high-volume auth events.
 */
export const audit = {
  async record(entry: AuditEntry, tx?: Prisma.TransactionClient): Promise<void> {
    const db = tx ?? prisma;
    await db.auditLog.create({
      data: {
        actorType: entry.actorType,
        actorUserId: entry.actorUserId ?? null,
        action: entry.action,
        targetType: entry.targetType ?? null,
        targetId: entry.targetId ?? null,
        before: entry.before ?? undefined,
        after: entry.after ?? undefined,
        reason: entry.reason ?? null,
        ipAddress: entry.client?.ip ?? null,
        userAgent: entry.client?.userAgent?.slice(0, 512) ?? null,
        requestId: entry.client?.requestId ?? null,
      },
    });
  },

  log(entry: AuditEntry): void {
    void audit
      .record(entry)
      .catch((err: Error) =>
        logger.error('audit write failed', { action: entry.action, error: err.message }),
      );
  },
};
