import { NextRequest, NextResponse } from 'next/server';
import { fetchYahooQuotes, type LiveQuote } from '@/lib/yahoofinance';
import { YAHOO_SYMBOL_MAP } from '@/lib/symbols';

// Per-symbol server cache (30s). The old version cached one response for all
// requests, so a call for different symbols got the previous caller's data.
const cache = new Map<string, { quote: LiveQuote; at: number }>();
const CACHE_TTL = 30_000;

export async function GET(request: NextRequest) {
  try {
    const symbolsParam = request.nextUrl.searchParams.get('symbols');
    if (!symbolsParam) {
      return NextResponse.json({ error: 'Symbols parameter is required' }, { status: 400 });
    }
    const symbols = [...new Set(symbolsParam.split(',').map((s) => s.trim().toUpperCase()))].filter((s) => YAHOO_SYMBOL_MAP[s]);
    if (symbols.length === 0) {
      return NextResponse.json({ error: 'No supported symbols provided' }, { status: 400 });
    }

    const now = Date.now();
    const results: Record<string, LiveQuote> = {};
    const missing: string[] = [];
    for (const s of symbols) {
      const hit = cache.get(s);
      if (hit && now - hit.at < CACHE_TTL) results[s] = hit.quote;
      else missing.push(s);
    }

    if (missing.length > 0) {
      const fresh = await fetchYahooQuotes(missing);
      for (const [s, q] of Object.entries(fresh)) {
        cache.set(s, { quote: q, at: now });
        results[s] = q;
      }
    }
    return NextResponse.json(results);
  } catch (error) {
    console.error('Error fetching batch quotes:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
