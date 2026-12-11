import { Redis } from '@upstash/redis';

// Singleton Redis client. Retries are kept low so an unreachable Redis costs
// milliseconds, not the ~15s of the default exponential backoff; every caller
// treats Redis as an optional cache and falls back when it errors.
export const redis = new Redis({
  url: process.env.UPSTASH_REDIS_URL || process.env.UPSTASH_REDIS_REST_URL || 'https://redis-not-configured.invalid',
  token: process.env.UPSTASH_REDIS_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN || 'missing',
  retry: { retries: 1, backoff: () => 100 },
});

// Cache key constants
export const CACHE_KEYS = {
  stockPrices: 'prices:stocks',
  cryptoPrices: 'prices:crypto',
  liveQuotes: 'prices:quotes',
  refreshLock: 'prices:refresh_lock',   // throttle background refresh
  quotePrefix: (symbol: string) => `quote:${symbol}`,
  historyPrefix: (symbol: string, range: string) => `history:${symbol}:${range}`,
  newsPrefix: (symbol: string) => `news:${symbol}`,
  marketStatus: 'market:status',
  coingeckoMapping: 'mapping:coingecko',
} as const;

// TTL constants in seconds
export const CACHE_TTL = {
  livePrices: 90,       // 90s (refreshed every 60s by cron)
  singleQuote: 30,      // 30s
  history1D: 300,       // 5m
  history1W: 900,       // 15m
  history1M: 3600,      // 1h
  historyLong: 14400,   // 4h
  news: 300,            // 5m
  marketStatus: 60,     // 1m
  coingeckoMapping: 86400, // 24h
} as const;
