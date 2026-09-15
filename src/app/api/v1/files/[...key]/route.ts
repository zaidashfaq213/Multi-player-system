import { NextResponse, type NextRequest } from 'next/server';
import { env } from '@/server/config/env';
import { LocalStorageProvider, storage } from '@/server/storage';

/**
 * Serves objects written by the local storage driver (development only). In staging and
 * production STORAGE_DRIVER=s3 and this route returns 404.
 */
export async function GET(_req: NextRequest, { params }: { params: Promise<{ key: string[] }> }) {
  if (env.STORAGE_DRIVER !== 'local' || !(storage instanceof LocalStorageProvider)) {
    return NextResponse.json(
      { statusCode: 404, code: 'NOT_FOUND', message: 'Not found.' },
      { status: 404 },
    );
  }
  const { key } = await params;
  const body = await storage.read(key.join('/'));
  if (!body)
    return NextResponse.json(
      { statusCode: 404, code: 'NOT_FOUND', message: 'Not found.' },
      { status: 404 },
    );
  const ext = key[key.length - 1]?.split('.').pop()?.toLowerCase();
  const type =
    ext === 'webp'
      ? 'image/webp'
      : ext === 'png'
        ? 'image/png'
        : ext === 'jpg' || ext === 'jpeg'
          ? 'image/jpeg'
          : 'application/octet-stream';
  return new NextResponse(new Uint8Array(body), {
    headers: { 'content-type': type, 'cache-control': 'public, max-age=31536000, immutable' },
  });
}
