import type { GameOddsRow } from "@/lib/types/football";

const KEY    = "bl:odds:wc";
const TTL_MS = 24 * 60 * 60 * 1000; // 24 hours

interface Envelope {
  map:      Record<string, GameOddsRow>;
  cachedAt: number;
  date:     string; // YYYY-MM-DD — also invalidate on day change
}

export function loadCachedOdds(): Record<string, GameOddsRow> | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    const env: Envelope = JSON.parse(raw);
    const today = new Date().toISOString().slice(0, 10);
    if (env.date !== today || Date.now() - env.cachedAt > TTL_MS) {
      localStorage.removeItem(KEY);
      return null;
    }
    return env.map;
  } catch {
    return null;
  }
}

export function saveCachedOdds(map: Record<string, GameOddsRow>): void {
  if (typeof window === "undefined") return;
  try {
    const today = new Date().toISOString().slice(0, 10);
    localStorage.setItem(KEY, JSON.stringify({ map, cachedAt: Date.now(), date: today } satisfies Envelope));
  } catch { /* storage quota exceeded — skip silently */ }
}
