import { NextResponse, type NextRequest } from 'next/server';
import { jwtVerify } from 'jose';
import { ACCESS_COOKIE_NAME, API_BASE_PATH, REFRESH_COOKIE_NAME } from '@/shared/constants';
import { UserRole } from '@/shared/enums';

/**
 * Runs before every matched request (Node.js runtime in Next 16).
 *  1. API: strict CORS allow-list (R16.4) + preflight.
 *  2. Pages: optimistic auth — protected areas need an access cookie; when it is missing but a
 *     refresh cookie exists we rotate it here so the user never sees a login flash. Admin
 *     pages additionally require the platform_admin role encoded in the JWT.
 * Full authorization still happens in Route Handlers / Server Components — this is UX only.
 */

const PROTECTED_PREFIXES = ['/dashboard', '/settings', '/admin'];
const AUTH_PAGES = ['/login', '/register', '/forgot-password'];

const secret = new TextEncoder().encode(process.env.JWT_ACCESS_SECRET ?? '');
const allowedOrigins = new Set(
  [
    process.env.APP_PUBLIC_URL ?? 'http://localhost:3000',
    ...(process.env.CORS_ORIGINS ?? '').split(','),
  ]
    .map((s) => s.trim().replace(/\/$/, ''))
    .filter(Boolean),
);

export async function proxy(req: NextRequest): Promise<NextResponse> {
  const { pathname } = req.nextUrl;

  if (pathname.startsWith('/api/')) return handleApi(req);
  return handlePage(req, pathname);
}

// ---------------------------------------------------------------- API: CORS

function handleApi(req: NextRequest): NextResponse {
  const origin = req.headers.get('origin');
  const allowed = origin !== null && allowedOrigins.has(origin);

  if (req.method === 'OPTIONS') {
    const res = new NextResponse(null, { status: allowed ? 204 : 403 });
    if (allowed) applyCors(res, origin!);
    return res;
  }
  const res = NextResponse.next();
  if (allowed) applyCors(res, origin!);
  return res;
}

function applyCors(res: NextResponse, origin: string): void {
  res.headers.set('Access-Control-Allow-Origin', origin);
  res.headers.set('Access-Control-Allow-Credentials', 'true');
  res.headers.set('Access-Control-Allow-Methods', 'GET,POST,PUT,PATCH,DELETE,OPTIONS');
  res.headers.set(
    'Access-Control-Allow-Headers',
    'Content-Type, Authorization, X-Client-Type, X-Request-Id',
  );
  res.headers.set('Access-Control-Expose-Headers', 'X-Request-Id, Retry-After');
  res.headers.set('Access-Control-Max-Age', '600');
  res.headers.append('Vary', 'Origin');
}

// ---------------------------------------------------------------- Pages: auth

interface TokenInfo {
  role: UserRole;
}

async function readAccess(token: string | undefined): Promise<TokenInfo | null> {
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, secret, {
      issuer: 'club-league',
      audience: 'club-league-api',
    });
    return { role: payload.role as UserRole };
  } catch {
    return null;
  }
}

async function handlePage(req: NextRequest, pathname: string): Promise<NextResponse> {
  const isProtected = PROTECTED_PREFIXES.some(
    (p) => pathname === p || pathname.startsWith(`${p}/`),
  );
  const isAuthPage = AUTH_PAGES.some((p) => pathname === p);
  if (!isProtected && !isAuthPage) return NextResponse.next();

  let info = await readAccess(req.cookies.get(ACCESS_COOKIE_NAME)?.value);
  let refreshed: Response | null = null;

  // Silent refresh when the 15-minute access token has lapsed but the 30-day refresh is present.
  if (!info && req.cookies.get(REFRESH_COOKIE_NAME)?.value) {
    refreshed = await fetch(new URL(`${API_BASE_PATH}/auth/refresh`, req.url), {
      method: 'POST',
      headers: { cookie: req.headers.get('cookie') ?? '', 'content-type': 'application/json' },
      body: '{}',
      cache: 'no-store',
    }).catch(() => null);
    if (refreshed?.ok) {
      const data = (await refreshed.json()) as { accessToken?: string };
      info = await readAccess(data.accessToken);
    }
  }

  if (isAuthPage) {
    return info ? NextResponse.redirect(new URL('/dashboard', req.url)) : NextResponse.next();
  }

  if (!info) {
    const login = new URL('/login', req.url);
    login.searchParams.set('next', pathname);
    const res = NextResponse.redirect(login);
    // Dead cookies: clear so the browser stops presenting them.
    res.cookies.set(ACCESS_COOKIE_NAME, '', { maxAge: 0, path: '/' });
    res.cookies.set(REFRESH_COOKIE_NAME, '', { maxAge: 0, path: '/' });
    return res;
  }

  if (pathname.startsWith('/admin') && info.role !== UserRole.PLATFORM_ADMIN) {
    return NextResponse.redirect(new URL('/dashboard?denied=admin', req.url));
  }

  if (refreshed?.ok) {
    // Forward the rotated cookies to the browser and to the render so the RSC tree sees them.
    const setCookies = refreshed.headers.getSetCookie();
    const requestHeaders = new Headers(req.headers);
    const cookiePairs = setCookies.map((c) => c.split(';')[0]).filter(Boolean) as string[];
    requestHeaders.set('cookie', mergeCookies(req.headers.get('cookie') ?? '', cookiePairs));
    const res = NextResponse.next({ request: { headers: requestHeaders } });
    for (const c of setCookies) res.headers.append('set-cookie', c);
    return res;
  }

  return NextResponse.next();
}

function mergeCookies(existing: string, updates: string[]): string {
  const jar = new Map<string, string>();
  for (const pair of existing.split(';')) {
    const [k, ...v] = pair.trim().split('=');
    if (k) jar.set(k, v.join('='));
  }
  for (const pair of updates) {
    const [k, ...v] = pair.split('=');
    if (k) jar.set(k, v.join('='));
  }
  return [...jar.entries()].map(([k, v]) => `${k}=${v}`).join('; ');
}

export const config = {
  // Skip static assets and Next internals; everything else passes through.
  matcher: [
    '/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|txt|xml)$).*)',
  ],
};
