import { NextRequest, NextResponse } from 'next/server';
import connectToDatabase from '@/lib/mongodb';
import { UserModel, PortfolioModel, PortfolioSnapshotModel } from '@/lib/models/schemas';
import { getCachedQuotes, refreshPriceCache } from '@/lib/market-fetchers';
import { isCronAuthorized } from '@/lib/api-auth';

export async function GET(req: NextRequest) {
  if (!isCronAuthorized(req)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    await connectToDatabase();

    // Current prices: cache if warm, otherwise fetch fresh
    const quotes = (await getCachedQuotes()) ?? (await refreshPriceCache());
    const prices: Record<string, number> = Object.fromEntries(Object.entries(quotes).map(([s, q]) => [s, q.price]));

    if (Object.keys(prices).length === 0) {
        return NextResponse.json({ success: false, message: 'No prices in cache' });
    }

    // Get all users who have been active recently (last 30 days)
    const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
    const activeUsers = await UserModel.find(
      { updatedAt: { $gte: thirtyDaysAgo } },
      { _id: 1, cashBalance: 1 }
    );

    const snapshots = [];

    const portfolios = await PortfolioModel.find({ userId: { $in: activeUsers.map(u => u._id.toString()) }, mode: 'simulated' }).lean();
    const byUser = new Map(portfolios.map(p => [String(p.userId), p]));

    for (const user of activeUsers) {
      const portfolio = byUser.get(user._id.toString());
      if (!portfolio) continue;

      let holdingsValue = 0;
      for (const holding of portfolio.holdings) {
        const currentPrice = prices[holding.assetSymbol];
        if (currentPrice) {
          holdingsValue += holding.quantity * currentPrice;
        }
      }

      snapshots.push({
        userId: user._id.toString(),
        timestamp: new Date(),
        totalValue: user.cashBalance + holdingsValue,
        cashBalance: user.cashBalance,
        holdingsValue,
        priceSnapshot: prices,
      });
    }

    if (snapshots.length > 0) {
      await PortfolioSnapshotModel.insertMany(snapshots);
    }

    return NextResponse.json({
      success: true,
      snapshotsWritten: snapshots.length,
      timestamp: new Date().toISOString(),
    });
  } catch (error: any) {
    console.error('Portfolio snapshot failed:', error);
    return NextResponse.json({ error: 'Snapshot failed' }, { status: 500 });
  }
}
