import { PortfolioModel, PortfolioSnapshotModel, UserModel } from '@/lib/models/schemas';
import { getCachedQuotes, refreshPriceCache } from '@/lib/market-fetchers';

export type PriceMap = Record<string, number>;

export async function currentPrices(): Promise<PriceMap> {
  const quotes = (await getCachedQuotes()) ?? (await refreshPriceCache());
  return Object.fromEntries(Object.entries(quotes).map(([s, q]) => [s, q.price]));
}

/** Cash + holdings at current prices (falls back to cost basis if a price is missing). */
export function valuePortfolio(
  cashBalance: number,
  holdings: { assetSymbol: string; quantity: number; avgBuyPrice?: number }[],
  prices: PriceMap
) {
  let holdingsValue = 0;
  for (const h of holdings) {
    const price = prices[h.assetSymbol] ?? h.avgBuyPrice ?? 0;
    holdingsValue += h.quantity * price;
  }
  return { cashBalance, holdingsValue, totalValue: cashBalance + holdingsValue };
}

/**
 * Records one point on the user's "portfolio value over time" chart.
 * Called at signup, after every trade, and by the daily cron, so the chart is
 * never empty while waiting for the nightly job.
 */
export async function recordSnapshot(userId: string, prices?: PriceMap) {
  const [user, portfolio] = await Promise.all([
    UserModel.findById(userId, { cashBalance: 1 }).lean(),
    PortfolioModel.findOne({ userId, mode: 'simulated' }, { holdings: 1 }).lean(),
  ]);
  if (!user) return null;
  const p = prices ?? (await currentPrices().catch(() => ({} as PriceMap)));
  const v = valuePortfolio(user.cashBalance ?? 0, portfolio?.holdings ?? [], p);
  return PortfolioSnapshotModel.create({ userId, timestamp: new Date(), ...v, priceSnapshot: {} });
}
