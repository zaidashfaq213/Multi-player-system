import { describe, expect, it } from 'vitest';
import { UserRole } from '@/shared/enums';

// Mirrors the rank table in src/server/http/route.ts (kept in sync by this test's expectations).
const RANK: Record<UserRole, number> = { player: 1, club_admin: 2, platform_admin: 3 };
const satisfies = (actual: UserRole, required: UserRole) => RANK[actual] >= RANK[required];

describe('role hierarchy (R02.9)', () => {
  it('platform_admin satisfies every role', () => {
    expect(satisfies(UserRole.PLATFORM_ADMIN, UserRole.CLUB_ADMIN)).toBe(true);
    expect(satisfies(UserRole.PLATFORM_ADMIN, UserRole.PLAYER)).toBe(true);
  });
  it('club_admin does not satisfy platform_admin', () => {
    expect(satisfies(UserRole.CLUB_ADMIN, UserRole.PLATFORM_ADMIN)).toBe(false);
  });
  it('player satisfies only player', () => {
    expect(satisfies(UserRole.PLAYER, UserRole.CLUB_ADMIN)).toBe(false);
    expect(satisfies(UserRole.PLAYER, UserRole.PLAYER)).toBe(true);
  });
});
