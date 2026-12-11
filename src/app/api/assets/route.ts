import { NextResponse } from 'next/server';
import connectToDatabase from '@/lib/mongodb';
import { AssetModel } from '@/lib/models/schemas';
import { cached, PUBLIC_CACHE_HEADERS } from '@/lib/memo-cache';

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
    return NextResponse.json(assets, { headers: PUBLIC_CACHE_HEADERS });
  } catch (error) {
    console.error('Error fetching assets:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
