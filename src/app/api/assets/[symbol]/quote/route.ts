import { NextRequest, NextResponse } from 'next/server';

// Shared map: includes the special Yahoo tickers for MATIC and UNI.
import { YAHOO_SYMBOL_MAP } from '@/lib/symbols';

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ symbol: string }> }
) {
  try {
    const { symbol: rawSymbol } = await params;
    const symbol = rawSymbol.toUpperCase();
    const yahooSymbol = Object.prototype.hasOwnProperty.call(YAHOO_SYMBOL_MAP, symbol) ? YAHOO_SYMBOL_MAP[symbol] : undefined;

    if (!yahooSymbol) {
      return NextResponse.json({ error: 'Symbol not supported' }, { status: 400 });
    }

    // Dynamic import to avoid issues at build time
    const YahooFinance = await import('yahoo-finance2').then(m => m.default);
    const yf = new YahooFinance({ suppressNotices: ['ripHistorical'] });

    const quote = await yf.quote(yahooSymbol);

    if (!quote || quote.regularMarketPrice == null) {
      return NextResponse.json({ error: 'Quote unavailable right now' }, { status: 503 });
    }

    return NextResponse.json({
      symbol,
      price: quote.regularMarketPrice,
      change: quote.regularMarketChange || 0,
      changePercent: quote.regularMarketChangePercent || 0,
      timestamp: Date.now(),
    });
  } catch (error) {
    console.error('Error fetching quote:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
