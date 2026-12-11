import { NextResponse } from 'next/server';
import connectToDatabase from '@/lib/mongodb';
import { AssetModel } from '@/lib/models/schemas';
import { cached } from '@/lib/memo-cache';
import { getCachedQuotes } from '@/lib/market-fetchers';

// Asset metadata changes only when seeded; live prices come from /api/market/quotes.
export async function GET() {
  try {
    const assets = await cached('assets', 5 * 60_000, async () => {
      await connectToDatabase();
      const docs = await AssetModel.find({}).sort({ symbol: 1 }).lean();
      return docs.map((asset) => ({
        id: asset._id.toString(),
        symbol: asset.symbol,
        name: asset.name,
        price: asset.price,
        change: asset.change,
        changePercent: asset.changePercent,
        marketCap: asset.marketCap,
        type: asset.type,
        initialPrice: asset.initialPrice,
      }));
    });
    // Metadata is cached; prices come from the shared live-quote cache.
    const quotes = await getCachedQuotes().catch(() => null);
    const withLive = quotes
      ? assets.map((a) => {
          const q = quotes[a.symbol];
          return q
            ? { ...a, price: q.price, change: q.change, changePercent: q.changePercent, marketCap: q.marketCap ?? a.marketCap }
            : a;
        })
      : assets;
    return NextResponse.json(withLive, { headers: { 'Cache-Control': 'public, s-maxage=30, stale-while-revalidate=60' } });
  } catch (error) {
    console.error('Error fetching assets:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
