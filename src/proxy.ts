import createMiddleware from 'next-intl/middleware';
import { NextRequest, NextResponse } from 'next/server';
import {routing} from './i18n/routing';
import { backendUrl, isApiSuccessEnvelope } from './lib/api-contract';
import {
  ACCESS_COOKIE,
  REFRESH_COOKIE,
  accessCookieOptions,
  refreshCookieOptions,
} from './lib/session-cookies';

const intlMiddleware = createMiddleware(routing);

// The access token lives 15 minutes. When it is gone but a refresh token
// is still there, get a new pair and reload the same URL with new cookies.
export default async function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  if (pathname === '/en' || pathname.startsWith('/en/')) {
    const target = `/ar${pathname.slice(3)}${search}`;
    return NextResponse.redirect(new URL(target, request.url));
  }

  const access = request.cookies.get(ACCESS_COOKIE)?.value;
  const refresh = request.cookies.get(REFRESH_COOKIE)?.value;
  const refreshUrl = backendUrl('/auth/refresh');

  if (!access && refresh && refreshUrl && request.method === 'GET') {
    try {
      const res = await fetch(refreshUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refreshToken: refresh }),
      });
      const response = NextResponse.redirect(request.url);
      if (res.ok) {
        const json: unknown = await res.json().catch(() => null);
        if (
          isApiSuccessEnvelope<{
            token: string;
            refreshToken: string;
            expiresIn: number;
          }>(json)
        ) {
          response.cookies.set(
            ACCESS_COOKIE,
            json.data.token,
            accessCookieOptions(json.data.expiresIn),
          );
          response.cookies.set(
            REFRESH_COOKIE,
            json.data.refreshToken,
            refreshCookieOptions,
          );
          return response;
        }
        return intlMiddleware(request);
      } else if (res.status === 401) {
        response.cookies.delete(ACCESS_COOKIE);
        response.cookies.delete(REFRESH_COOKIE);
      } else {
        return intlMiddleware(request);
      }
      return response;
    } catch {
      return intlMiddleware(request);
    }
  }

  return intlMiddleware(request);
}

export const config = {
  // Match all pathnames except for
  // - … if they start with `/api`, `/trpc`, `/_next` or `/_vercel`
  // - … the ones containing a dot (e.g. `favicon.ico`)
  matcher: '/((?!api|trpc|_next|_vercel|.*\\..*).*)'
};
