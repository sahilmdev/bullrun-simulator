import { useMemo } from 'react';
import useSWR from 'swr';
import { useSession } from 'next-auth/react';
import { useAssetPrices } from '@/hooks/use-asset-prices';

export interface EnrichedHolding {
  assetSymbol: string;
  assetName: string;
  quantity: number;
  avgBuyPrice: number;
  currentValue: number;
  totalPL: number;
  changePercent: number;
}

/**
 * The signed-in player's money at live prices. One calculation shared by the
 * dashboard and portfolio pages, so they can never disagree.
 *
 * profit = everything the account is worth - all money put in (starting
 * balance, deposits, bonuses, badge rewards), the same rule the profit badges
 * and the admin dashboard use.
 */
export function usePortfolioSummary() {
  const { data: session } = useSession();
  const userKey = session?.user?.id ? `/api/users/${session.user.id}` : null;
  const { assets, isLoading: areAssetsLoading } = useAssetPrices();
  const { data: user, isLoading: isUserLoading } = useSWR(userKey);
  const { data: portfolio, isLoading: isPortfolioLoading } = useSWR(userKey ? `${userKey}/portfolio` : null);

  const summary = useMemo(() => {
    const bySymbol = new Map(assets.map((a) => [a.symbol, a]));
    const raw: { assetSymbol: string; quantity: number; avgBuyPrice: number }[] = portfolio?.holdings ?? [];
    const holdings: EnrichedHolding[] = raw.map((h) => {
      const asset = bySymbol.get(h.assetSymbol);
      const cost = h.quantity * h.avgBuyPrice;
      // No live price yet: value at cost rather than dropping the position.
      const currentValue = h.quantity * (asset?.price || h.avgBuyPrice);
      return {
        assetSymbol: h.assetSymbol,
        assetName: asset?.name ?? h.assetSymbol,
        quantity: h.quantity,
        avgBuyPrice: h.avgBuyPrice,
        currentValue,
        totalPL: currentValue - cost,
        changePercent: cost > 0 ? ((currentValue - cost) / cost) * 100 : 0,
      };
    });

    const cash: number = user?.cashBalance ?? 0;
    const holdingsValue = holdings.reduce((sum, h) => sum + h.currentValue, 0);
    const invested = holdings.reduce((sum, h) => sum + h.quantity * h.avgBuyPrice, 0);
    const totalValue = cash + holdingsValue;
    const contributed: number = user?.netContributions ?? 10000;
    // Hide sub-cent floating-point noise (would render as "-$0.00").
    const rawProfit = totalValue - contributed;
    const profit = Math.abs(rawProfit) < 0.005 ? 0 : rawProfit;
    return {
      holdings,
      cash,
      holdingsValue,
      invested,
      totalValue,
      profit,
      profitPercent: contributed > 0 ? (profit / contributed) * 100 : 0,
    };
  }, [assets, portfolio, user]);

  return { ...summary, isLoading: isUserLoading || isPortfolioLoading || areAssetsLoading || !user };
}
