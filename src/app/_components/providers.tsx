'use client';

import * as React from 'react';
import { ThemeProvider } from '@/components/shared/theme-provider';
import { AppDatabaseProvider } from '@/database/provider';
import { KeyboardShortcutsProvider } from '@/components/shared/keyboard-shortcuts-provider';
import { KeyboardShortcutsModal } from '@/components/shared/keyboard-shortcuts-modal';
import { Tour } from '@/components/shared/tour';
import { TradingTutorial } from '@/components/shared/trading-tutorial';
import { Toaster } from '@/components/ui/toaster';
import { usePathname } from 'next/navigation';
import { GuideShell } from '@/app/guide/guide-shell';
import { AppLayout } from './app-layout';
import { usePricePoller } from '@/hooks/use-asset-prices';

// Single live-price poller for the whole app (see usePricePoller).
function PricePoller() {
  usePricePoller();
  return null;
}

export function Providers({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const isAuthPage = ['/login', '/signup', '/forgot-password', '/reset-password'].includes(pathname);
  // The admin area has its own layout and doesn't need the trading app shell.
  const isStandalonePage = isAuthPage || pathname.startsWith('/admin');

  return (
    <ThemeProvider
      attribute="class"
      defaultTheme="system"
      enableSystem
      disableTransitionOnChange
    >
        <AppDatabaseProvider>
          <KeyboardShortcutsProvider>
            {isStandalonePage ? (
              children
            ) : pathname === '/guide' ? (
              <GuideShell>{children}</GuideShell>
            ) : (
              <>
                <PricePoller />
                <AppLayout>{children}</AppLayout>
              </>
            )}
            <KeyboardShortcutsModal />
            {!isStandalonePage && (
              <>
                <TradingTutorial />
                <Tour />
              </>
            )}
            <Toaster />
          </KeyboardShortcutsProvider>
        </AppDatabaseProvider>
    </ThemeProvider>
  );
}
