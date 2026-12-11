import { NextResponse } from 'next/server';
import { withAuth } from 'next-auth/middleware';

const AUTH_PAGES = ['/login', '/signup'];

// Signed-out visitors go to /login before any app page renders.
// Admins only see /admin; regular users can never open /admin.
// Signed-in users skip /login and /signup.
// API routes do their own auth (and return JSON 401/403s), so they're excluded.
export default withAuth(
  function middleware(req) {
    const token = req.nextauth.token;
    const path = req.nextUrl.pathname;
    const isAdmin = token?.role === 'admin';

    if (AUTH_PAGES.includes(path)) {
      return token && !token.invalid
        ? NextResponse.redirect(new URL(isAdmin ? '/admin' : '/', req.url))
        : NextResponse.next();
    }

    const onAdminPage = path.startsWith('/admin');
    if (isAdmin && !onAdminPage) {
      return NextResponse.redirect(new URL('/admin', req.url));
    }
    if (!isAdmin && onAdminPage) {
      return NextResponse.redirect(new URL('/', req.url));
    }
    return NextResponse.next();
  },
  {
    pages: { signIn: '/login' },
    callbacks: {
      // Login/signup are public; everything else needs a valid (not revoked) session.
      authorized: ({ req, token }) => AUTH_PAGES.includes(req.nextUrl.pathname) || (!!token && !token.invalid),
    },
  }
);

export const config = {
  matcher: [
    '/',
    '/login',
    '/signup',
    '/admin/:path*',
    '/portfolio/:path*',
    '/history/:path*',
    '/profile/:path*',
    '/trade/:path*',
    '/watchlist/:path*',
  ],
};
