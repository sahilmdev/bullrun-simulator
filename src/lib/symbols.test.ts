import { CRYPTO_SYMBOLS, STOCK_SYMBOLS, YAHOO_SYMBOL_MAP, fromYahooSymbol, isCryptoSymbol } from './symbols';

describe('symbols', () => {
  it('covers all 35 tradable assets', () => {
    expect(STOCK_SYMBOLS.length + CRYPTO_SYMBOLS.length).toBe(35);
    expect(Object.keys(YAHOO_SYMBOL_MAP)).toHaveLength(35);
  });

  it('maps crypto to the Yahoo tickers that actually return data', () => {
    expect(YAHOO_SYMBOL_MAP.BTC).toBe('BTC-USD');
    expect(YAHOO_SYMBOL_MAP.MATIC).toBe('POL28321-USD');
    expect(YAHOO_SYMBOL_MAP.UNI).toBe('UNI7083-USD');
    expect(YAHOO_SYMBOL_MAP.AAPL).toBe('AAPL');
  });

  it('round-trips Yahoo tickers back to app symbols', () => {
    for (const [ours, yahoo] of Object.entries(YAHOO_SYMBOL_MAP)) {
      expect(fromYahooSymbol(yahoo)).toBe(ours);
    }
  });

  it('tells crypto from stocks', () => {
    expect(isCryptoSymbol('ETH')).toBe(true);
    expect(isCryptoSymbol('MSFT')).toBe(false);
  });
});
