import { beforeAll, describe, expect, it } from 'vitest';

/**
 * Milestone 2 API flow against a running server (API_BASE_URL). Exercises the club join flow,
 * capacity under concurrency (R03.3 / R16.7), one-club-per-competition (R03.6), refunds
 * (R04.4), transfers (R04.3), activation + fixtures (R05.4) and void reversal (R04.5).
 */
const ENABLED = !!process.env.API_BASE_URL;
const API = `${(process.env.API_BASE_URL ?? 'http://localhost:3000').replace(/\/$/, '')}/api/v1`;
const ADMIN = {
  email: process.env.SEED_ADMIN_EMAIL ?? 'admin@clubleague.local',
  password: process.env.SEED_ADMIN_PASSWORD ?? 'ChangeMe123',
};

/* eslint-disable @typescript-eslint/no-explicit-any -- untyped API responses in an integration test */
interface Res {
  status: number;
  body: any;
}
async function call(path: string, init: RequestInit & { token?: string } = {}): Promise<Res> {
  const headers: Record<string, string> = {
    'content-type': 'application/json',
    'x-client-type': 'mobile',
  };
  if (init.token) headers.authorization = `Bearer ${init.token}`;
  const res = await fetch(`${API}${path}`, { ...init, headers });
  return { status: res.status, body: res.status === 204 ? null : await res.json() };
}

beforeAll(async () => {
  if (!ENABLED) return;
  const ok = await fetch(`${API}/health`)
    .then((r) => r.ok)
    .catch(() => false);
  if (!ok) throw new Error(`API at ${API} is not reachable`);
});

describe.skipIf(!ENABLED)('competition flow (REQ-03/04/05)', () => {
  const run = Date.now().toString(36);
  let admin = '';
  let slug = '';
  let compId = '';
  let clubA = '';
  let clubB = '';
  const players: { token: string; id: string }[] = [];

  async function player(i: number) {
    const r = await call('/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        email: `m2_${run}_${i}@example.com`,
        username: `m2${run}_${i}`,
        password: 'Str0ngPassword',
        dateOfBirth: '1995-01-01',
      }),
    });
    if (r.status === 429)
      throw new Error('registration rate-limited — clear club:rl:* keys before running');
    expect(r.status).toBe(201);
    await call(`/admin/users/${r.body.user.id}/verify-email`, {
      method: 'POST',
      body: JSON.stringify({ reason: 'test' }),
      token: admin,
    });
    await call(`/admin/users/${r.body.user.id}/wallet`, {
      method: 'POST',
      body: JSON.stringify({ amountMinor: 5000, reason: 'test funds' }),
      token: admin,
    });
    return { token: r.body.accessToken as string, id: r.body.user.id as string };
  }

  it('admin creates and opens a $10 competition', async () => {
    const login = await call('/auth/login', { method: 'POST', body: JSON.stringify(ADMIN) });
    admin = login.body.accessToken;
    const c = await call('/admin/competitions', {
      method: 'POST',
      body: JSON.stringify({
        name: `M2 Test ${run}`,
        entryFeeMinor: 1000,
        platformFeeBps: 1000,
        prizePoolMinor: 0,
        minRosterToStart: 2,
        rosterCapacity: 3,
      }),
      token: admin,
    });
    expect(c.status).toBe(201);
    slug = c.body.competition.slug;
    compId = c.body.competition.id;
    const open = await call(`/admin/competitions/${compId}/transition`, {
      method: 'POST',
      body: JSON.stringify({ to: 'open', reason: 'open for test' }),
      token: admin,
    });
    expect(open.body.competition.status).toBe('open');
    expect(open.body.competition.entryOpen).toBe(true);
    const clubs = await call('/clubs');
    clubA = clubs.body.clubs.find((x: any) => x.letter === 'A').id;
    clubB = clubs.body.clubs.find((x: any) => x.letter === 'B').id;
  });

  it('6 players race for 3 seats → exactly 3 succeed, 3 get CLUB_FULL', async () => {
    for (let i = 0; i < 6; i++) players.push(await player(i));
    const results = await Promise.all(
      players.map((p) =>
        call(`/competitions/${slug}/join`, {
          method: 'POST',
          body: JSON.stringify({ clubId: clubA }),
          token: p.token,
        }),
      ),
    );
    const ok = results.filter((r) => r.status === 201);
    const full = results.filter((r) => r.status === 409 && r.body.code === 'CLUB_FULL');
    expect(ok).toHaveLength(3);
    expect(full).toHaveLength(3);
    for (const r of ok) expect(r.body.wallet.balance.minor).toBe('4000');
  });

  it('a seated player cannot join a second club; an unseated one can join B and leave for a refund', async () => {
    const entered = (
      await Promise.all(
        players.map(async (p) => ({
          p,
          d: (await call(`/competitions/${slug}`, { token: p.token })).body.competition.myEntry,
        })),
      )
    ).filter((x) => x.d);
    const free = players.find((p) => !entered.some((e) => e.p.id === p.id))!;
    const dup = await call(`/competitions/${slug}/join`, {
      method: 'POST',
      body: JSON.stringify({ clubId: clubB }),
      token: entered[0]!.p.token,
    });
    expect(dup.body.code).toBe('COMPETITION_ALREADY_ENTERED');

    const joinB = await call(`/competitions/${slug}/join`, {
      method: 'POST',
      body: JSON.stringify({ clubId: clubB }),
      token: free.token,
    });
    expect(joinB.status).toBe(201);
    const leave = await call(`/competitions/${slug}/leave`, {
      method: 'POST',
      body: JSON.stringify({ reason: 'test' }),
      token: free.token,
    });
    expect(leave.body.refunded).toBe(true);
    const wallet = await call('/wallet', { token: free.token });
    expect(wallet.body.wallet.balance.minor).toBe('5000');
    expect(wallet.body.wallet.recent.map((t: any) => t.type)).toEqual([
      'refund',
      'entry_fee',
      'adjustment',
    ]);
  });

  it('admin transfers a player A→B keeping the entry transaction', async () => {
    const detail = await call(`/admin/competitions/${compId}`, { token: admin });
    const a = detail.body.competition.standings.find((s: any) => s.club.letter === 'A');
    expect(a.seatsFilled).toBe(3);
    const entered = (
      await Promise.all(
        players.map(async (p) => ({
          p,
          d: (await call(`/competitions/${slug}`, { token: p.token })).body.competition.myEntry,
        })),
      )
    ).filter((x) => x.d && x.d.club.letter === 'A');
    const t = await call(`/admin/competitions/${compId}/transfer`, {
      method: 'POST',
      body: JSON.stringify({ userId: entered[0]!.p.id, toClubId: clubB, reason: 'test transfer' }),
      token: admin,
    });
    expect(t.status).toBe(200);
    expect(t.body.entry.club.letter).toBe('B');
    expect(t.body.entry.entryTransactionRef).toMatch(/^TXN·\d{5}$/);
  });

  it('activation locks rosters and generates fixtures; joins are refused afterwards', async () => {
    const act = await call(`/admin/competitions/${compId}/transition`, {
      method: 'POST',
      body: JSON.stringify({ to: 'active', reason: 'start', allowPartialRosters: true }),
      token: admin,
    });
    expect(act.body.competition.status).toBe('active');
    expect(act.body.competition.rosterLocked).toBe(true);
    expect(act.body.competition.fixtures.length).toBeGreaterThan(0);
    const free = players[5]!;
    const late = await call(`/competitions/${slug}/join`, {
      method: 'POST',
      body: JSON.stringify({ clubId: clubB }),
      token: free.token,
    });
    expect([409]).toContain(late.status);
  });

  it('void reverses every entry fee', async () => {
    const v = await call(`/admin/competitions/${compId}/transition`, {
      method: 'POST',
      body: JSON.stringify({ to: 'voided', reason: 'test void' }),
      token: admin,
    });
    expect(v.body.competition.status).toBe('voided');
    for (const p of players) {
      const w = await call('/wallet', { token: p.token });
      expect(w.body.wallet.balance.minor).toBe('5000');
    }
  });
});
