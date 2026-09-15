import { route } from '@/server/http/route';
import { ApiError, ErrorCode } from '@/server/http/errors';
import { authService } from '@/server/auth/service';
import { removeAvatar, replaceAvatar } from '@/server/users/avatar';
import { audit } from '@/server/audit/audit';
import { AuditActorType } from '@/shared/enums';

/** R02.8 — multipart/form-data with a single `file` field. */
export const PUT = route(
  {
    allowUnverified: true,
    rateLimit: { name: 'avatar', limit: 10, windowSeconds: 3600, by: 'user' },
    openapi: {
      method: 'put',
      path: '/users/me/avatar',
      tag: 'Users',
      summary: 'Upload / replace avatar',
      requestBodyDescription:
        'multipart/form-data with a `file` field (JPEG, PNG or WebP, ≤ 5 MB).',
    },
  },
  async (ctx) => {
    let form: FormData;
    try {
      form = await ctx.req.formData();
    } catch {
      throw ApiError.badRequest(
        ErrorCode.VALIDATION_FAILED,
        'Expected multipart/form-data with a `file` field.',
      );
    }
    const file = form.get('file');
    if (!(file instanceof File))
      throw ApiError.badRequest(ErrorCode.VALIDATION_FAILED, 'Missing `file` field.', {
        file: ['is required'],
      });
    await replaceAvatar(ctx.user!.id, file);
    audit.log({
      actorType: AuditActorType.USER,
      actorUserId: ctx.user!.id,
      action: 'user.avatar.update',
      targetType: 'user',
      targetId: ctx.user!.id,
      client: ctx.client,
    });
    return ctx.json({ user: await authService.me(ctx.user!) });
  },
);

export const DELETE = route(
  {
    allowUnverified: true,
    openapi: { method: 'delete', path: '/users/me/avatar', tag: 'Users', summary: 'Remove avatar' },
  },
  async (ctx) => {
    await removeAvatar(ctx.user!.id);
    audit.log({
      actorType: AuditActorType.USER,
      actorUserId: ctx.user!.id,
      action: 'user.avatar.remove',
      targetType: 'user',
      targetId: ctx.user!.id,
      client: ctx.client,
    });
    return ctx.json({ user: await authService.me(ctx.user!) });
  },
);
