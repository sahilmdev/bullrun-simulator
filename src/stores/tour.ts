import { create } from 'zustand';

interface TourStore {
  /** Current step, or null when the tour isn't running. */
  step: number | null;
  start: () => void;
  goTo: (step: number) => void;
  stop: () => void;
}

export const useTour = create<TourStore>((set) => ({
  step: null,
  start: () => set({ step: 0 }),
  goTo: (step) => set({ step }),
  stop: () => set({ step: null }),
}));
