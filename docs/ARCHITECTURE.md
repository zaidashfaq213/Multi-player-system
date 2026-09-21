# Architecture

## Overview

One Next.js 16 application serves three surfaces from a single codebase and a single database:

| Surface              | Where                              | Rendering                                                   |
| -------------------- | ---------------------------------- | ----------------------------------------------------------- |
| Public site          | `src/app/(public)`                 | Server Components (SSR, SEO-ready)                          |
| Player app           | `src/app/(app)`, `src/app/(auth)`  | Server Components + client forms                            |
| Admin back office    | `src/app/admin`                    | Server Components + client tables                           |
| REST API `/api/v1`   | `src/app/api/v1/**/route.ts`       | Route Handlers (Node.js runtime)                            |
| Real-time (M3)       | Socket.IO process sharing Redis    | Persistent WebSocket; Redis adapter for multi-instance      |

The mobile apps (M6–M7) consume the same `/api/v1` REST API and the same Socket.IO layer, and import the same TypeScript contracts from `src/shared`.

```
 Browser / Mobile
      │  HTTPS (Caddy, Let's Encrypt)
      ▼
 ┌─────────────────────────────── Next.js ───────────────────────────────┐
 │ proxy.ts  → CORS allow-list · page auth redirects · silent refresh    │
 │ route()   → rate limit · auth · roles · validation · error envelope   │
 │ services  → src/server/{auth,users,admin,clubs,audit,mail,storage}    │
 └───────────────┬───────────────────────────────┬────────────────────────┘
                 │ Prisma (pg driver adapter)    │ ioredis
                 ▼                               ▼
           PostgreSQL 16                     Redis 7
     (source of truth, ACID)     (rate limits · session revocation · auth
                                  snapshots · M3+: rooms, queues, leaderboards)
```

## Request pipeline (`src/server/http/route.ts`)

Every Route Handler is declared with `route(options, handler)`. The wrapper applies, in order:

1. **Request id** — honours an inbound `X-Request-Id`, otherwise generates one; echoed on the response and in every log line and audit row.
2. **Global rate limit** — fixed 60-second window per IP in Redis (`RATE_LIMIT_GLOBAL_PER_MINUTE`, default 100). Works across instances (R16.5).
3. **Authentication** — `Authorization: Bearer` (mobile / API clients) or the `club_access` httpOnly cookie (web). Rejects revoked sessions and banned/suspended accounts (see below).
4. **Per-route rate limit** — e.g. registration 3/hour/IP (R02.10).
5. **Authorization** — `roles: [...]` with the hierarchy `platform_admin ⊃ club_admin ⊃ player` (R02.9); unverified accounts are blocked unless the route sets `allowUnverified` (R02.2).
6. **Validation** — zod schemas from `src/shared/validation` for body and query (R16.3). The same schemas power the web forms.
7. **Handler** — business logic in `src/server/*` services.
8. **Error envelope** — every error is `{ statusCode, code, message, details?, requestId, timestamp, path }`; unknown errors are logged with the request id and returned as a generic 500.
9. **Structured log** — one JSON line per request (method, path, status, duration, ip, userId, requestId).

Routes that declare `openapi` metadata are collected into the OpenAPI 3.1 document at `/api/v1/openapi.json` (Swagger UI at `/api/v1/docs`).

## Authentication & sessions (REQ-02)

- **Access token** — HS256 JWT, 15 minutes, payload `{ sub: userId, sid: sessionId, role }`. Web: httpOnly `club_access` cookie. Mobile: JSON body, stored in the device keychain.
- **Refresh token** — 256-bit opaque token, 30 days, stored **hashed** (`refresh_tokens.token_hash`). Web: httpOnly `club_refresh` cookie. Mobile: JSON body.
- **Rotation** — every `/auth/refresh` consumes the presented token (`used_at`) and issues a successor in the same session. Concurrent refreshes are safe: only the first conditional update wins.
- **Reuse detection** — presenting a consumed token proves replay; all of the user's sessions are revoked and an audit row `auth.refresh.reuse_detected` is written (R02.5).
- **Immediate revocation while stateless** — logout/revoke writes `auth:revoked:<sid>` to Redis for the access-token lifetime, so a still-valid JWT is rejected on the next request. A per-user auth snapshot (`auth:user:<id>`, 60 s) carries role/status/verified for the guard without a DB hit and is invalidated on any change.
- **Silent refresh on pages** — `src/proxy.ts` sees an expired access cookie + valid refresh cookie, calls `/auth/refresh` server-side, forwards the rotated cookies, and continues rendering. Users never see a login flash.
- **Lockout** — 5 failed logins per 15 min per IP → 30-minute lock (`Retry-After` header). Login timing is equalised for unknown accounts.
- **Password reset** — 1-hour hashed token; success revokes every session and emails a notice. Authenticated password change keeps the current session and revokes the rest.
- **Passwords** — bcrypt cost 12. `passwordHash` is omitted from the Prisma client globally and only selected inside `src/server/auth/service.ts` (R16.1).

## Data model (`prisma/schema.prisma`)

25 tables across identity (`users`, `sessions`, `refresh_tokens`, verification/reset tokens), clubs & rosters (`clubs`, `roster_memberships`), competitions (`competitions`, `competition_status_events`, `competition_clubs`), matches & scoring (`matches`, `player_scores`, `questions`), finance (`wallets`, `ledger_accounts`, `ledger_transactions`, `ledger_entries`), and platform (`audit_logs`, `notifications`, `notification_preferences`, `device_tokens`, `platform_settings`, `content_pages`, `announcements`).

Rules encoded in the database (migration SQL), not just in code:

- `citext` unique email and username.
- Partial unique indexes: one **active** roster seat per player per competition (R03.6); one live score per player per match round (R07.2).
- **Immutability triggers**: `audit_logs` and `ledger_entries` reject UPDATE/DELETE for every role including Platform Admin (R13.8, R09.1); `player_scores` rows can only be linked to a correction row (R07.5).
- `ledger_account_balances` view — balances are always `SUM(credits) − SUM(debits)`; never a stored column (R09.1).
- Money is `BigInt` minor units + ISO currency; fees are basis points. No floats.
- Check constraints on amounts, fee ranges, roster capacities, colour and country formats.

## Competition engine (REQ-03 / 04 / 05)

- `src/server/competitions/engine.ts` — pure functions: round-robin (circle method, 1–2 legs, round cap), knockout bracket (seeding, byes, next-round builder), round scheduling, standings aggregation and tie-break ranking. No I/O; covered by `tests/unit/engine.test.ts`.
- `src/server/competitions/service.ts` — reads (list/detail/fixtures), admin create/update with field locks, and the lifecycle: `open` enrols clubs + creates the pool ledger account; `activate` validates minimum rosters, locks, seeds and writes fixtures; `complete` recomputes standings and marks the champion; `void` reverses every entry fee.
- `src/server/competitions/entries.ts` — join / leave / captain-remove / admin-transfer / fixture edit. Join runs in a single transaction: `SELECT … FOR UPDATE` on the `competition_clubs` row (capacity), then the ledger debit (which locks the wallet account and checks the balance), then the membership insert. Duplicate seats are impossible by index; the 11th join sees 10 and gets `409 CLUB_FULL`.
- `src/server/ledger/ledger.ts` — double-entry postings, reversals (`reversesId`), idempotency keys, balances under lock, wallet read models. Accounts: `user:<id>:<ccy>`, `pool:<competitionId>`, `platform:revenue:<ccy>`, `external:<ccy>`.

## Object storage (R01.12)

`src/server/storage` exposes a provider interface with two drivers: `local` (development, served by `/api/v1/files/*`) and `s3` (any S3-compatible bucket; public CDN URL or 1-hour signed URLs). Avatars are re-encoded with `sharp` to 256 px + 64 px WebP; the previous objects are deleted after the swap (R02.8).

## Scalability posture (R17.1)

The Next.js process holds no session state — everything lives in PostgreSQL or Redis — so adding instances behind the load balancer needs no code change. Redis is already the coordination point that Socket.IO's adapter, matchmaking queues and leaderboard sorted sets will use from M3/M4.

## Deviations from the SRS agreed with the developer

- **NestJS → Next.js Route Handlers** (R01.2). Same layering (controller ≈ route file, service ≈ `src/server/*`), same REST contract, same Swagger output. Rationale: one runtime for web + API, fewer moving parts for a small team.
- **TypeORM → Prisma 7** (R16.3). Parameterised queries throughout; hand-written SQL is limited to the migration files and one aggregate query, all parameterised.
