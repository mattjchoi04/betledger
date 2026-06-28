"use client";

import { useEffect, useState } from "react";
import type { DataSourceStatus, DataStatusResponse, FreshnessStatus } from "@/lib/types/football";

const STATUS_COLOR: Record<FreshnessStatus, string> = {
  fresh:       "var(--accent-green)",
  stale:       "var(--accent-orange)",
  old:         "var(--loss-red)",
  unavailable: "var(--text-muted)",
};

const STATUS_LABEL: Record<FreshnessStatus, string> = {
  fresh:       "Live",
  stale:       "Stale",
  old:         "Old",
  unavailable: "—",
};

function Dot({ status }: { status: FreshnessStatus }) {
  const color = STATUS_COLOR[status];
  return (
    <span
      className="inline-block w-1.5 h-1.5 rounded-full flex-shrink-0"
      style={{ backgroundColor: color, boxShadow: status === "fresh" ? `0 0 4px ${color}` : undefined }}
    />
  );
}

function formatAge(ageSeconds: number | null): string {
  if (ageSeconds === null) return "";
  if (ageSeconds < 60)   return `${ageSeconds}s ago`;
  if (ageSeconds < 3600) return `${Math.floor(ageSeconds / 60)}m ago`;
  return `${Math.floor(ageSeconds / 3600)}h ago`;
}

export function DataFreshnessBar() {
  const [sources, setSources] = useState<DataSourceStatus[]>([]);
  const [loading, setLoading] = useState(true);

  async function refresh() {
    try {
      const res = await fetch("/api/data-status", { cache: "no-store" });
      if (!res.ok) return;
      const json: DataStatusResponse = await res.json();
      setSources(json.sources);
    } catch {
      // Silently fail — the indicator is non-critical
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { refresh(); }, []);

  if (loading || sources.length === 0) return null;

  return (
    <div
      className="flex items-center gap-3 px-4 py-2 border-t"
      style={{ borderColor: "var(--border-subtle)" }}
    >
      {sources.map((s) => (
        <div
          key={s.source}
          className="flex items-center gap-1.5 group relative"
          title={
            s.ageSeconds !== null
              ? `${s.source}: last updated ${formatAge(s.ageSeconds)}`
              : `${s.source}: not yet fetched`
          }
        >
          <Dot status={s.status} />
          <span
            className="text-[9px] uppercase tracking-[0.1em] font-mono"
            style={{ color: STATUS_COLOR[s.status] }}
          >
            {STATUS_LABEL[s.status]}
          </span>
        </div>
      ))}
      <span className="ml-auto text-[9px] text-text-muted font-mono tracking-wider">
        data feeds
      </span>
    </div>
  );
}
