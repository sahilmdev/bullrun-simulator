'use client';

import * as React from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { useAuth, useUser } from '@/database/provider';
import { CollapsibleSidebar } from '@/components/shared/collapsible-sidebar';
import { signOut } from 'next-auth/react';

export function AppLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const { user, isUserLoading, userError } = useUser();
  const { isAuthenticated, session } = useAuth();
  const sessionUserId = session?.user?.id;

  React.useEffect(() => {
    if (isUserLoading) return;

    // Signed in, but the account no longer exists or the session doesn't match it:
    // clear the session. Just redirecting would loop, because /login sends
    // anyone with a session straight back to /.
    const status = (userError as { status?: number } | null)?.status;
    if (isAuthenticated && (status === 401 || status === 403 || status === 404 || !sessionUserId)) {
      signOut({ callbackUrl: '/login' });
      return;
    }

    if (!isAuthenticated || (!user && !userError)) {
      router.replace('/login');
    }
  }, [user, userError, isUserLoading, isAuthenticated, sessionUserId, router]);

  if (isUserLoading || !user) {
    return (
      <div className="flex h-screen w-full items-center justify-center bg-background">
        <p className="text-foreground">Loading...</p>
      </div>
    );
  }

  return (
    <div className="flex h-screen bg-background">
      <CollapsibleSidebar />
      <div className="flex min-w-0 flex-col flex-1 md:ml-20">
        <main className="flex-1 overflow-auto p-4 pb-24 sm:p-6 sm:pb-24 md:p-8 bg-gradient-to-br from-background via-background/95 to-background/90">
          <div className="mx-auto max-w-7xl">
            {children}
          </div>
        </main>
      </div>
    </div>
  );
}
