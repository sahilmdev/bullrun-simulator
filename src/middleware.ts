import { withAuth } from 'next-auth/middleware';

// Redirect signed-out visitors to /login before any app page renders.
// API routes do their own auth (and return JSON 401s), so they're excluded.
export default withAuth({
  pages: { signIn: '/login' },
});

export const config = {
  matcher: ['/', '/portfolio/:path*', '/history/:path*', '/profile/:path*', '/trade/:path*', '/watchlist/:path*'],
};
