import 'dotenv/config';
import { defineConfig, env } from 'prisma/config';

/**
 * Prisma 7 configuration. The datasource URL is read from the environment (never committed —
 * R16.8). `prisma migrate dev` provisions a temporary shadow database itself (the Docker
 * `club` user is a superuser); set SHADOW_DATABASE_URL only on hosts that forbid CREATEDB.
 */
export default defineConfig({
  schema: 'prisma/schema.prisma',
  datasource: {
    url: env('DATABASE_URL'),
    shadowDatabaseUrl: process.env.SHADOW_DATABASE_URL,
  },
  migrations: {
    path: 'prisma/migrations',
    seed: 'tsx prisma/seed.ts',
  },
});
