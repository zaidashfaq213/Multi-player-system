# Deployment — staging & production

The whole platform runs from `infra/docker-compose.staging.yml` on a single client-owned VPS (DigitalOcean / Hetzner / AWS Lightsail — $20–40/month covers the MVP target in R17.5). Growth means more `app` replicas behind the same Caddy, not a rewrite.

## Prerequisites (client-owned, R01.11)

- A Linux VPS (2 vCPU / 4 GB is comfortable) with Docker Engine + Compose plugin.
- A domain with an `A` record pointing at the VPS (`staging.yourdomain.com`). Caddy obtains and renews the Let's Encrypt certificate automatically (R16.2).
- SMTP credentials (SendGrid / Mailgun / SES) for verification and reset emails.
- An S3-compatible bucket (DigitalOcean Spaces, AWS S3, Cloudflare R2) for avatars.

## First deploy

```bash
# on the server
git clone <client-repo> club-league && cd club-league
cp .env.staging.example .env.staging     # fill every value; generate secrets with:
openssl rand -base64 48                  #   JWT_ACCESS_SECRET
openssl rand -base64 32                  #   MAINTENANCE_SECRET, POSTGRES_PASSWORD

docker compose -f infra/docker-compose.staging.yml --env-file .env.staging up -d --build
```

The `app` container runs `prisma migrate deploy` on every start (idempotent) and then serves on port 3000 behind Caddy. Seed once:

```bash
docker compose -f infra/docker-compose.staging.yml exec app npm run db:seed
```

Then sign in with `SEED_ADMIN_EMAIL` / `SEED_ADMIN_PASSWORD` and change the password immediately under **Settings → Security**.

## Updating

```bash
git pull
docker compose -f infra/docker-compose.staging.yml --env-file .env.staging up -d --build
```

Migrations apply automatically; the previous image keeps serving until the new one is healthy (`HEALTHCHECK` on `/api/v1/health`).

## Environment variables

All variables are documented in `.env.example`. Secrets are never committed (R16.8); in production keep them in the host's secret store or the compose `.env.staging` with `chmod 600`.

| Variable                        | Notes                                                                 |
| ------------------------------- | --------------------------------------------------------------------- |
| `APP_ENV`                       | `staging` or `production` — production **requires** `COOKIE_SECURE=true` |
| `APP_PUBLIC_URL`                | `https://…` — used for CORS, emails, OpenAPI                          |
| `TRUST_PROXY`                   | `true` behind Caddy so rate limits see the real client IP             |
| `JWT_ACCESS_SECRET`             | ≥ 32 chars; rotating it signs everyone out                            |
| `RATE_LIMIT_GLOBAL_PER_MINUTE`  | default 100 (R16.5)                                                   |
| `MAINTENANCE_SECRET`            | bearer secret for the cron endpoint below                             |

## Scheduled maintenance

Expired one-time tokens and stale sessions are pruned by:

```
POST https://staging.yourdomain.com/api/v1/internal/maintenance
Authorization: Bearer <MAINTENANCE_SECRET>
```

Run it daily from the host's cron: `0 4 * * * curl -fsS -X POST -H "Authorization: Bearer $MAINTENANCE_SECRET" https://…/api/v1/internal/maintenance`.

## Backups (R17.6, due M8)

`pg_dump` from the `postgres` container to the S3 bucket nightly; the restore drill is documented and tested in Milestone 8.

## Observability

- `GET /api/v1/health` — DB + Redis probes (used by Docker `HEALTHCHECK` and any uptime monitor).
- Request logs are JSON lines on stdout (`docker compose logs -f app`) with `requestId`, `userId`, status and duration — ship them to the client's log service when chosen.
- `X-Request-Id` on every response lets a support ticket be matched to its log lines and audit rows.

## Local development

```bash
npm run infra:up        # Postgres + Redis in Docker
cp .env.example .env    # defaults already point at the compose services
npm install && npm run db:deploy && npm run db:seed && npm run dev
```

Docker Desktop must be running. Emails print to the terminal (`MAIL_TRANSPORT=console`); avatars are written to `./storage`.
