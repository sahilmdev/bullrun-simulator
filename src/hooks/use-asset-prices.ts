'use client';

import useSWR from 'swr';
import { useAssetPriceStore, type QuoteMeta } from '@/stores/asset-price-store';
import { useCallback, useMemo } from 'react';
import type { Asset, PriceData } from '@/lib/types';

const QUOTES_KEY = '/api/market/quotes';

/**
 * Polls live quotes every 15s and writes them to the shared store. Mounted ONCE
 * (in <Providers>). Previously every component calling useAssetPrices() ran its
 * own onSuccess → setPrices, so each tick re-rendered every subscriber N times.
 */
export function usePricePoller() {
  const setPrices = useAssetPriceStore((s) => s.setPrices);
  useSWR<{ prices: Record<string, number>; changes?: Record<string, QuoteMeta> }>(QUOTES_KEY, {
    refreshInterval: 15000,
    refreshWhenHidden: false,
    revalidateOnFocus: true,
    dedupingInterval: 10000,
    onSuccess: (data) => {
      if (data?.prices) setPrices(data.prices, data.changes);
    },
  });
}

/** Static asset metadata (names, types). Rarely changes, so cache for a long time. */
export function useAssetList() {
  return useSWR<Asset[]>('/api/assets', { revalidateOnFocus: false, revalidateIfStale: false, dedupingInterval: 300000 });
}

export function useAssetPrices() {
  const prices = useAssetPriceStore((s) => s.prices);
  const changes = useAssetPriceStore((s) => s.changes);
  const lastUpdated = useAssetPriceStore((s) => s.lastUpdated);
  const { data: dbAssets, isLoading: isDbLoading } = useAssetList();
  // Shares the poller's cache entry (no extra request); only used for loading/error state.
  const { error, isValidating } = useSWR(QUOTES_KEY, { revalidateOnMount: false, revalidateOnFocus: false });
  const isPricesLoading = lastUpdated === null && !error;

  const mergedAssets = useMemo<Asset[]>(() => {
    if (!dbAssets) return [];
    return dbAssets.map((asset) => {
      const livePrice = prices[asset.symbol];
      if (!livePrice) return asset;
      const meta = changes[asset.symbol];
      return {
        ...asset,
        price: livePrice,
        // Real daily change from the quote provider, not "vs. seed price".
        change: meta?.change ?? 0,
        changePercent: meta?.changePercent ?? 0,
        marketCap: meta?.marketCap || asset.marketCap,
      };
    });
  }, [dbAssets, prices, changes]);

  const bySymbol = useMemo(() => new Map(mergedAssets.map((a) => [a.symbol, a])), [mergedAssets]);
  const getAsset = useCallback((sym: string) => bySymbol.get(sym.toUpperCase()), [bySymbol]);

  return {
    assets: mergedAssets,
    getAsset,
    prices,
    isLoading: isDbLoading || isPricesLoading,
    isError: !!error,
    isRefreshing: isValidating && !isPricesLoading,
    lastUpdated,
  };
}

export function useAssetHistory(symbol: string, range: string = '1M') {
  const { data, error, isLoading, mutate } = useSWR<PriceData[]>(
    symbol ? `/api/price-history?symbol=${symbol}&range=${range}` : null,
    { revalidateOnFocus: false, dedupingInterval: 30000, keepPreviousData: true }
  );
  return { data: data || [], isLoading, isError: !!error, mutate };
}

export function useSingleQuote(symbol: string) {
  const { data, error, isLoading } = useSWR(symbol ? `/api/market/quote/${symbol}` : null, {
    refreshInterval: 30000,
    revalidateOnFocus: true,
  });
  return { quote: data, isLoading, isError: !!error };
}
