import 'server-only';
import { prisma } from '@/server/db/prisma';
import { audit } from '@/server/audit/audit';
import type { AuthenticatedUser, ClientMeta } from '@/server/http/context';
import { AuditActorType } from '@/shared/enums';
import type { UserProfile } from '@/shared/api';
import type { UpdateProfileInput } from '@/shared/validation';
import { getProfileById } from './profile';

export const usersService = {
  /** R02.7 — display name, bio, country. Username and email changes are deliberately not self-service. */
  async updateProfile(
    user: AuthenticatedUser,
    input: UpdateProfileInput,
    client: ClientMeta,
  ): Promise<UserProfile> {
    const before = await prisma.user.findUnique({
      where: { id: user.id },
      select: { displayName: true, bio: true, country: true },
    });
    await prisma.user.update({ where: { id: user.id }, data: input });
    audit.log({
      actorType: AuditActorType.USER,
      actorUserId: user.id,
      action: 'user.profile.update',
      targetType: 'user',
      targetId: user.id,
      before: before ?? undefined,
      after: input,
      client,
    });
    return getProfileById(user.id, true);
  },
};
