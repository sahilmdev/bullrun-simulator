import { NextRequest, NextResponse } from 'next/server';
import connectToDatabase from '@/lib/mongodb';
import { AssetModel, PriceHistoryModel } from '@/lib/models/schemas';
import { isCronAuthorized } from '@/lib/api-auth';

export async function POST(request: NextRequest) {
  if (!isCronAuthorized(request)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  try {
    await connectToDatabase();
    
    const { prices } = await request.json();
    
    if (!prices || typeof prices !== 'object') {
      return NextResponse.json({ error: 'Invalid prices data' }, { status: 400 });
    }

    const timestamp = Date.now();

    // Batch update assets using updateMany instead of individual updateOne calls
    const valid = Object.entries(prices).filter(([s, p]) => typeof s === 'string' && typeof p === 'number' && Number.isFinite(p) && p > 0);
    const bulkOps = valid.map(([symbol, price]) => ({
      updateOne: {
        filter: { symbol },
        update: { $set: { price: price as number } }
      }
    }));

    // Save to price history collection
    const historyEntries = valid.map(([symbol, price]) => ({
      symbol,
      timestamp,
      price: price as number,
    }));

    // Execute bulk operations and history insert in parallel
    await Promise.all([
      bulkOps.length > 0 ? AssetModel.bulkWrite(bulkOps) : Promise.resolve(),
      PriceHistoryModel.insertMany(historyEntries, { ordered: false })
    ]);

    return NextResponse.json({ success: true, updated: valid.length });
  } catch (error) {
    console.error('Error updating asset prices:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
