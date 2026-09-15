import 'server-only';
import { cookies } from 'next/headers';
import { cache } from 'react';
import { ACCESS_COOKIE_NAME } from '@/shared/constants';
import type { UserProfile } from '@/shared/api';
import type { AuthenticatedUser } from '@/server/http/context';
import { authenticateToken } from './guard';
import { getProfileById } from '@/server/users/profile';

/**
 * Server Component helpers. Deduplicated per request with React `cache` so layouts and pages
 * can each call them without extra work.
 */
export const getCurrentAuth = cache(async (): Promise<AuthenticatedUser | null> => {
  const token = (await cookies()).get(ACCESS_COOKIE_NAME)?.value;
  if (!token) return null;
  try {
    return await authenticateToken(token);
  } catch {
    return null;
  }
});

export const getCurrentUser = cache(async (): Promise<UserProfile | null> => {
  const auth = await getCurrentAuth();
  if (!auth) return null;
  try {
    return await getProfileById(auth.id, true);
  } catch {
    return null;
  }
});
