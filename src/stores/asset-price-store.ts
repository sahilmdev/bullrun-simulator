import { create } from 'zustand';

export interface QuoteMeta {
  change: number;
  changePercent: number;
  marketCap?: number;
}

interface AssetPriceState {
  prices: Record<string, number>;
  previousPrices: Record<string, number>;
  changes: Record<string, QuoteMeta>;
  lastUpdated: number | null;
  setPrices: (newPrices: Record<string, number>, changes?: Record<string, QuoteMeta>) => void;
  getPrice: (symbol: string) => number | null;
}

function samePrices(a: Record<string, number>, b: Record<string, number>) {
  const ka = Object.keys(a);
  if (ka.length !== Object.keys(b).length) return false;
  return ka.every((k) => a[k] === b[k]);
}

export const useAssetPriceStore = create<AssetPriceState>((set, get) => ({
  prices: {},
  previousPrices: {},
  changes: {},
  lastUpdated: null,

  setPrices: (newPrices, changes) =>
    set((state) => {
      // Cached responses often repeat the same prices; skip the update so
      // subscribers don't re-render for nothing.
      if (state.lastUpdated !== null && samePrices(state.prices, newPrices)) return state;
      return {
        previousPrices: state.prices,
        prices: newPrices,
        changes: changes ?? state.changes,
        lastUpdated: Date.now(),
      };
    }),

  getPrice: (symbol) => get().prices[symbol] ?? null,
}));

// --- Sliced Selectors ---

export const selectPrice = (symbol: string) =>
  (state: AssetPriceState) => state.prices[symbol] ?? null;

export const selectPrevPrice = (symbol: string) =>
  (state: AssetPriceState) => state.previousPrices[symbol] ?? null;

export const selectAllPrices =
  (state: AssetPriceState) => state.prices;

export const selectLastUpdated =
  (state: AssetPriceState) => state.lastUpdated;

export const selectPriceDirection = (symbol: string) =>
  (state: AssetPriceState) => {
    const current = state.prices[symbol];
    const previous = state.previousPrices[symbol];
    if (!current || !previous || current === previous) return 'flat';
    return current > previous ? 'up' : 'down';
  };
