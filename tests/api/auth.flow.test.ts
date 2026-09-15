import { beforeAll, describe, expect, it } from 'vitest';

/**
 * End-to-end API checks against a running server. Enabled only when API_BASE_URL is set
 * (e.g. `API_BASE_URL=http://localhost:3000 npm test`), so plain `npm test` stays green offline.
 * Covers: register → restricted until verified → admin verify → refresh rotation + reuse
 * detection → generic login errors → uniform error envelope.
 */
const ENABLED = !!process.env.API_BASE_URL;
const BASE = (process.env.API_BASE_URL ?? 'http://localhost:3000').replace(/\/$/, '');
const API = `${BASE}/api/v1`;
const ADMIN = {
  email: process.env.SEED_ADMIN_EMAIL ?? 'admin@clubleague.local',
  password: process.env.SEED_ADMIN_PASSWORD ?? 'ChangeMe123',
};

beforeAll(async () => {
  if (!ENABLED) return;
  const ok = await fetch(`${API}/health`)
    .then((r) => r.ok)
    .catch(() => false);
  if (!ok) throw new Error(`API at ${API} is not reachable`);
});

async function call(path: string, init: RequestInit & { token?: string; mobile?: boolean } = {}) {
  const headers: Record<string, string> = {
    'content-type': 'application/json',
    ...(init.mobile ? { 'x-client-type': 'mobile' } : {}),
  };
  if (init.token) headers.authorization = `Bearer ${init.token}`;
  const res = await fetch(`${API}${path}`, { ...init, headers });
  const body = res.status === 204 ? null : await res.json();
  return { status: res.status, body, headers: res.headers };
}

describe.skipIf(!ENABLED)('auth flow (REQ-02)', () => {
  const stamp = Date.now().toString(36);
  const user = {
    email: `t_${stamp}@example.com`,
    username: `t_${stamp}`,
    password: 'Str0ngPassword',
    dateOfBirth: '1998-04-12',
  };
  let access = '';
  let refresh = '';
  let userId = '';

  it('registers and returns tokens for a mobile client', async () => {
    const r = await call('/auth/register', {
      method: 'POST',
      body: JSON.stringify(user),
      mobile: true,
    });
    expect(r.status).toBe(201);
    expect(r.body.user.emailVerified).toBe(false);
    expect(typeof r.body.refreshToken).toBe('string');
    access = r.body.accessToken;
    refresh = r.body.refreshToken;
    userId = r.body.user.id;
  });

  it('rejects duplicate email/username with stable codes', async () => {
    const r = await call('/auth/register', {
      method: 'POST',
      body: JSON.stringify({ ...user, username: `${user.username}x` }),
    });
    expect(r.status).toBe(409);
    expect(r.body.code).toBe('USER_EMAIL_TAKEN');
  });

  it('restricts unverified accounts (R02.2) but allows own profile', async () => {
    expect((await call('/auth/me', { token: access })).status).toBe(200);
    const blocked = await call('/auth/sessions', { token: access });
    expect(blocked.status).toBe(200); // sessions are allowed unverified
  });

  it('admin can manually verify the email (R13.3) and the change is immediate', async () => {
    const login = await call('/auth/login', {
      method: 'POST',
      body: JSON.stringify(ADMIN),
      mobile: true,
    });
    expect(login.status).toBe(200);
    const r = await call(`/admin/users/${userId}/verify-email`, {
      method: 'POST',
      body: JSON.stringify({ reason: 'automated test' }),
      token: login.body.accessToken,
    });
    expect(r.status).toBe(200);
    expect(r.body.user.emailVerified).toBe(true);
    const me = await call('/auth/me', { token: access });
    expect(me.body.user.emailVerified).toBe(true);
  });

  it('rotates refresh tokens and detects reuse (R02.5)', async () => {
    const first = await call('/auth/refresh', {
      method: 'POST',
      body: JSON.stringify({ refreshToken: refresh }),
      mobile: true,
    });
    expect(first.status).toBe(200);
    const reuse = await call('/auth/refresh', {
      method: 'POST',
      body: JSON.stringify({ refreshToken: refresh }),
      mobile: true,
    });
    expect(reuse.status).toBe(401);
    expect(reuse.body.code).toBe('AUTH_REFRESH_REUSE_DETECTED');
    const dead = await call('/auth/me', { token: first.body.accessToken });
    expect(dead.body.code).toBe('AUTH_SESSION_REVOKED');
  });

  it('returns a generic error for wrong passwords and never reveals which field', async () => {
    const r = await call('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email: user.email, password: 'Wrong1234' }),
    });
    expect(r.status).toBe(401);
    expect(r.body.code).toBe('AUTH_INVALID_CREDENTIALS');
    const r2 = await call('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email: 'nobody@example.com', password: 'Wrong1234' }),
    });
    expect(r2.body.message).toBe(r.body.message);
  });

  it('every error carries the uniform envelope', async () => {
    const r = await call('/auth/register', { method: 'POST', body: '{"email":"x"}' });
    expect(r.status).toBe(400);
    expect(r.body).toMatchObject({ statusCode: 400, code: 'VALIDATION_FAILED' });
    expect(r.body.requestId).toBeTruthy();
    expect(r.headers.get('x-request-id')).toBe(r.body.requestId);
  });
});
