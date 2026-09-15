import { createHash, randomBytes } from 'node:crypto';

/** 256-bit URL-safe opaque token (refresh / verification / reset). */
export function generateOpaqueToken(): string {
  return randomBytes(32).toString('base64url');
}

/** Tokens are stored hashed; a DB leak must not yield usable tokens. */
export function sha256(value: string): string {
  return createHash('sha256').update(value).digest('hex');
}
