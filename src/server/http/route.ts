import 'server-only';
import { NextResponse, type NextRequest } from 'next/server';
import type { ZodType } from 'zod';
import { env } from '@/server/config/env';
import { incrementWindow } from '@/server/redis/redis';
import { authenticateRequest } from '@/server/auth/guard';
import { UserRole } from '@/shared/enums';
import type { ApiErrorResponse } from '@/shared/api';
import {
  extractClientMeta,
  getRequestId,
  type AuthenticatedUser,
  type ClientMeta,
} from './context';
import { ApiError, ErrorCode } from './errors';
import { logger } from './logger';
import { registerOperation, type OperationMeta } from '@/server/openapi/registry';

/**
 * API foundation for every Route Handler under /api/v1:
 *   request id → global rate limit → authentication → per-route rate limit → role check →
 *   email-verified check → body/query validation → handler → uniform JSON/error envelope →
 *   structured request log.
 *
 * Usage:
 *   export const POST = route({ auth: 'public', body: loginSchema, rateLimit: {...} }, async (ctx) => {...});
 */

export type AuthMode = 'public' | 'optional' | 'required';

export interface RateLimitRule {
  /** Short stable name used in the Redis key, e.g. "register". */
  name: string;
  limit: number;
  windowSeconds: number;
  /** Which dimension the limit applies to. Default: ip. */
  by?: 'ip' | 'user';
}

export interface RouteOptions<TBody, TQuery> {
  /** Default: 'required'. 'optional' resolves a user when a valid token is present but never fails. */
  auth?: AuthMode;
  /** R02.9 — required minimum role (platform_admin satisfies everything). */
  roles?: UserRole[];
  /** R02.2 — allow accounts whose email is not yet verified. */
  allowUnverified?: boolean;
  rateLimit?: RateLimitRule;
  body?: ZodType<TBody>;
  query?: ZodType<TQuery>;
  /** Documentation for /api/v1/openapi.json. */
  openapi?: OperationMeta;
}

export interface RouteContext<TBody, TQuery, TParams> {
  req: NextRequest;
  requestId: string;
  client: ClientMeta;
  /** Present when auth is 'required' (always) or 'optional' (when a valid token was sent). */
  user: AuthenticatedUser | null;
  body: TBody;
  query: TQuery;
  params: TParams;
  /** JSON response helper (status 200 by default). */
  json: <T>(data: T, init?: { status?: number; headers?: Record<string, string> }) => NextResponse;
  noContent: () => NextResponse;
}

type Handler<TBody, TQuery, TParams> = (
  ctx: RouteContext<TBody, TQuery, TParams>,
) => Promise<NextResponse | Response>;

type RouteHandler<TParams> = (
  req: NextRequest,
  segment: { params: Promise<TParams> },
) => Promise<Response>;

const RANK: Record<UserRole, number> = {
  [UserRole.PLAYER]: 1,
  [UserRole.CLUB_ADMIN]: 2,
  [UserRole.PLATFORM_ADMIN]: 3,
};

export function roleSatisfies(actual: UserRole, required: UserRole): boolean {
  return RANK[actual] >= RANK[required];
}

export function route<TBody = undefined, TQuery = undefined, TParams = Record<string, string>>(
  options: RouteOptions<TBody, TQuery>,
  handler: Handler<TBody, TQuery, TParams>,
): RouteHandler<TParams> {
  if (options.openapi) registerOperation(options.openapi, options);
  const authMode: AuthMode = options.auth ?? 'required';

  return async (req, segment) => {
    const startedAt = process.hrtime.bigint();
    const requestId = getRequestId(req);
    const client = extractClientMeta(req, requestId, env.TRUST_PROXY);
    let user: AuthenticatedUser | null = null;
    let response: NextResponse | Response;

    try {
      // 1. Global fixed-window limit per IP (R16.5).
      const ip = client.ip ?? 'unknown';
      if (!env.RATE_LIMIT_DISABLED) {
        const global = await incrementWindow(`rl:global:${ip}`, 60);
        if (global.count > env.RATE_LIMIT_GLOBAL_PER_MINUTE) {
          throw ApiError.tooMany('Too many requests. Please slow down.', global.ttl);
        }
      }

      // 2. Authentication.
      if (authMode !== 'public') {
        user = await authenticateRequest(req, authMode === 'required');
      }

      // 3. Per-route limit (R02.10).
      if (options.rateLimit && !env.RATE_LIMIT_DISABLED) {
        const rule = options.rateLimit;
        const dimension = rule.by === 'user' && user ? `u:${user.id}` : `ip:${ip}`;
        const scoped = await incrementWindow(`rl:${rule.name}:${dimension}`, rule.windowSeconds);
        if (scoped.count > rule.limit)
          throw ApiError.tooMany('Too many attempts. Please try again later.', scoped.ttl);
      }

      // 4. Authorization.
      if (options.roles?.length) {
        if (!user) throw ApiError.unauthorized(ErrorCode.AUTH_REQUIRED, 'Authentication required.');
        if (!options.roles.some((r) => roleSatisfies(user!.role, r))) {
          throw ApiError.forbidden(
            ErrorCode.AUTH_FORBIDDEN_ROLE,
            'You do not have permission to do this.',
          );
        }
      }
      if (user && !user.emailVerified && !options.allowUnverified) {
        throw ApiError.forbidden(
          ErrorCode.AUTH_EMAIL_NOT_VERIFIED,
          'Verify your email address to continue.',
        );
      }

      // 5. Validation (R16.3).
      const body = options.body
        ? parseWith(options.body, await readJson(req), 'body')
        : (undefined as TBody);
      const query = options.query
        ? parseWith(options.query, Object.fromEntries(req.nextUrl.searchParams.entries()), 'query')
        : (undefined as TQuery);
      const params = await segment.params;

      // 6. Handler.
      response = await handler({
        req,
        requestId,
        client,
        user,
        body,
        query,
        params,
        json: (data, init) =>
          NextResponse.json(data, { status: init?.status ?? 200, headers: init?.headers }),
        noContent: () => new NextResponse(null, { status: 204 }),
      });
    } catch (err) {
      response = toErrorResponse(err, req, requestId);
    }

    response.headers.set('x-request-id', requestId);
    logRequest(req, response.status, startedAt, client, user);
    return response;
  };
}

async function readJson(req: NextRequest): Promise<unknown> {
  const contentType = req.headers.get('content-type') ?? '';
  if (!contentType.includes('application/json')) {
    throw ApiError.badRequest(ErrorCode.VALIDATION_FAILED, 'Expected a JSON request body.');
  }
  try {
    return await req.json();
  } catch {
    throw ApiError.badRequest(ErrorCode.VALIDATION_FAILED, 'Request body is not valid JSON.');
  }
}

function parseWith<T>(schema: ZodType<T>, input: unknown, where: 'body' | 'query'): T {
  const result = schema.safeParse(input);
  if (result.success) return result.data;
  const details: Record<string, string[]> = {};
  for (const issue of result.error.issues) {
    const key = issue.path.length ? issue.path.map(String).join('.') : '_';
    (details[key] ??= []).push(issue.message);
  }
  throw ApiError.badRequest(ErrorCode.VALIDATION_FAILED, `Invalid request ${where}.`, details);
}

export function toErrorResponse(err: unknown, req: NextRequest, requestId: string): NextResponse {
  let status = 500;
  let code: string = ErrorCode.INTERNAL;
  let message = 'Something went wrong.';
  let details: Record<string, string[]> | undefined;
  let headers: Record<string, string> | undefined;

  if (err instanceof ApiError) {
    ({ status, code, message, details, headers } = err);
  } else {
    const e = err as { code?: string; message?: string; stack?: string };
    // Prisma unique / not-found violations surface as 409 / 404 without leaking internals.
    if (e?.code === 'P2002') {
      status = 409;
      code = ErrorCode.CONFLICT;
      message = 'A record with these values already exists.';
    } else if (e?.code === 'P2025') {
      status = 404;
      code = ErrorCode.NOT_FOUND;
      message = 'Record not found.';
    } else {
      logger.error('unhandled error', {
        requestId,
        path: req.nextUrl.pathname,
        error: e?.message,
        stack: e?.stack,
      });
    }
  }

  const body: ApiErrorResponse = {
    statusCode: status,
    code,
    message,
    ...(details ? { details } : {}),
    requestId,
    timestamp: new Date().toISOString(),
    path: req.nextUrl.pathname,
  };
  return NextResponse.json(body, { status, headers });
}

function logRequest(
  req: NextRequest,
  status: number,
  startedAt: bigint,
  client: ClientMeta,
  user: AuthenticatedUser | null,
): void {
  const durationMs = Math.round((Number(process.hrtime.bigint() - startedAt) / 1e6) * 10) / 10;
  const fields = {
    method: req.method,
    path: req.nextUrl.pathname,
    status,
    durationMs,
    ip: client.ip,
    userId: user?.id ?? null,
    requestId: client.requestId,
  };
  if (req.nextUrl.pathname.endsWith('/health')) logger.debug('http', fields);
  else if (status >= 500) logger.error('http', fields);
  else if (status >= 400) logger.warn('http', fields);
  else logger.info('http', fields);
}

/** 405 for verbs a route does not implement (keeps the error envelope uniform). */
export function methodNotAllowed(allowed: string[]): RouteHandler<Record<string, string>> {
  return async (req) =>
    toErrorResponse(
      new ApiError(
        405,
        ErrorCode.METHOD_NOT_ALLOWED,
        `Method ${req.method} is not allowed.`,
        undefined,
        { Allow: allowed.join(', ') },
      ),
      req,
      getRequestId(req),
    );
}
