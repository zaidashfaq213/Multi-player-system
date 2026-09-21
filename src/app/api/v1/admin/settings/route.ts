import { route } from '@/server/http/route';
import { audit } from '@/server/audit/audit';
import { getPlatformSettings, updatePlatformSettings } from '@/server/settings/settings';
import { AuditActorType, UserRole } from '@/shared/enums';
import { platformSettingsSchema } from '@/shared/validation';
import type { z } from 'zod';

export const GET = route(
  {
    roles: [UserRole.PLATFORM_ADMIN],
    openapi: { method: 'get', path: '/admin/settings', tag: 'Admin', summary: 'Platform settings' },
  },
  async (ctx) => ctx.json({ settings: await getPlatformSettings() }),
);

/** R03.3 / R04.1 — roster capacity, minimum roster and platform fee are configuration, not code. */
export const PATCH = route<z.infer<typeof platformSettingsSchema>>(
  {
    roles: [UserRole.PLATFORM_ADMIN],
    body: platformSettingsSchema,
    openapi: {
      method: 'patch',
      path: '/admin/settings',
      tag: 'Admin',
      summary: 'Update platform settings',
    },
  },
  async (ctx) => {
    const before = await getPlatformSettings();
    const settings = await updatePlatformSettings(ctx.body, ctx.user!.id);
    audit.log({
      actorType: AuditActorType.ADMIN,
      actorUserId: ctx.user!.id,
      action: 'admin.settings.update',
      targetType: 'platform_settings',
      before: before as never,
      after: ctx.body as never,
      client: ctx.client,
    });
    return ctx.json({ settings });
  },
);
