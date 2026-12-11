/**
 * @jest-environment node
 */
import { valuePortfolio } from './snapshots';

describe('valuePortfolio', () => {
  it('adds cash to holdings at live prices', () => {
    const v = valuePortfolio(
      1000,
      [
        { assetSymbol: 'AAPL', quantity: 2, avgBuyPrice: 100 },
        { assetSymbol: 'BTC', quantity: 0.5, avgBuyPrice: 40000 },
      ],
      { AAPL: 150, BTC: 50000 }
    );
    expect(v.holdingsValue).toBe(2 * 150 + 0.5 * 50000);
    expect(v.totalValue).toBe(1000 + 300 + 25000);
    expect(v.cashBalance).toBe(1000);
  });

  it('falls back to cost basis when a live price is missing', () => {
    const v = valuePortfolio(0, [{ assetSymbol: 'XYZ', quantity: 3, avgBuyPrice: 10 }], {});
    expect(v.totalValue).toBe(30);
  });

  it('handles an empty portfolio', () => {
    expect(valuePortfolio(10000, [], {}).totalValue).toBe(10000);
  });
});
