'use client';

import Link from 'next/link';
import { useSession } from 'next-auth/react';
import { Button } from '@/components/ui/button';
import { BullRunLogo } from '@/components/icons';
import { CollapsibleSidebar } from '@/components/shared/collapsible-sidebar';
import { ThemeToggle } from '@/components/shared/theme-toggle';
import { cn } from '@/lib/utils';

/** The guide is public: players keep their usual menu, visitors get a simple header. */
export function GuideShell({ children }: { children: React.ReactNode }) {
  const { data: session, status } = useSession();
  const isAdmin = session?.user?.role === 'admin';
  const isPlayer = !!session?.user && !isAdmin;

  return (
    <div className="min-h-screen bg-background">
      {isPlayer ? (
        <CollapsibleSidebar />
      ) : (
        <header className="border-b bg-card">
          <div className="mx-auto flex h-16 max-w-5xl items-center justify-between gap-2 px-4 sm:px-6">
            <Link href="/" className="flex items-center gap-3 rounded-lg font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
              <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary text-primary-foreground"><BullRunLogo className="h-5 w-5" /></span>
              BullRun
            </Link>
            <div className="flex items-center gap-2">
              <ThemeToggle />
              {isAdmin ? (
                <Button size="sm" variant="outline" asChild><Link href="/admin">Back to admin</Link></Button>
              ) : (
                status === 'unauthenticated' && (
                  <>
                    <Button size="sm" variant="outline" asChild><Link href="/login">Log in</Link></Button>
                    <Button size="sm" asChild><Link href="/signup">Sign up</Link></Button>
                  </>
                )
              )}
            </div>
          </div>
        </header>
      )}
      <main className={cn('p-4 sm:p-6 md:p-8', isPlayer && 'pb-24 sm:pb-24 md:ml-20 md:pb-8')}>
        <div className="mx-auto max-w-5xl">{children}</div>
      </main>
    </div>
  );
}
