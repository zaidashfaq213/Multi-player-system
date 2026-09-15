import type { NextRequest } from 'next/server';
import type { UserRole, UserStatus } from '@/shared/enums';

/** What authentication attaches to the request — enough for authorization without a DB hit. */
export interface AuthenticatedUser {
  id: string;
  sessionId: string;
  role: UserRole;
  status: UserStatus;
  emailVerified: boolean;
}

export interface ClientMeta {
  ip: string | null;
  userAgent: string | null;
  requestId: string;
  /** "web" (default) or "mobile" — mobile clients receive refresh tokens in the JSON body. */
  clientType: 'web' | 'mobile';
  /** Approximate location from edge headers (Cloudflare / Vercel) when present — R02.11. */
  location: string | null;
}

const REQUEST_ID_RE = /^[A-Za-z0-9-_]{8,64}$/;

export function getRequestId(req: NextRequest): string {
  const inbound = req.headers.get('x-request-id');
  return inbound && REQUEST_ID_RE.test(inbound) ? inbound : crypto.randomUUID();
}

/** First hop of X-Forwarded-For when behind a trusted proxy, else the socket address. */
export function getClientIp(req: NextRequest, trustProxy: boolean): string | null {
  if (trustProxy) {
    const xff = req.headers.get('x-forwarded-for');
    const first = xff?.split(',')[0]?.trim();
    if (first) return first.startsWith('::ffff:') ? first.slice(7) : first;
    const realIp = req.headers.get('x-real-ip');
    if (realIp) return realIp;
  }
  // Next.js does not expose the socket address; in dev everything is loopback.
  return req.headers.get('x-real-ip') ?? '127.0.0.1';
}

export function extractClientMeta(
  req: NextRequest,
  requestId: string,
  trustProxy: boolean,
): ClientMeta {
  const clientTypeHeader = (req.headers.get('x-client-type') ?? '').toLowerCase();
  const country = req.headers.get('cf-ipcountry') ?? req.headers.get('x-vercel-ip-country');
  const city = req.headers.get('cf-ipcity') ?? req.headers.get('x-vercel-ip-city');
  return {
    ip: getClientIp(req, trustProxy),
    userAgent: req.headers.get('user-agent'),
    requestId,
    clientType: clientTypeHeader === 'mobile' ? 'mobile' : 'web',
    location: [city, country].filter(Boolean).join(', ') || null,
  };
}
