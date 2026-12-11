export const STOCK_SYMBOLS = [
  'AAPL', 'GOOGL', 'MSFT', 'TSLA', 'AMZN', 'NVDA', 'META', 'JPM', 'V', 'JNJ',
  'WMT', 'PG', 'UNH', 'HD', 'MA', 'INTC', 'CRM', 'IBM', 'BA', 'GE',
  'KO', 'PEP', 'MCD', 'NFLX', 'AMD',
] as const;

export const CRYPTO_SYMBOLS = ['BTC', 'ETH', 'SOL', 'XRP', 'ADA', 'DOGE', 'MATIC', 'AVAX', 'LINK', 'UNI'] as const;

const CRYPTO_SET = new Set<string>(CRYPTO_SYMBOLS);

export function isCryptoSymbol(symbol: string) {
  return CRYPTO_SET.has(symbol.toUpperCase());
}

/** Our symbol -> Yahoo Finance symbol. MATIC was rebranded to POL on Yahoo. */
export const YAHOO_SYMBOL_MAP: Record<string, string> = {
  ...Object.fromEntries(STOCK_SYMBOLS.map((s) => [s, s])),
  ...Object.fromEntries(CRYPTO_SYMBOLS.map((s) => [s, `${s}-USD`])),
  MATIC: 'POL28321-USD',
  UNI: 'UNI7083-USD', // plain UNI-USD returns no data on Yahoo
};

const REVERSE_YAHOO_MAP: Record<string, string> = Object.fromEntries(
  Object.entries(YAHOO_SYMBOL_MAP).map(([ours, yahoo]) => [yahoo, ours])
);

export function fromYahooSymbol(yahooSymbol: string) {
  return REVERSE_YAHOO_MAP[yahooSymbol];
}
