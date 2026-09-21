import { z, type ZodType } from 'zod';

/**
 * Minimal OpenAPI registry (R01.6). Each `route()` call with `openapi` metadata registers
 * itself here at module load; /api/v1/openapi.json assembles the document and
 * /api/v1/docs renders it with Swagger UI.
 */
export interface OperationMeta {
  method: 'get' | 'post' | 'put' | 'patch' | 'delete';
  path: string;
  tag: string;
  summary: string;
  description?: string;
  /** Example response body (documentation only). */
  responseExample?: unknown;
  /** Multipart uploads, etc. */
  requestBodyDescription?: string;
}

interface RegisteredOperation {
  meta: OperationMeta;
  auth: 'public' | 'optional' | 'required';
  roles?: string[];
  rateLimit?: { name: string; limit: number; windowSeconds: number };
  bodySchema?: ZodType;
  querySchema?: ZodType;
}

const globalForRegistry = globalThis as unknown as {
  __clubOpenApi?: Map<string, RegisteredOperation>;
};
const registry = globalForRegistry.__clubOpenApi ?? (globalForRegistry.__clubOpenApi = new Map());

export function registerOperation(
  meta: OperationMeta,
  options: {
    auth?: 'public' | 'optional' | 'required';
    roles?: string[];
    rateLimit?: { name: string; limit: number; windowSeconds: number };
    body?: ZodType;
    query?: ZodType;
  },
): void {
  registry.set(`${meta.method} ${meta.path}`, {
    meta,
    auth: options.auth ?? 'required',
    roles: options.roles,
    rateLimit: options.rateLimit,
    bodySchema: options.body,
    querySchema: options.query,
  });
}

export function buildOpenApiDocument(serverUrl: string): Record<string, unknown> {
  const paths: Record<string, Record<string, unknown>> = {};

  for (const op of registry.values()) {
    const { meta } = op;
    const pathItem = (paths[meta.path] ??= {});
    const parameters: unknown[] = [];

    for (const m of meta.path.matchAll(/\{(\w+)\}/g)) {
      parameters.push({ name: m[1], in: 'path', required: true, schema: { type: 'string' } });
    }
    if (op.querySchema) {
      const json = z.toJSONSchema(op.querySchema, { io: 'input' }) as {
        properties?: Record<string, unknown>;
        required?: string[];
      };
      for (const [name, schema] of Object.entries(json.properties ?? {})) {
        parameters.push({
          name,
          in: 'query',
          required: json.required?.includes(name) ?? false,
          schema,
        });
      }
    }

    const descriptionParts = [meta.description ?? ''];
    if (op.roles?.length) descriptionParts.push(`**Requires role:** ${op.roles.join(' or ')}`);
    if (op.rateLimit)
      descriptionParts.push(
        `**Rate limit:** ${op.rateLimit.limit} per ${op.rateLimit.windowSeconds}s`,
      );

    pathItem[meta.method] = {
      tags: [meta.tag],
      summary: meta.summary,
      description: descriptionParts.filter(Boolean).join('\n\n'),
      security: op.auth === 'public' ? [] : [{ bearerAuth: [] }, { cookieAuth: [] }],
      parameters,
      ...(op.bodySchema
        ? {
            requestBody: {
              required: true,
              content: {
                'application/json': { schema: z.toJSONSchema(op.bodySchema, { io: 'input' }) },
              },
            },
          }
        : meta.requestBodyDescription
          ? {
              requestBody: {
                description: meta.requestBodyDescription,
                content: { 'multipart/form-data': { schema: { type: 'object' } } },
              },
            }
          : {}),
      responses: {
        '200': {
          description: 'Success',
          ...(meta.responseExample !== undefined
            ? { content: { 'application/json': { example: meta.responseExample } } }
            : {}),
        },
        '400': {
          description: 'Validation failed',
          content: { 'application/json': { schema: { $ref: '#/components/schemas/ApiError' } } },
        },
        '401': {
          description: 'Unauthenticated',
          content: { 'application/json': { schema: { $ref: '#/components/schemas/ApiError' } } },
        },
        '403': {
          description: 'Forbidden',
          content: { 'application/json': { schema: { $ref: '#/components/schemas/ApiError' } } },
        },
        '429': {
          description: 'Rate limited',
          content: { 'application/json': { schema: { $ref: '#/components/schemas/ApiError' } } },
        },
      },
    };
  }

  return {
    openapi: '3.1.0',
    info: {
      title: 'Club League API',
      version: '1.0.0',
      description:
        'REST API for the Competitive Multiplayer Club Platform. All endpoints are versioned under `/api/v1`. ' +
        'Web clients authenticate with httpOnly cookies; mobile/API clients use `Authorization: Bearer <accessToken>` and send `X-Client-Type: mobile`.',
    },
    servers: [{ url: serverUrl }],
    tags: [
      { name: 'System' },
      { name: 'Auth' },
      { name: 'Users' },
      { name: 'Clubs' },
      { name: 'Competitions' },
      { name: 'Wallet' },
      { name: 'Admin' },
    ],
    components: {
      securitySchemes: {
        bearerAuth: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' },
        cookieAuth: { type: 'apiKey', in: 'cookie', name: 'club_access' },
      },
      schemas: {
        ApiError: {
          type: 'object',
          properties: {
            statusCode: { type: 'integer' },
            code: { type: 'string', description: 'Stable machine-readable error code' },
            message: { type: 'string' },
            details: {
              type: 'object',
              additionalProperties: { type: 'array', items: { type: 'string' } },
            },
            requestId: { type: 'string' },
            timestamp: { type: 'string', format: 'date-time' },
            path: { type: 'string' },
          },
          required: ['statusCode', 'code', 'message', 'requestId', 'timestamp', 'path'],
        },
      },
    },
    paths,
  };
}
