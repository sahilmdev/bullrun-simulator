import { redis } from '@/lib/redis';

// Per-instance fallback used when Redis is unreachable, so limits still apply
// (per server instance rather than globally).
const memory = new Map<string, { count: number; resetAt: number }>();

function memoryHit(key: string, windowSec: number) {
  const now = Date.now();
  const entry = memory.get(key);
  if (!entry || entry.resetAt < now) {
    memory.set(key, { count: 1, resetAt: now + windowSec * 1000 });
    if (memory.size > 10_000) for (const [k, v] of memory) if (v.resetAt < now) memory.delete(k);
    return 1;
  }
  return ++entry.count;
}

/** Fixed-window rate limit. Returns true if the call is allowed. */
export async function rateLimit(key: string, limit: number, windowSec: number): Promise<boolean> {
  const k = `rl:${key}`;
  try {
    const count = await redis.incr(k);
    if (count === 1) await redis.expire(k, windowSec);
    return count <= limit;
  } catch {
    return memoryHit(k, windowSec) <= limit;
  }
}

/**
 * The caller's IP, from headers the hosting platform sets itself. The first
 * X-Forwarded-For entry is NOT used: clients can put anything there, which
 * would give an attacker a fresh rate-limit bucket on every request.
 * On Vercel `x-vercel-forwarded-for` / `x-real-ip` are set by the edge; locally
 * there is no proxy, so all requests share the 'unknown' bucket.
 */
export function ipFromHeaders(headers: Headers | Record<string, string | string[] | undefined>) {
  const get = (name: string) => {
    if (headers instanceof Headers) return headers.get(name) ?? undefined;
    const v = headers[name];
    return Array.isArray(v) ? v[0] : v;
  };
  const ip = (get('x-vercel-forwarded-for') || get('x-real-ip') || '').split(',')[0].trim();
  return ip || 'unknown';
}

export function clientIp(req: Request) {
  return ipFromHeaders(req.headers);
}
