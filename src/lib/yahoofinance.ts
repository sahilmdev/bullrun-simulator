/**
 * Yahoo Finance API utilities for fetching historical price data
 * Using yahoo-finance2 library - unlimited free access to full historical data
 * No rate limits, no authentication needed
 */

import { YAHOO_SYMBOL_MAP, fromYahooSymbol } from './symbols';

interface YahooFinanceHistoryPoint {
  timestamp: number;
  price: number;
}

/**
 * Fetch historical price data from Yahoo Finance
 * @param symbol - Asset symbol (e.g., 'BTC', 'ETH', 'AAPL')
 * @param fromDate - Start date (timestamp in ms)
 * @param toDate - End date (timestamp in ms)
 * @returns Array of {timestamp, price} objects
 */
export async function fetchHistoricalData(
  symbol: string,
  fromDate: number,
  toDate: number,
  interval: '1m' | '2m' | '5m' | '15m' | '30m' | '1h' | '1d' | '1wk' | '1mo' = '1d'
): Promise<YahooFinanceHistoryPoint[]> {
  const yahooSymbol = YAHOO_SYMBOL_MAP[symbol];
  
  if (!yahooSymbol) {
    throw new Error(`Unknown symbol: ${symbol}`);
  }

  try {
    // Dynamic import to avoid issues at build time
    const YahooFinance = await import('yahoo-finance2').then(m => m.default);
    const yf = new YahooFinance({ suppressNotices: ['ripHistorical', 'yahooSurvey'] });

    // Use chart() instead of historical() - more reliable and avoids null value errors
    const result = await yf.chart(yahooSymbol, {
      period1: new Date(fromDate),
      period2: new Date(toDate),
      interval, 
    });

    if (!result.quotes || result.quotes.length === 0) {
      console.warn(`  ⚠️ No price data returned for ${symbol}`);
      return [];
    }

    // Convert Yahoo Finance data to our format
    const history = result.quotes
      .filter((q: any) => q && q.close != null && q.date)
      .map((q: any) => ({
        timestamp: new Date(q.date).getTime(),
        price: q.close,
      }));

    return history;
  } catch (error) {
    console.error(`  ❌ Error fetching ${symbol}:`, error);
    return [];
  }
}

/**
 * Batch fetch multiple symbols with built-in delays
 * Yahoo Finance has no documented rate limits for historical data
 */
export async function fetchMultipleSymbols(
  symbols: string[],
  fromDate: number,
  toDate: number,
  delayMs: number = 100 // Minimal delay since no rate limits
): Promise<Record<string, YahooFinanceHistoryPoint[]>> {
  const YahooFinance = await import('yahoo-finance2').then(m => m.default);
  const yf = new YahooFinance();
  const results: Record<string, YahooFinanceHistoryPoint[]> = {};

  for (const symbol of symbols) {
    try {
      const history = await fetchHistoricalData(symbol, fromDate, toDate);
      results[symbol] = history;
      
      // Small delay just to be courteous
      await new Promise(resolve => setTimeout(resolve, delayMs));
    } catch (error) {
      console.error(`Failed to fetch ${symbol}:`, error);
      results[symbol] = [];
    }
  }

  return results;
}

/**
 * Test Yahoo Finance connection
 */
export async function testYahooFinanceConnection(): Promise<boolean> {
  try {
    const YahooFinance = await import('yahoo-finance2').then(m => m.default);
    const yf = new YahooFinance();
    
    const quote = await yf.quote('AAPL');
    
    if (quote && quote.regularMarketPrice) {
      console.log(`✅ Yahoo Finance working. AAPL price: $${quote.regularMarketPrice}`);
      return true;
    }
    
    return false;
  } catch (error) {
    console.error('❌ Yahoo Finance test failed:', error);
    return false;
  }
}

export interface LiveQuote {
  price: number;
  change: number;
  changePercent: number;
  marketCap?: number;
}

let yfInstance: any = null;
async function getYahoo() {
  if (!yfInstance) {
    const YahooFinance = await import('yahoo-finance2').then(m => m.default);
    yfInstance = new YahooFinance({ suppressNotices: ['ripHistorical', 'yahooSurvey'] });
  }
  return yfInstance;
}

/** One batched Yahoo call for many of our symbols. Unknown symbols are skipped. */
export async function fetchYahooQuotes(symbols: string[]): Promise<Record<string, LiveQuote>> {
  const yahooSymbols = symbols.map(s => YAHOO_SYMBOL_MAP[s.toUpperCase()]).filter(Boolean);
  if (yahooSymbols.length === 0) return {};
  const yf = await getYahoo();
  const quotes = await yf.quote(yahooSymbols, {}, { validateResult: false });
  const results: Record<string, LiveQuote> = {};
  for (const q of Array.isArray(quotes) ? quotes : [quotes]) {
    const ours = fromYahooSymbol(q?.symbol);
    if (ours && typeof q.regularMarketPrice === 'number' && q.regularMarketPrice > 0) {
      results[ours] = {
        price: q.regularMarketPrice,
        change: q.regularMarketChange || 0,
        changePercent: q.regularMarketChangePercent || 0,
        marketCap: q.marketCap || undefined,
      };
    }
  }
  return results;
}
