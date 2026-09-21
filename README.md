# A — Z Club League

Competitive Multiplayer Club Platform — 26 clubs (A–Z), 10 players each, head-to-head knowledge battles with live club scoring.

Full-stack **Next.js 16** (App Router): the player site, the admin back office and the versioned REST API (`/api/v1`) run in one deployable, backed by **PostgreSQL** (Prisma 7), **Redis** and — from Milestone 3 — **Socket.IO** for live matches.

## Quick start

```bash
# 1. Infrastructure (Postgres 16 + Redis 7)
npm run infra:up                # docker compose -f infra/docker-compose.yml up -d

# 2. Environment
cp .env.example .env            # defaults match the compose file; set JWT_ACCESS_SECRET

# 3. Install, migrate, seed (26 clubs, settings, rules page, first Platform Admin)
npm install
npm run db:deploy
npm run db:seed

# 4. Run
npm run dev                     # http://localhost:3000
```

Sign in as the seeded admin (`SEED_ADMIN_EMAIL` / `SEED_ADMIN_PASSWORD` from `.env`) to reach `/admin`.
In development, emails (verification links, password resets) are printed to the terminal (`MAIL_TRANSPORT=console`).

| URL                    | What                                              |
| ---------------------- | ------------------------------------------------- |
| `/`                    | Public landing page + the 26 clubs                |
| `/register` `/login`   | Player onboarding                                 |
| `/dashboard`           | Player home (requires sign-in)                    |
| `/settings`            | Profile, avatar, password, active sessions        |
| `/clubs` `/competitions` | Club browser, competition lobby, entry flow     |
| `/wallet`              | Balance and ledger                                |
| `/admin`               | Back office: users, competitions, clubs, settings |
| `/api/v1/docs`         | Swagger UI — every endpoint, try-it-out           |
| `/api/v1/openapi.json` | OpenAPI 3.1 document                              |
| `/api/v1/health`       | Liveness + DB/Redis check                         |

## Scripts

| Script                | Purpose                                                  |
| --------------------- | -------------------------------------------------------- |
| `npm run dev`         | Next.js dev server                                       |
| `npm run build`       | `prisma generate` + production build                     |
| `npm start`           | Serve the production build                               |
| `npm run lint`        | ESLint                                                   |
| `npm run typecheck`   | `tsc --noEmit`                                           |
| `npm test`            | Vitest unit tests (add `API_BASE_URL=…` to run API tests; start the server with `RATE_LIMIT_DISABLED=true` for those) |
| `npm run db:migrate`  | Create/apply a migration in development                  |
| `npm run db:deploy`   | Apply pending migrations (staging/production)            |
| `npm run db:seed`     | Idempotent seed                                          |
| `npm run db:studio`   | Prisma Studio                                            |
| `npm run infra:up`    | Start local Postgres + Redis containers                  |

## Project layout

```
prisma/               schema.prisma + migrations (hand-written SQL for triggers, partial indexes, views)
src/app/              routes — (public) site, (auth) screens, (app) player area, admin/, api/v1/
src/server/           backend: config, db, redis, auth, users, admin, audit, mail, storage, openapi
src/shared/           enums, constants, API contracts, zod schemas — shared with web forms and mobile
src/components/       design system (ui/) and feature components
src/proxy.ts          CORS for the API, page auth redirects + silent token refresh
infra/                docker-compose (dev), docker-compose.staging (app + Caddy TLS + Postgres + Redis)
docs/                 architecture, deployment, milestone reports, client reference PDFs
tests/                vitest unit tests + API flow tests
```

See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) and [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md). Milestone notes: [M1 — Foundation](docs/milestones/M1-foundation.md), [M2 — Clubs & Competitions](docs/milestones/M2-clubs-competitions.md).
