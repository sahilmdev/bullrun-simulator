import { NextRequest, NextResponse, after } from 'next/server';
import connectToDatabase from '@/lib/mongodb';
import { PriceHistoryModel } from '@/lib/models/schemas';
import { fetchHistoricalData } from '@/lib/yahoofinance';
import { fetchCryptoHistory } from '@/lib/coingecko';
import { isCryptoSymbol, YAHOO_SYMBOL_MAP } from '@/lib/symbols';
import { redis, CACHE_KEYS, CACHE_TTL } from '@/lib/redis';

const HISTORY_TTL: Record<string, number> = { '6H': 60, '1D': CACHE_TTL.history1D, '1W': CACHE_TTL.history1W, '1M': CACHE_TTL.history1M };

// GET /api/price-history?symbol=AAPL&from=timestamp&to=timestamp&range=1D
export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const symbol = searchParams.get('symbol')?.toUpperCase();
    const range = (searchParams.get('range') || '1D').toUpperCase(); // 6H, 1D, 1W, 1M, 1Y, 5Y, ALL
    
    if (!symbol || !YAHOO_SYMBOL_MAP[symbol]) {
      return NextResponse.json(
        { error: 'A supported symbol parameter is required' },
        { status: 400 }
      );
    }

    if (!['6H', '1D', '1W', '1M', '1Y', '5Y', 'ALL'].includes(range)) {
      return NextResponse.json({ error: 'Invalid range' }, { status: 400 });
    }

    // Redis cache of the final, downsampled series
    const cacheKey = CACHE_KEYS.historyPrefix(symbol, range);
    try {
      const hit = await redis.get<{ time: number; price: number }[]>(cacheKey);
      if (hit && hit.length > 0) return NextResponse.json(hit);
    } catch (e) {
      console.error('History cache read failed:', e);
    }

    await connectToDatabase();

    const now = Date.now();
    let startTime: number;
    let endTime: number = now;
    let maxDataPoints: number;
    let yahooInterval: '1m' | '2m' | '5m' | '15m' | '30m' | '1h' | '1d' | '1wk' | '1mo' = '1d';

    // Calculate time range and max data points based on range parameter
    switch (range) {
      case '6H':
        startTime = now - (6 * 60 * 60 * 1000);
        maxDataPoints = 360; 
        yahooInterval = '1m';
        break;
      case '1D':
        startTime = now - (24 * 60 * 60 * 1000);
        maxDataPoints = 288; // every 5 mins
        yahooInterval = '2m'; // Increased resolution for 1D
        break;
      case '1W':
        startTime = now - (7 * 24 * 60 * 60 * 1000);
        maxDataPoints = 336; // every 30 mins
        yahooInterval = '15m'; // Increased resolution for 1W
        break;
      case '1M':
        startTime = now - (30 * 24 * 60 * 60 * 1000);
        maxDataPoints = 360; // every 2 hours
        yahooInterval = '1h';
        break;
      case '1Y':
        startTime = now - (365 * 24 * 60 * 60 * 1000);
        maxDataPoints = 365; // daily
        yahooInterval = '1d';
        break;
      case '5Y':
        startTime = now - (5 * 365 * 24 * 60 * 60 * 1000);
        maxDataPoints = 260; // weekly
        yahooInterval = '1wk';
        break;
      case 'ALL':
        startTime = now - (10 * 365 * 24 * 60 * 60 * 1000); // 10 years
        maxDataPoints = 500;
        yahooInterval = '1mo';
        break;
      default:
        startTime = now - (24 * 60 * 60 * 1000);
        maxDataPoints = 288;
        yahooInterval = '5m';
    }

    // Source of truth: the provider's series at the interval matching the range.
    // Stored history is mixed-granularity (minute data for recent weeks, sparse
    // older points, some stale fallback prices), so it is only a fallback.
    let priceHistory: { timestamp: number; price: number }[] = [];
    // Yahoo covers stocks and crypto at every interval; CoinGecko is the
    // crypto fallback (its free tier caps history and granularity).
    try {
      priceHistory = await fetchHistoricalData(symbol, startTime, endTime, yahooInterval);
    } catch (apiError) {
      console.error('Yahoo history fetch failed:', apiError);
    }
    if (priceHistory.length === 0 && isCryptoSymbol(symbol)) {
      try {
        priceHistory = await fetchCryptoHistory(symbol, startTime, endTime);
      } catch (apiError) {
        console.error('CoinGecko history fetch failed:', apiError);
      }
    }

    if (priceHistory.length > 0) {
      const bulkOps = priceHistory.map(entry => ({
        updateOne: {
          filter: { symbol, timestamp: entry.timestamp },
          update: { $set: { symbol, timestamp: entry.timestamp, price: entry.price } },
          upsert: true,
        },
      }));
      after(() => PriceHistoryModel.bulkWrite(bulkOps, { ordered: false }).then(() => {}, e => console.error('Bulk write error:', e)));
    } else {
      priceHistory = await PriceHistoryModel
        .find({ symbol, timestamp: { $gte: startTime, $lte: endTime } })
        .sort({ timestamp: 1 })
        .select('timestamp price -_id')
        .lean();
    }

    priceHistory = priceHistory
      .filter(p => p.timestamp >= startTime && p.timestamp <= now && Number.isFinite(p.price) && p.price > 0)
      .sort((x, y) => x.timestamp - y.timestamp);

    // Resample into equal time buckets (last price per bucket) so points are
    // evenly spread over time instead of clustering where data is dense.
    const bucketMs = Math.max(60_000, Math.ceil((endTime - startTime) / maxDataPoints));
    const buckets = new Map<number, { timestamp: number; price: number }>();
    for (const p of priceHistory) {
      buckets.set(Math.floor(p.timestamp / bucketMs), p);
    }
    const result = Array.from(buckets.values());

    // Convert to expected format
    const formattedResult = result.map(item => ({
      time: item.timestamp,
      price: item.price
    }));

    if (formattedResult.length > 0) {
      await redis.set(cacheKey, formattedResult, { ex: HISTORY_TTL[range] ?? CACHE_TTL.historyLong }).catch(() => {});
    }
    return NextResponse.json(formattedResult);

  } catch (error) {
    console.error('Error fetching price history:', error);
    return NextResponse.json(
      { error: 'Failed to fetch price history' },
      { status: 500 }
    );
  }
}
