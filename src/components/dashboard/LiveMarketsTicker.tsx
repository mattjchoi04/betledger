"use client";

import { useEffect, useState } from "react";
import { Radio } from "lucide-react";
import { cn } from "@/lib/cn";

interface TickerGame {
  id: number;
  homeTeam: string;
  awayTeam: string;
  kickoff: string;
  competition: string;
  status?: string;
  elapsed?: number | null;
  goalsHome?: number | null;
  goalsAway?: number | null;
}

const STATUS_LIVE = new Set(["1H", "2H", "ET", "P"]);

export function LiveMarketsTicker() {
  const [games, setGames] = useState<TickerGame[]>([]);
  const [loading, setLoading] = useState(true);

  const fetchGames = async () => {
    try {
      const today = new Date().toISOString().slice(0, 10);
      const res = await fetch(`/api/gamedata?date=${today}`, { cache: "no-store" });
      if (!res.ok) return;
      const data = await res.json() as { fixtures?: TickerGame[] };
      setGames(data.fixtures ?? []);
    } catch { /* non-critical */ } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchGames();
    const id = setInterval(fetchGames, 60_000);
    return () => clearInterval(id);
  }, []);

  if (loading || games.length === 0) return null;

  return (
    <div className="border border-border-subtle rounded-sm bg-bg-surface overflow-hidden">
      <div className="flex items-center gap-2 px-4 py-2 border-b border-border-subtle bg-bg-elevated">
        <Radio size={9} style={{ color: "var(--accent-green)" }} />
        <span className="text-[10px] text-text-muted uppercase tracking-[0.12em] font-medium">
          Live Markets · {new Date().toLocaleDateString("en-US", { month: "short", day: "numeric" })}
        </span>
        <span className="ml-auto text-[9px] text-text-muted font-mono">{games.length} matches today</span>
      </div>

      <div className="flex overflow-x-auto scrollbar-none gap-0 divide-x divide-border-subtle">
        {games.map((g) => {
          const isLive   = g.status ? STATUS_LIVE.has(g.status) : false;
          const isHT     = g.status === "HT";
          const isFT     = g.status && ["FT", "AET", "PEN"].includes(g.status);
          const hasScore = g.goalsHome !== null && g.goalsAway !== null;

          const kickoffStr = new Date(g.kickoff).toLocaleTimeString("en-US", {
            hour: "numeric", minute: "2-digit",
          });

          return (
            <a
              key={g.id}
              href={`/dashboard/predict`}
              className="flex flex-col gap-1.5 px-4 py-3 min-w-[160px] max-w-[180px] hover:bg-bg-elevated transition-colors shrink-0"
            >
              {/* Status */}
              <div className="flex items-center gap-1.5">
                {isLive && (
                  <span className="flex h-1.5 w-1.5 shrink-0">
                    <span className="animate-ping absolute inline-flex h-1.5 w-1.5 rounded-full bg-red-400 opacity-75" />
                    <span className="relative inline-flex rounded-full h-1.5 w-1.5 bg-red-500" />
                  </span>
                )}
                <span className={cn(
                  "text-[9px] font-mono uppercase",
                  isLive ? "text-red-400" :
                  isHT   ? "text-accent-orange" :
                  isFT   ? "text-text-muted" :
                  "text-text-muted"
                )}>
                  {isLive && g.elapsed ? `${g.elapsed}'` :
                   isHT ? "HT" :
                   isFT ? "FT" :
                   kickoffStr}
                </span>
              </div>

              {/* Teams + score */}
              <div className="flex flex-col gap-0.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] text-text-primary font-medium truncate">{g.homeTeam}</span>
                  {hasScore && (
                    <span className={cn(
                      "font-mono text-[12px] font-bold shrink-0 tabular-nums",
                      isLive ? "text-text-primary" : isFT ? "text-text-secondary" : "text-text-muted"
                    )}>{g.goalsHome}</span>
                  )}
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] text-text-primary truncate">{g.awayTeam}</span>
                  {hasScore && (
                    <span className={cn(
                      "font-mono text-[12px] font-bold shrink-0 tabular-nums",
                      isLive ? "text-text-primary" : isFT ? "text-text-secondary" : "text-text-muted"
                    )}>{g.goalsAway}</span>
                  )}
                </div>
              </div>

              {/* Competition label */}
              <span className="text-[9px] text-text-muted font-mono truncate">{g.competition}</span>
            </a>
          );
        })}
      </div>
    </div>
  );
}
