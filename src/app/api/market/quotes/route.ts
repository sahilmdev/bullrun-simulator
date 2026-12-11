import { NextResponse, after } from 'next/server';
import { redis, CACHE_KEYS } from '@/lib/redis';
import { refreshPriceCache, getCachedQuotes, type QuoteMap } from '@/lib/market-fetchers';

export const dynamic = 'force-dynamic';

function respond(quotes: QuoteMap, source: string) {
  const prices: Record<string, number> = {};
  const changes: Record<string, { change: number; changePercent: number; marketCap?: number }> = {};
  for (const [s, q] of Object.entries(quotes)) {
    prices[s] = q.price;
    changes[s] = { change: q.change, changePercent: q.changePercent, marketCap: q.marketCap };
  }
  return NextResponse.json({ prices, changes, timestamp: Date.now(), source });
}

export async function GET() {
  let cached: QuoteMap | null = null;
  try {
    cached = await getCachedQuotes();
  } catch (e) {
    console.error('Redis read failed:', e);
  }

  if (cached && Object.keys(cached).length > 0) {
    // At most one background refresh per 30s across all users. `after()` keeps
    // the serverless function alive until the refresh finishes.
    try {
      const lock = await redis.set(CACHE_KEYS.refreshLock, '1', { nx: true, ex: 30 });
      if (lock) {
        after(async () => {
          try {
            await refreshPriceCache();
          } catch (error) {
            await redis.del(CACHE_KEYS.refreshLock).catch(() => {});
            console.error('Background cache refresh failed:', error);
          }
        });
      }
    } catch (e) {
      console.error('Refresh lock failed:', e);
    }
    return respond(cached, 'cache');
  }

  try {
    return respond(await refreshPriceCache(), 'fresh');
  } catch (error) {
    console.error('Market data fetch failed:', error);
    return NextResponse.json({ error: 'Market data unavailable' }, { status: 503 });
  }
}
