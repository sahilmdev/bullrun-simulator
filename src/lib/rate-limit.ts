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

export function clientIp(req: Request) {
  return (req.headers.get('x-forwarded-for') || '').split(',')[0].trim() || req.headers.get('x-real-ip') || 'unknown';
}
