# Milestone 1 — Foundation & Architecture (Days 1–8)

Status: **delivered for client review**. Every deliverable in the Milestone Schedule and every M1-tagged requirement in the SRS is listed below with where it lives and how it was verified.

## Deliverables (Milestone Schedule)

| Deliverable            | Delivered                                                                                                                                                                                                                  |
| ---------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Project setup          | Git repository; GitHub Actions CI (`.github/workflows/ci.yml`: lint → typecheck → migrate → seed → unit tests → build → API tests); `Dockerfile`; staging stack with automatic SSL (`infra/docker-compose.staging.yml` + Caddy); `.env.example` documenting every variable |
| Database schema        | `prisma/schema.prisma` — 25 tables: users, sessions, refresh/verification/reset tokens, clubs, roster memberships, competitions (+ status events, per-competition club standings), matches, player scores, questions, wallets, ledger accounts/transactions/entries, audit logs, notifications (+ preferences, device tokens), platform settings, content pages, announcements. Migration `20260914185904_init` adds partial unique indexes, immutability triggers, the balance view and check constraints |
| API foundation         | Versioned `/api/v1` Route Handlers through one `route()` pipeline: request ids, global + per-route rate limiting, auth, roles, zod validation, uniform error envelope, structured request logs. OpenAPI 3.1 + Swagger UI at `/api/v1/docs` (27 operations) |
| Authentication system  | Register · email verification (24 h, resend) · login · logout · logout-all · JWT access (15 min) + rotating refresh (30 d, reuse detection) · forgot/reset password (1 h, all sessions invalidated) · change password · rate limiting and lockout on auth routes |
| Role system            | `player` / `club_admin` / `platform_admin`; `roles` guard on every route that needs it; `platform_admin` cannot be granted from the API (DB-only by design); admin role assignment with mandatory audited reason |
| Design system          | Tailwind v4 tokens (colour, type scale, spacing, radius) in `src/app/globals.css`, light **and** dark themes (system default + toggle); component library `src/components/ui`; applied to landing, clubs, club detail, rules, register/login/verify/forgot/reset, dashboard, settings (profile · security & sessions), admin dashboard and admin users |
| Staging URL            | Stack is ready (`docs/DEPLOYMENT.md`); needs the client's VPS credentials + DNS (Day-0 dependency in the schedule) to go live |

## SRS coverage — REQ-01, REQ-02, REQ-16/17 (M1 items)

| Req    | Requirement                              | Status | Evidence                                                                                                   |
| ------ | ---------------------------------------- | :----: | ---------------------------------------------------------------------------------------------------------- |
| R01.1  | Node.js + TypeScript, strictly typed     |   ✅   | `tsc --noEmit` clean; no JS in `src/`                                                                       |
| R01.2  | NestJS module-per-domain                 |  ⚠️   | **Substituted with Next.js Route Handlers** (developer decision). Same layering: `src/app/api/v1/*` (controllers) → `src/server/*` (services). See ARCHITECTURE.md |
| R01.3  | PostgreSQL, transactions for money       |   ✅   | Prisma `$transaction` around registration/wallet creation; ledger tables + triggers ready                   |
| R01.4  | Redis for rate limits / sessions / pub-sub |  ✅   | `src/server/redis`; rate limits + revocation + auth snapshots live in Redis today                          |
| R01.5  | Socket.IO                                |   ⏳   | Decision fixed; implementation is M3. Runs as a Node process next to Next.js sharing Redis (adapter)        |
| R01.6  | REST under `/api/v1`, OpenAPI            |   ✅   | `/api/v1/openapi.json`, `/api/v1/docs`                                                                      |
| R01.7  | Next.js SSR public, CSR dashboard        |   ✅   | `(public)` server-rendered; app/admin screens hydrate client components                                     |
| R01.8  | Tailwind, tokens, dark primary           |   ✅   | `globals.css`; dark + light verified by screenshot                                                          |
| R01.11 | Client-owned hosting, staging ≠ prod     |   ✅   | Compose stack + docs; awaiting client account                                                              |
| R01.12 | S3-compatible storage, signed URLs       |   ✅   | `src/server/storage/s3.ts` (signed or CDN URLs); local driver for dev                                       |
| R01.13 | Git, client-owned, branches              |   ✅   | CI runs on `main` and `staging`; feature branches via PR                                                    |
| R02.1  | Registration fields + rules              |   ✅   | `registerSchema`; unique citext email/username; 18+ DOB check                                               |
| R02.2  | Email verification 24 h, restricted, resend |  ✅  | `/auth/verify-email`, `/auth/resend-verification`; unverified blocked except allow-listed routes            |
| R02.3  | Login, 15 min access, 30 d httpOnly refresh, generic error | ✅ | Verified: identical message for unknown email vs wrong password                                    |
| R02.4  | Reset flow 1 h, old sessions invalidated |   ✅   | Verified: old password rejected, sessions revoked, notice email sent                                        |
| R02.5  | Rotation + reuse detection               |   ✅   | Verified: replaying a consumed token revokes every session (`AUTH_REFRESH_REUSE_DETECTED`)                  |
| R02.6  | Logout / logout all                      |   ✅   | Cookies cleared; Redis revocation makes the JWT dead immediately                                            |
| R02.7  | Profile fields                           |   ✅   | `UserProfile` contract incl. current club + all-time stats (computed from immutable score rows)              |
| R02.8  | Avatar ≤ 5 MB → 256/64 px, S3, old deleted |  ✅  | Verified with a real PNG and a fake one (rejected as `UPLOAD_INVALID_IMAGE`)                                |
| R02.9  | Three roles, guards, no self-escalation  |   ✅   | Verified: player → `AUTH_FORBIDDEN_ROLE` on `/admin/users`; API refuses to grant `platform_admin`           |
| R02.10 | Login 5/15 min → 30 min lock; reg 3/h/IP; reset 3/h/email | ✅ | Verified lockout with `Retry-After: 1800`                                                        |
| R02.11 | Sessions list, revoke one, admin revoke all | ✅  | Device label from UA, IP, approx. location from edge headers; verified                                     |
| R16.1  | bcrypt 12, never returned/logged         |   ✅   | Global Prisma `omit`; hash selected only in the auth service                                                |
| R16.2  | HTTPS, HSTS, WSS                         |   ✅   | HSTS + security headers in `next.config.ts`; Caddy Let's Encrypt in staging stack                           |
| R16.3  | DTO validation, parameterised queries    |   ✅   | zod at the route layer; Prisma; the one raw aggregate uses tagged-template parameters                       |
| R16.4  | Strict CORS allow-list                   |   ✅   | `src/proxy.ts`; never `*`                                                                                   |
| R16.5  | Global rate limit in Redis               |   ✅   | 100/min/IP default, tighter per-route limits                                                                |
| R16.8  | Secrets in env, never committed          |   ✅   | `.env*` ignored; boot fails on missing/weak secrets                                                         |
| R17.1  | Stateless API                            |   ✅   | No in-memory state; Redis for all cross-request coordination                                                |

Also included ahead of schedule because they share the M1 plumbing: admin user search/list, suspend / ban / restore, manual email verification (R13.1–R13.3 subset), immutable audit log with triggers (R13.8), public club browser + club detail shell (R03.4/R03.5 shell), platform settings table with admin-configurable roster capacity (R03.3/R04.1).

## Verification log (2026-09-15, Docker Postgres 16 + Redis 7)

- `npm run lint`, `npm run typecheck`, `npm run build` — clean.
- `npm test` — 19 unit tests; `API_BASE_URL=http://localhost:3000 npm test` — 26/26 including the live API flow against the production build.
- Manual curl walkthrough (28 checks): validation envelope, register → cookies, duplicate email 409, unverified restrictions, verification link, login generic error, mobile tokens, refresh rotation, reuse detection, lockout + `Retry-After`, forgot/reset, sessions list, change password keeps current device, logout clears cookies, role guard, admin role change with reason, suspend → immediate 401/403, restore, admin revoke-all, audit rows, `DELETE FROM audit_logs` rejected by trigger, OpenAPI 27 paths, Swagger 200, avatar upload/resize/serve + invalid image rejected.
- Page routes: all public pages 200; `/dashboard`, `/admin` redirect to `/login?next=…` when signed out; player hitting `/admin` → `/dashboard?denied=admin`; admin → 200; silent refresh through `proxy.ts` re-issues the access cookie without a redirect.

## Open items / client dependencies

1. **Staging URL** — needs VPS credentials (or authorisation to provision), DNS access and SMTP + S3 credentials (Day-0 dependencies per the schedule). The stack and runbook are ready.
2. **Brand assets** — colour tokens follow the approved mockups (gold on charcoal); logo/wordmark to be dropped into `src/components/ui/logo.tsx` when supplied.
3. **Legal copy** — Terms / Privacy / Rules text is client-supplied; the seeded rules page is a placeholder and becomes admin-editable in M5.
4. **`npm audit`** shows 4 advisories inside Prisma's CLI (dev-time only: Studio's `mysql2`, `deepmerge-ts`); not part of the runtime image. Tracked for the next Prisma release.

## Next: Milestone 2 (Days 9–16)

Club join flow with capacity enforcement and roster lock, competition engine (draft → open → active → completed/voided), atomic entry-fee debit through the ledger, fixture generation (round-robin / knockout), club and competition screens. Client must confirm by Day 8: competition format, fixture format, prize distribution rules.
