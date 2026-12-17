import { create } from 'zustand';

interface KeyboardShortcutsStore {
  isHelpModalOpen: boolean;
  setIsHelpModalOpen: (isOpen: boolean) => void;
}

export const useKeyboardShortcuts = create<KeyboardShortcutsStore>((set) => ({
  isHelpModalOpen: false,
  setIsHelpModalOpen: (isOpen) => set({ isHelpModalOpen: isOpen }),
}));

export const shortcuts = [
  { key: 'T', description: 'Go to Trade', action: 'trade' },
  { key: 'W', description: 'Go to Watchlist', action: 'watchlist' },
  { key: 'P', description: 'Go to Portfolio', action: 'portfolio' },
  { key: 'H', description: 'Go to History', action: 'history' },
  { key: '/', description: 'Search assets (on Trade)', action: 'search' },
  { key: '?', description: 'Show shortcuts', action: 'help' },
  { key: 'Esc', description: 'Close a pop-up', action: 'escape' },
] as const;
