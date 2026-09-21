import 'server-only';
import { z } from 'zod';

/**
 * Every environment variable the server reads, validated once per process (R16.8).
 * Boot fails fast with a readable message when something is missing or malformed.
 */
const bool = z
  .union([z.boolean(), z.string()])
  .transform((v) => (typeof v === 'string' ? ['true', '1', 'yes'].includes(v.toLowerCase()) : v));

const envSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    APP_ENV: z.enum(['development', 'test', 'staging', 'production']).default('development'),
    APP_PUBLIC_URL: z.url().default('http://localhost:3000'),
    CORS_ORIGINS: z.string().default(''),
    TRUST_PROXY: bool.default(false),

    DATABASE_URL: z.string().min(1, 'DATABASE_URL is required'),
    REDIS_URL: z.string().min(1, 'REDIS_URL is required'),

    JWT_ACCESS_SECRET: z.string().min(32, 'JWT_ACCESS_SECRET must be at least 32 characters'),
    JWT_ACCESS_TTL_SECONDS: z.coerce.number().int().min(60).default(900),
    REFRESH_TOKEN_TTL_SECONDS: z.coerce.number().int().min(3600).default(2_592_000),
    COOKIE_DOMAIN: z
      .string()
      .optional()
      .transform((v) => v || undefined),
    COOKIE_SECURE: bool.default(false),
    BCRYPT_COST: z.coerce.number().int().min(10).max(15).default(12),

    RATE_LIMIT_GLOBAL_PER_MINUTE: z.coerce.number().int().min(10).default(100),
    /** Test/CI only — refused in production. */
    RATE_LIMIT_DISABLED: bool.default(false),

    MAIL_TRANSPORT: z.enum(['console', 'smtp']).default('console'),
    MAIL_FROM: z.string().default('Club League <no-reply@clubleague.local>'),
    SMTP_HOST: z
      .string()
      .optional()
      .transform((v) => v || undefined),
    SMTP_PORT: z.coerce.number().int().optional(),
    SMTP_SECURE: bool.default(false),
    SMTP_USER: z
      .string()
      .optional()
      .transform((v) => v || undefined),
    SMTP_PASS: z
      .string()
      .optional()
      .transform((v) => v || undefined),

    STORAGE_DRIVER: z.enum(['local', 's3']).default('local'),
    S3_ENDPOINT: z
      .string()
      .optional()
      .transform((v) => v || undefined),
    S3_REGION: z.string().default('us-east-1'),
    S3_BUCKET: z
      .string()
      .optional()
      .transform((v) => v || undefined),
    S3_ACCESS_KEY_ID: z
      .string()
      .optional()
      .transform((v) => v || undefined),
    S3_SECRET_ACCESS_KEY: z
      .string()
      .optional()
      .transform((v) => v || undefined),
    S3_PUBLIC_BASE_URL: z
      .string()
      .optional()
      .transform((v) => (v ? v.replace(/\/$/, '') : undefined)),
    S3_FORCE_PATH_STYLE: bool.default(true),

    MAINTENANCE_SECRET: z
      .string()
      .optional()
      .transform((v) => v || undefined),
  })
  .superRefine((env, ctx) => {
    if (env.MAIL_TRANSPORT === 'smtp' && !env.SMTP_HOST) {
      ctx.addIssue({
        code: 'custom',
        path: ['SMTP_HOST'],
        message: 'required when MAIL_TRANSPORT=smtp',
      });
    }
    if (env.STORAGE_DRIVER === 's3' && !env.S3_BUCKET) {
      ctx.addIssue({
        code: 'custom',
        path: ['S3_BUCKET'],
        message: 'required when STORAGE_DRIVER=s3',
      });
    }
    if (env.APP_ENV === 'production' && env.RATE_LIMIT_DISABLED) {
      ctx.addIssue({
        code: 'custom',
        path: ['RATE_LIMIT_DISABLED'],
        message: 'cannot be enabled in production (R16.5)',
      });
    }
    if (env.APP_ENV === 'production' && !env.COOKIE_SECURE) {
      ctx.addIssue({
        code: 'custom',
        path: ['COOKIE_SECURE'],
        message: 'must be true in production (R16.2)',
      });
    }
  });

export type Env = z.infer<typeof envSchema>;

function load(): Env {
  const parsed = envSchema.safeParse(process.env);
  if (!parsed.success) {
    const lines = parsed.error.issues.map((i) => `  ${i.path.join('.')}: ${i.message}`).join('\n');
    throw new Error(`Invalid environment configuration:\n${lines}`);
  }
  return parsed.data;
}

const globalForEnv = globalThis as unknown as { __clubEnv?: Env };
export const env: Env = globalForEnv.__clubEnv ?? (globalForEnv.__clubEnv = load());

export const isProduction = env.APP_ENV === 'production';

/** R16.4 — explicit allow-list; never "*". */
export const corsOrigins: ReadonlySet<string> = new Set(
  [env.APP_PUBLIC_URL, ...env.CORS_ORIGINS.split(',')]
    .map((s) => s.trim().replace(/\/$/, ''))
    .filter(Boolean),
);
