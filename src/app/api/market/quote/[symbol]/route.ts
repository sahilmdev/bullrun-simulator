import { NextRequest, NextResponse } from 'next/server';
import { YAHOO_SYMBOL_MAP } from '@/lib/symbols';
import { getCachedQuotes, refreshPriceCache } from '@/lib/market-fetchers';

// GET /api/market/quote/AAPL - one asset's live quote, from the same shared
// price cache as /api/market/quotes (so every page agrees on the price).
// Only the 35 supported symbols are accepted.
export async function GET(_req: NextRequest, { params }: { params: Promise<{ symbol: string }> }) {
  const { symbol: raw } = await params;
  const symbol = raw.toUpperCase();
  if (!Object.prototype.hasOwnProperty.call(YAHOO_SYMBOL_MAP, symbol)) {
    return NextResponse.json({ error: 'Unsupported symbol' }, { status: 400 });
  }

  try {
    const quotes = (await getCachedQuotes()) ?? (await refreshPriceCache());
    const q = quotes[symbol];
    if (!q) return NextResponse.json({ error: 'Quote unavailable right now' }, { status: 503 });
    return NextResponse.json({
      symbol,
      price: q.price,
      change: q.change,
      changePercent: q.changePercent,
      marketCap: q.marketCap ?? null,
    });
  } catch (error) {
    console.error('Quote failed:', error);
    return NextResponse.json({ error: 'Quote unavailable right now' }, { status: 503 });
  }
}
