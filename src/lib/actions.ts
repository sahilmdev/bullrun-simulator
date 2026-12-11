'use server';
import { getTradingInsights, type TradingInsightsInput } from '@/ai/flows/ai-trading-insights';
import { getServerSession } from 'next-auth';
import { authOptions } from './auth.config';
import connectToDatabase from './mongodb';
import { AssetModel, PortfolioModel, UserModel } from './models/schemas';
import { fetchYahooQuotes, type LiveQuote } from './yahoofinance';
import { getCachedQuotes } from './market-fetchers';
import { rateLimit } from './rate-limit';

async function getLiveQuotes(symbols: string[]): Promise<Record<string, LiveQuote>> {
  try {
    const cached = await getCachedQuotes();
    if (cached && symbols.every((s) => cached[s])) return cached;
  } catch {}
  try {
    return await fetchYahooQuotes(symbols);
  } catch (e) {
    console.error('Live quotes for AI failed:', e);
    return {};
  }
}

// Server action called from the dashboard's AI Insights card.
export async function getAIInsightsAction(): Promise<{ insights: any[] } | { error: string }> {
  try {
    const session = await getServerSession(authOptions);
    const email = session?.user?.email;
    if (!email) return { error: 'Authentication required to get personalized insights.' };

    // LLM calls cost money: cap at 10 per user per hour.
    if (!(await rateLimit(`ai:${email}`, 10, 3600))) {
      return { error: 'You have reached the hourly limit for AI insights. Please try again later.' };
    }

    await connectToDatabase();
    const user = await UserModel.findOne({ email }, { _id: 1 }).lean();
    if (!user) return { error: 'User not found.' };

    const [assets, portfolio] = await Promise.all([
      AssetModel.find({}).lean(),
      PortfolioModel.findOne({ userId: user._id.toString(), mode: 'simulated' }).lean(),
    ]);
    if (assets.length === 0) return { error: 'Could not retrieve market data.' };

    const quotes = await getLiveQuotes(assets.map((a) => a.symbol));

    const marketData = assets
      .map((a) => {
        const q = quotes[a.symbol];
        const price = q?.price ?? a.price;
        const pct = q?.changePercent ?? a.changePercent ?? 0;
        return `${a.name} (${a.symbol}): Price $${price.toFixed(2)}, 24h Change: ${pct.toFixed(2)}%, Market Cap: $${(a.marketCap / 1e9).toFixed(2)}B`;
      })
      .join('\n');

    const holdings = portfolio?.holdings || [];
    const userPortfolio = holdings.length
      ? holdings
          .map((h) => {
            const current = quotes[h.assetSymbol]?.price ?? h.avgBuyPrice;
            const pl = (current - h.avgBuyPrice) * h.quantity;
            const plPct = h.avgBuyPrice > 0 ? ((current - h.avgBuyPrice) / h.avgBuyPrice) * 100 : 0;
            return `${h.quantity} of ${h.assetSymbol} (Avg: $${h.avgBuyPrice.toFixed(2)}, Current: $${current.toFixed(2)}, P/L: $${pl.toFixed(2)} / ${plPct.toFixed(2)}%)`;
          })
          .join('\n')
      : 'User has no current holdings.';

    const input: TradingInsightsInput = { marketData, userPortfolio };
    // Gemini returns 503 "high demand" in short bursts: retry once after a pause.
    let result;
    try {
      result = await getTradingInsights(input);
    } catch (firstError) {
      if (!/\b(503|429)\b|high demand|overloaded/i.test(String(firstError))) throw firstError;
      await new Promise((r) => setTimeout(r, 1500));
      result = await getTradingInsights(input);
    }
    return { insights: result.insights };
  } catch (error) {
    console.error('Error in getAIInsightsAction:', error);
    return { error: 'Failed to generate insights. Please try again later.' };
  }
}
