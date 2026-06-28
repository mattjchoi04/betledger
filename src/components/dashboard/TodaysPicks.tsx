import { cookies } from "next/headers";
import { createClient } from "@/utils/supabase/server";
import { Brain, TrendingUp, Plus } from "lucide-react";
import type { Confidence } from "@/lib/types";

interface SavedPick {
  market: string;
  side: string;
  edge: number;
  edgeBadge: string;
  confidence: Confidence;
  kalshiImpliedProb: number;
  trueProb: number;
  stake: number;
}

interface ResearchRow {
  id: string;
  game: string;
  kickoff: string | null;
  tournament: string | null;
  team_a: string | null;
  team_b: string | null;
  model_output: {
    picks?: SavedPick[];
    gameAnalysis?: { predictedScore?: string; drawRisk?: string };
  } | null;
  created_at: string;
}

const BADGE_CFG: Record<string, { color: string; bg: string }> = {
  SHARP: { color: "var(--accent-green)",   bg: "rgba(0,229,160,0.12)"  },
  FAIR:  { color: "#FFC800",               bg: "rgba(255,200,0,0.10)"  },
  SOFT:  { color: "var(--text-secondary)", bg: "rgba(136,136,170,0.08)" },
};

function EdgeBadge({ badge }: { badge: string }) {
  const cfg = BADGE_CFG[badge] ?? BADGE_CFG.SOFT;
  return (
    <span
      className="text-[9px] font-mono px-1.5 py-0.5 rounded-sm"
      style={{ color: cfg.color, backgroundColor: cfg.bg }}
    >
      {badge}
    </span>
  );
}

export async function TodaysPicks() {
  const today = new Date().toISOString().slice(0, 10);

  let rows: ResearchRow[] = [];
  try {
    const cookieStore = await cookies();
    const supabase = createClient(cookieStore);
    const { data } = await supabase
      .from("game_research")
      .select("id, game, kickoff, tournament, team_a, team_b, model_output, created_at")
      .gte("created_at", `${today}T00:00:00`)
      .order("created_at", { ascending: false })
      .limit(4);
    rows = (data as ResearchRow[]) ?? [];
  } catch { /* non-critical */ }

  if (rows.length === 0) {
    return (
      <div className="flex flex-col gap-3">
        <SectionLabel />
        <div className="flex items-center justify-between p-4 border border-border-subtle rounded-sm bg-bg-surface">
          <div className="flex items-center gap-3">
            <Brain size={16} className="text-text-muted" strokeWidth={1.5} />
            <div>
              <p className="text-[12px] text-text-secondary">No analyses yet today</p>
              <p className="text-[10px] text-text-muted mt-0.5">
                Go to <span className="text-text-primary">Predict</span> to run the AI picks engine
              </p>
            </div>
          </div>
          <a
            href="/dashboard/predict"
            className="px-3 py-1.5 text-[11px] font-mono border border-border text-text-secondary hover:border-accent-purple hover:text-accent-purple rounded-sm transition-colors"
          >
            Open Predict →
          </a>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between">
        <SectionLabel />
        <a
          href="/dashboard/predict"
          className="text-[10px] text-text-muted hover:text-text-primary transition-colors font-mono"
        >
          + new analysis
        </a>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
        {rows.map((row) => {
          const picks = row.model_output?.picks ?? [];
          const topPicks = picks
            .filter((p) => p.edge > 0)
            .sort((a, b) => b.edge - a.edge)
            .slice(0, 3);
          const predicted = row.model_output?.gameAnalysis?.predictedScore;

          return (
            <div
              key={row.id}
              className="bg-bg-surface border border-border-subtle rounded-sm p-4 flex flex-col gap-3"
            >
              {/* Game header */}
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-[10px] text-text-muted uppercase tracking-wider font-mono truncate">
                    {row.tournament ?? "FIFA World Cup 2026"}
                  </p>
                  <p className="text-[13px] font-medium text-text-primary mt-0.5 truncate">
                    {row.game}
                  </p>
                  {row.kickoff && (
                    <p className="text-[10px] text-text-muted font-mono mt-0.5">
                      {new Date(row.kickoff).toLocaleString("en-US", {
                        month: "short", day: "numeric",
                        hour: "numeric", minute: "2-digit",
                      })}
                    </p>
                  )}
                </div>
                {predicted && (
                  <div className="text-right shrink-0">
                    <p className="font-mono text-[18px] font-medium text-text-primary">{predicted}</p>
                    <p className="text-[9px] text-text-muted font-mono">predicted</p>
                  </div>
                )}
              </div>

              {/* Picks */}
              {topPicks.length > 0 ? (
                <div className="flex flex-col gap-1.5 border-t border-border-subtle pt-3">
                  {topPicks.map((pick, i) => (
                    <div key={i} className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <TrendingUp size={10} style={{ color: "var(--accent-green)", flexShrink: 0 }} />
                        <span className="text-[11px] text-text-secondary font-mono truncate">
                          {pick.market} — {pick.side}
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <span
                          className="text-[11px] font-mono tabular-nums"
                          style={{ color: "var(--accent-green)" }}
                        >
                          +{(pick.edge * 100).toFixed(1)}%
                        </span>
                        <EdgeBadge badge={pick.edgeBadge} />
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-[11px] text-text-muted border-t border-border-subtle pt-3">
                  No value picks found
                </p>
              )}

              {/* Add all button */}
              {topPicks.length > 0 && (
                <AddAllButton picks={topPicks} />
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

function SectionLabel() {
  return (
    <div className="flex items-center gap-2">
      <Brain size={11} className="text-text-muted" strokeWidth={1.5} />
      <h2 className="text-[10px] text-text-muted uppercase tracking-[0.12em] font-medium">
        Today&apos;s Picks
      </h2>
    </div>
  );
}

// Client wrapper for the add-all button
function AddAllButton({ picks }: { picks: SavedPick[] }) {
  // This is a server component — render as a plain link that opens the predict page
  // The actual add-to-ledger happens via the Predict page QuickAddModal
  return (
    <a
      href={`/dashboard/predict`}
      className="flex items-center justify-center gap-1.5 py-2 text-[11px] font-mono border border-border text-text-muted hover:border-accent-green hover:text-accent-green rounded-sm transition-colors"
      title={`${picks.length} picks — open in Predict to add`}
    >
      <Plus size={10} />
      {picks.length} pick{picks.length !== 1 ? "s" : ""} — view in Predict
    </a>
  );
}
