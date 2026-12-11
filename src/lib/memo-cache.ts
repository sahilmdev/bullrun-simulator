/** Tiny per-instance TTL cache for data that rarely changes (assets, badges). */
const store = new Map<string, { value: unknown; expires: number; pending?: Promise<unknown> }>();

export async function cached<T>(key: string, ttlMs: number, load: () => Promise<T>): Promise<T> {
  const hit = store.get(key);
  if (hit && hit.expires > Date.now()) return hit.value as T;
  if (hit?.pending) return hit.pending as Promise<T>;
  const pending = load();
  store.set(key, { value: hit?.value, expires: 0, pending });
  try {
    const value = await pending;
    store.set(key, { value, expires: Date.now() + ttlMs });
    return value;
  } catch (e) {
    store.delete(key);
    throw e;
  }
}

/** Lets browsers and the CDN reuse the response for 5 minutes. */
export const PUBLIC_CACHE_HEADERS = { 'Cache-Control': 'public, s-maxage=300, stale-while-revalidate=600' };
