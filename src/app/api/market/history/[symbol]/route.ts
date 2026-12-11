import { NextRequest, NextResponse } from 'next/server';
import { YAHOO_SYMBOL_MAP } from '@/lib/symbols';

const RANGES = new Set(['6H', '1D', '1W', '1M', '1Y', '5Y', 'ALL']);

// GET /api/market/history/AAPL?range=1M - legacy path kept for compatibility.
// Validates input, then hands over to /api/price-history, the single source of
// chart data (so there is one cache and one set of provider rules).
export async function GET(req: NextRequest, { params }: { params: Promise<{ symbol: string }> }) {
  const { symbol: raw } = await params;
  const symbol = raw.toUpperCase();
  const range = (req.nextUrl.searchParams.get('range') || '1D').toUpperCase();
  if (!Object.prototype.hasOwnProperty.call(YAHOO_SYMBOL_MAP, symbol)) {
    return NextResponse.json({ error: 'Unsupported symbol' }, { status: 400 });
  }
  if (!RANGES.has(range)) {
    return NextResponse.json({ error: 'Invalid range' }, { status: 400 });
  }
  const url = new URL('/api/price-history', req.url);
  url.searchParams.set('symbol', symbol);
  url.searchParams.set('range', range);
  return NextResponse.redirect(url, 308);
}
