import type { FreshnessStatus, DataSourceStatus } from "@/lib/types/football";

interface CacheEntry<T> {
  data: T;
  fetchedAt: number; // Date.now() ms
  ttlMs: number;
}

// Module-level singleton — survives across Next.js API route invocations in dev
const store = new Map<string, CacheEntry<unknown>>();

// Thresholds for the freshness indicator
const FRESH_MS  = 5  * 60 * 1000; // < 5 min  → green
const STALE_MS  = 30 * 60 * 1000; // < 30 min → yellow

export function cacheGet<T>(key: string): T | null {
  const entry = store.get(key);
  if (!entry) return null;
  if (Date.now() > entry.fetchedAt + entry.ttlMs) {
    store.delete(key);
    return null;
  }
  return entry.data as T;
}

export function cacheSet<T>(key: string, data: T, ttlMs: number): void {
  store.set(key, { data, fetchedAt: Date.now(), ttlMs });
}

export function cacheDelete(key: string): void {
  store.delete(key);
}

/** Return when this key was last fetched, or null. */
export function cacheFetchedAt(key: string): string | null {
  const entry = store.get(key);
  if (!entry) return null;
  return new Date(entry.fetchedAt).toISOString();
}

export function cacheFreshnessStatus(key: string): FreshnessStatus {
  const entry = store.get(key);
  if (!entry) return "unavailable";
  const age = Date.now() - entry.fetchedAt;
  if (age < FRESH_MS) return "fresh";
  if (age < STALE_MS) return "stale";
  return "old";
}

export function allDataSourceStatuses(sourceKeys: Record<string, string>): DataSourceStatus[] {
  return Object.entries(sourceKeys).map(([displayName, cacheKey]) => {
    const entry = store.get(cacheKey);
    if (!entry) {
      return { source: displayName, lastFetched: null, status: "unavailable" as FreshnessStatus, ageSeconds: null };
    }
    const ageMs = Date.now() - entry.fetchedAt;
    const ageSeconds = Math.floor(ageMs / 1000);
    let status: FreshnessStatus = "old";
    if (ageMs < FRESH_MS) status = "fresh";
    else if (ageMs < STALE_MS) status = "stale";
    return {
      source: displayName,
      lastFetched: new Date(entry.fetchedAt).toISOString(),
      status,
      ageSeconds,
    };
  });
}

/** Convenience: cache-aside fetch. If key is fresh, return cache; else call fetcher and cache result. */
export async function cacheAside<T>(
  key: string,
  ttlMs: number,
  fetcher: () => Promise<T>,
): Promise<T> {
  const hit = cacheGet<T>(key);
  if (hit !== null) return hit;
  const data = await fetcher();
  cacheSet(key, data, ttlMs);
  return data;
}
