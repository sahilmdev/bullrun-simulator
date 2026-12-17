/**
 * One place for money and number formatting, so every page shows
 * $46,649.04 (not $46649.04), $4.96T (not $4961.72B) and enough decimals for
 * sub-dollar coins ($0.0623, not $0.06). Locale is fixed to en-US so server
 * messages don't depend on the machine's locale.
 */

const usd2 = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', minimumFractionDigits: 2, maximumFractionDigits: 2 });
const usdCompact = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', notation: 'compact', maximumFractionDigits: 2 });
const qty = new Intl.NumberFormat('en-US', { maximumFractionDigits: 8 });

const finite = (n: unknown): number => (typeof n === 'number' && Number.isFinite(n) ? n : 0);

/** Amounts of money: balances, totals, P&L. Always 2 decimals. */
export function formatUSD(n: number | null | undefined) {
  return usd2.format(finite(n));
}

/** Asset prices: 2 decimals from $1 up, up to 6 significant decimals below $1. */
export function formatPrice(n: number | null | undefined) {
  const v = finite(n);
  if (Math.abs(v) >= 1 || v === 0) return usd2.format(v);
  // Keep ~4 significant digits for small coins (0.06234 -> $0.06234).
  const digits = Math.min(6, Math.max(2, 3 - Math.floor(Math.log10(Math.abs(v)))));
  return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', minimumFractionDigits: 2, maximumFractionDigits: digits }).format(v);
}

/** Large values like market cap: $4.96T, $812.4B, $3.2M. */
export function formatCompactUSD(n: number | null | undefined) {
  return usdCompact.format(finite(n));
}

/** Quantities of an asset: no trailing float noise (0.0022999999999999995 -> 0.0023). */
export function formatQuantity(n: number | null | undefined) {
  return qty.format(Number(finite(n).toPrecision(12)));
}

/** Signed money: +$658.57 / -$20.47. */
export function formatSignedUSD(n: number | null | undefined) {
  const v = finite(n);
  return (v > 0 ? '+' : '') + usd2.format(v);
}

/** Signed percentage: +1.23% / -0.40%. */
export function formatPercent(n: number | null | undefined) {
  const v = finite(n);
  return `${v > 0 ? '+' : ''}${v.toFixed(2)}%`;
}

