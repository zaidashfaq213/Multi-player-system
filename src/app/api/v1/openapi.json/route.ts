import { NextResponse } from 'next/server';
import { env } from '@/server/config/env';
import { buildOpenApiDocument } from '@/server/openapi/registry';
import { API_BASE_PATH } from '@/shared/constants';
// Importing every route module guarantees each operation is registered before the document
// is assembled (module evaluation is lazy in Next.js).
import '@/server/openapi/manifest';

export const dynamic = 'force-dynamic';

/** R01.6 — OpenAPI 3.1 document. */
export function GET() {
  return NextResponse.json(buildOpenApiDocument(`${env.APP_PUBLIC_URL}${API_BASE_PATH}`));
}
