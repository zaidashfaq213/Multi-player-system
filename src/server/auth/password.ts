import 'server-only';
import bcrypt from 'bcrypt';
import { env } from '@/server/config/env';

/** R16.1 — bcrypt, cost 12. */
export function hashPassword(plain: string): Promise<string> {
  return bcrypt.hash(plain, env.BCRYPT_COST);
}

export function verifyPassword(plain: string, hash: string): Promise<boolean> {
  return bcrypt.compare(plain, hash);
}

/**
 * Used when the account does not exist so a login attempt takes the same time either way
 * (prevents user-enumeration through response timing).
 */
const DUMMY_HASH = bcrypt.hashSync('timing-equaliser-password', 12);
export async function burnPasswordCheck(): Promise<void> {
  await bcrypt.compare('not-the-password', DUMMY_HASH);
}
