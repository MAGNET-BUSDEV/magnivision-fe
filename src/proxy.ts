import { NextResponse, type NextRequest } from 'next/server';

// Backend v0.9+ names the session cookie mv_session; zoo_session is kept for older backends.
export const SESSION_COOKIE = 'mv_session';
export const LEGACY_SESSION_COOKIE = 'zoo_session';

const PUBLIC_ASSET = /\.(?:svg|png|jpg|jpeg|webp|ico)$/;

export function proxy(req: NextRequest) {
  const { pathname, search } = req.nextUrl;

  if (
    pathname === '/login' ||
    PUBLIC_ASSET.test(pathname) ||
    Boolean(req.cookies.get(SESSION_COOKIE)?.value) ||
    Boolean(req.cookies.get(LEGACY_SESSION_COOKIE)?.value)
  ) {
    return NextResponse.next();
  }

  const login = new URL('/login', req.url);
  login.searchParams.set('next', pathname + search);
  return NextResponse.redirect(login);
}

export const config = {
  // /api, /media and /ws belong to the backend (Caddy in production, the MV_BACKEND_URL rewrite in local dev).
  matcher: ['/((?!_next/static|_next/image|favicon.ico|api/|media/|ws/).*)'],
};
