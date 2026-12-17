'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useKeyboardShortcuts } from '@/stores/keyboard-shortcuts';

export function KeyboardShortcutsProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const setIsHelpModalOpen = useKeyboardShortcuts((state) => state.setIsHelpModalOpen);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Leave browser shortcuts (Ctrl+P, Ctrl+T...) alone, and don't navigate
      // away underneath an open dialog.
      if (e.ctrlKey || e.metaKey || e.altKey || document.querySelector('[role="dialog"], [role="alertdialog"]')) return;

      // Ignore if user is typing in an input/textarea
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement ||
        e.target instanceof HTMLSelectElement
      ) {
        return;
      }

      // Handle shortcuts
      switch (e.key.toLowerCase()) {
        case 't':
          e.preventDefault();
          router.push('/trade');
          break;
        case 'w':
          e.preventDefault();
          router.push('/watchlist');
          break;
        case 'p':
          e.preventDefault();
          router.push('/portfolio');
          break;
        case 'h':
          e.preventDefault();
          router.push('/history');
          break;
        case '/':
          e.preventDefault();
          // Focus search input if exists
          const searchInput = document.querySelector('[data-search-input]') as HTMLInputElement;
          if (searchInput) {
            searchInput.focus();
          } else {
            router.push('/trade');
          }
          break;
        case '?':
          e.preventDefault();
          setIsHelpModalOpen(true);
          break;
        default:
          break;
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [router, setIsHelpModalOpen]);

  return <>{children}</>;
}
