import type { AnalysisResult } from "@/lib/types/analysis";

const PREFIX = "bl:analysis:";
const TTL_MS = 3 * 60 * 60 * 1000; // 3 hours

interface Envelope {
  result:   AnalysisResult;
  cachedAt: number;
}

function storageKey(fixtureId: number) {
  return `${PREFIX}${fixtureId}`;
}

export function loadCachedAnalysis(fixtureId: number): AnalysisResult | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(storageKey(fixtureId));
    if (!raw) return null;
    const env: Envelope = JSON.parse(raw);
    if (Date.now() - env.cachedAt > TTL_MS) {
      localStorage.removeItem(storageKey(fixtureId));
      return null;
    }
    return env.result;
  } catch {
    return null;
  }
}

export function saveAnalysisToCache(fixtureId: number, result: AnalysisResult): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(storageKey(fixtureId), JSON.stringify({ result, cachedAt: Date.now() } satisfies Envelope));
  } catch { /* storage quota exceeded — skip silently */ }
}

export function loadAllCachedAnalyses(fixtureIds: number[]): Record<number, AnalysisResult> {
  const out: Record<number, AnalysisResult> = {};
  for (const id of fixtureIds) {
    const r = loadCachedAnalysis(id);
    if (r) out[id] = r;
  }
  return out;
}
