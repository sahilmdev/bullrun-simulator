import { getCoinGeckoMapping } from './get-coingecko-mapping';
import { fetchYahooQuotes, type LiveQuote } from './yahoofinance';
import { STOCK_SYMBOLS, CRYPTO_SYMBOLS } from './symbols';
import { redis, CACHE_KEYS, CACHE_TTL } from './redis';

export type QuoteMap = Record<string, LiveQuote>;

async function finnhubQuotes(symbols: string[]): Promise<QuoteMap> {
  const key = process.env.FINNHUB_API_KEY;
  if (!key || symbols.length === 0) return {};
  const results = await Promise.allSettled(
    symbols.map(async (symbol) => {
      const res = await fetch(`https://finnhub.io/api/v1/quote?symbol=${symbol}&token=${key}`, { cache: 'no-store' });
      if (!res.ok) throw new Error(`Finnhub fetch failed for ${symbol}`);
      const d = await res.json();
      return { symbol, q: { price: d.c, change: d.d ?? 0, changePercent: d.dp ?? 0 } as LiveQuote };
    })
  );
  const out: QuoteMap = {};
  for (const r of results) if (r.status === 'fulfilled' && r.value.q.price > 0) out[r.value.symbol] = r.value.q;
  return out;
}

async function coingeckoQuotes(symbols: string[]): Promise<QuoteMap> {
  if (symbols.length === 0) return {};
  try {
    const mapping = await getCoinGeckoMapping();
    const wanted = Object.entries(mapping).filter(([s]) => symbols.includes(s));
    if (wanted.length === 0) return {};
    const ids = wanted.map(([, id]) => id).join(',');
    const res = await fetch(
      `https://api.coingecko.com/api/v3/simple/price?ids=${ids}&vs_currencies=usd&include_24hr_change=true`,
      { cache: 'no-store' }
    );
    if (!res.ok) throw new Error('CoinGecko fetch failed');
    const data = await res.json();
    const out: QuoteMap = {};
    for (const [symbol, id] of wanted) {
      const p = data[id]?.usd;
      if (p) {
        const pct = data[id]?.usd_24h_change ?? 0;
        out[symbol] = { price: p, changePercent: pct, change: p - p / (1 + pct / 100) };
      }
    }
    return out;
  } catch (error) {
    console.error('Error fetching crypto prices:', error);
    return {};
  }
}

/** Yahoo first (covers every asset in one call), then Finnhub/CoinGecko for anything missing. */
export async function fetchAllQuotes(): Promise<{ stocks: QuoteMap; crypto: QuoteMap }> {
  let yahoo: QuoteMap = {};
  try {
    yahoo = await fetchYahooQuotes([...STOCK_SYMBOLS, ...CRYPTO_SYMBOLS]);
  } catch (error) {
    console.error('Yahoo batch quote failed, falling back:', error);
  }
  const stocks: QuoteMap = {};
  const crypto: QuoteMap = {};
  for (const s of STOCK_SYMBOLS) if (yahoo[s]) stocks[s] = yahoo[s];
  for (const s of CRYPTO_SYMBOLS) if (yahoo[s]) crypto[s] = yahoo[s];

  const [fh, cg] = await Promise.all([
    finnhubQuotes(STOCK_SYMBOLS.filter((s) => !stocks[s])),
    coingeckoQuotes(CRYPTO_SYMBOLS.filter((s) => !crypto[s])),
  ]);
  return { stocks: { ...fh, ...stocks }, crypto: { ...cg, ...crypto } };
}

// In-process fallback so prices keep working if Redis is down or unconfigured.
let memQuotes: { data: QuoteMap; at: number } | null = null;

const toPriceMap = (q: QuoteMap) => Object.fromEntries(Object.entries(q).map(([s, v]) => [s, v.price]));

/** Fetch fresh quotes and write them to Redis. Returns the merged quote map. */
export async function refreshPriceCache(): Promise<QuoteMap> {
  const { stocks, crypto } = await fetchAllQuotes();
  const all = { ...stocks, ...crypto };
  if (Object.keys(all).length === 0) throw new Error('No market data available from any provider');
  memQuotes = { data: all, at: Date.now() };
  await Promise.all([
    redis.set(CACHE_KEYS.stockPrices, toPriceMap(stocks), { ex: CACHE_TTL.livePrices }),
    redis.set(CACHE_KEYS.cryptoPrices, toPriceMap(crypto), { ex: CACHE_TTL.livePrices }),
    redis.set(CACHE_KEYS.liveQuotes, all, { ex: CACHE_TTL.livePrices }),
  ]).catch((e) => console.error('Redis write failed (using memory cache):', e?.message || e));
  return all;
}

export async function getCachedQuotes(): Promise<QuoteMap | null> {
  try {
    const hit = await redis.get<QuoteMap>(CACHE_KEYS.liveQuotes);
    if (hit) return hit;
  } catch (e: any) {
    console.error('Redis read failed (using memory cache):', e?.message || e);
  }
  if (memQuotes && Date.now() - memQuotes.at < CACHE_TTL.livePrices * 1000) return memQuotes.data;
  return null;
}

/**
 * Authoritative server-side price for trading. Uses the live cache if present,
 * otherwise fetches a fresh quote. Returns null if no live price is available.
 */
export async function getServerPrice(symbol: string): Promise<number | null> {
  const sym = symbol.toUpperCase();
  try {
    const cached = await getCachedQuotes();
    if (cached?.[sym]?.price) return cached[sym].price;
  } catch (e) {
    console.error('Redis read failed in getServerPrice:', e);
  }
  try {
    const fresh = await fetchYahooQuotes([sym]);
    if (fresh[sym]?.price) return fresh[sym].price;
  } catch (e) {
    console.error(`Live quote failed for ${sym}:`, e);
  }
  return null;
}
