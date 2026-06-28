"use client";

import { useMemo, useState, useCallback } from "react";
import { ArrowLeft, ChevronDown, ChevronUp, Layers, Loader2, RotateCcw, AlertTriangle } from "lucide-react";
import { PickRow } from "@/components/predict/PickRow";
import { ParlayCard } from "@/components/predict/ParlayCard";
import { AccuracyTracker } from "@/components/predict/AccuracyTracker";
import { QuickAddModal } from "@/components/predict/QuickAddModal";
import type { AnalysisResult, PickWithPriceState } from "@/lib/types/analysis";

const DRAW_RISK_CFG = {
  "Very Low": { color: "var(--accent-green)",  label: "Very Low Draw Risk"  },
  "Low":      { color: "var(--accent-green)",  label: "Low Draw Risk"       },
  "Medium":   { color: "#FFC800",              label: "Medium Draw Risk"    },
  "High":     { color: "var(--accent-orange)", label: "High Draw Risk"      },
  "Very High":{ color: "var(--loss-red)",      label: "Very High Draw Risk" },
};

interface AnalysisViewProps {
  result: AnalysisResult;
  onBack: () => void;
  onReanalyze?: () => void;
}

function isKnockout(round: string | null | undefined): boolean {
  if (!round) return false;
  const r = round.toLowerCase();
  return (
    r.includes("round of") || r.includes("quarter") ||
    r.includes("semi") || r.includes("final") ||
    r.includes("knockout") || r.includes("elimination")
  );
}

export function AnalysisView({ result, onBack, onReanalyze }: AnalysisViewProps) {
  const { analysis, fixture, analysisId, analyzedAt } = result;
  const knockout = isKnockout(fixture.league.round);
  const { picks, parlay, skipPicks, gameAnalysis } = analysis;

  // Initialise picks with no price movement
  const [picksState, setPicksState] = useState<PickWithPriceState[]>(() =>
    picks.map((p) => ({ ...p, priceMoved: false, priceMovedBy: 0 }))
  );
  const [quickAddTarget, setQuickAddTarget] = useState<PickWithPriceState | null>(null);
  const [showSkip, setShowSkip]             = useState(false);
  const [addedKeys, setAddedKeys]           = useState<Set<string>>(new Set());
  const [addingAll, setAddingAll]           = useState(false);

  const pickKey = useCallback((p: { market: string; side: string }) => `${p.market}__${p.side}`, []);

  const sortedPicks = useMemo(
    () => [...picksState].sort((a, b) => b.edge - a.edge),
    [picksState]
  );

  // Add all positive-edge picks directly without opening a modal per pick
  const handleAddAll = useCallback(async () => {
    const toAdd = sortedPicks.filter((p) => p.edge > 0 && !addedKeys.has(pickKey(p)));
    if (toAdd.length === 0) return;
    setAddingAll(true);
    const newKeys = new Set(addedKeys);

    for (const pick of toAdd) {
      try {
        const decimal = 1 / Math.max(pick.kalshiImpliedProb, 0.001);
        const am = decimal >= 2 ? `+${Math.round((decimal - 1) * 100)}` : `${Math.round(-100 / (decimal - 1))}`;
        const res = await fetch("/api/bets", {
          method:  "POST",
          headers: { "Content-Type": "application/json" },
          body:    JSON.stringify({
            bet: {
              game:                `${fixture.homeTeam.name} vs ${fixture.awayTeam.name}`,
              kickoff:             fixture.date,
              tournament:          fixture.league.name,
              venue:               fixture.venue.name ?? null,
              team_a:              fixture.homeTeam.name,
              team_b:              fixture.awayTeam.name,
              book:                "Kalshi",
              market_type:         pick.market,
              market_description:  `${pick.market} — ${pick.side}`,
              side:                pick.side,
              odds:                am,
              odds_american:       am,
              odds_decimal:        decimal,
              implied_probability: pick.kalshiImpliedProb,
              model_probability:   pick.trueProb,
              edge:                pick.edge,
              confidence:          pick.confidence,
              unit_size:           pick.unitSize,
              stake:               pick.stake,
              result:              "Pending",
              payout:              0,
              net_pl:              0,
              source:              "Claude",
              is_parlay:           false,
              parlay_legs:         null,
              motivation_tag:      null,
              notes:               null,
              analysis:            { game_research_id: analysisId },
            },
          }),
        });
        if (res.ok) newKeys.add(pickKey(pick));
      } catch { /* non-fatal per pick */ }
    }

    setAddedKeys(newKeys);
    setAddingAll(false);
  }, [sortedPicks, addedKeys, fixture, analysisId, pickKey]);

  const drawRiskCfg = DRAW_RISK_CFG[gameAnalysis.drawRisk] ?? DRAW_RISK_CFG["Medium"];

  return (
    <div className="flex flex-col gap-5">
      {/* ── Back + meta ────────────────────────────────────────────────────── */}
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <button
          onClick={onBack}
          className="flex items-center gap-1.5 text-[11px] text-text-muted hover:text-text-primary transition-colors duration-100 font-mono"
        >
          <ArrowLeft size={12} />
          Back to games
        </button>
        <div className="flex items-center gap-3">
          <div className="text-[9px] text-text-muted font-mono">
            analyzed {(() => {
              const diff = Date.now() - new Date(analyzedAt).getTime();
              const min  = Math.floor(diff / 60000);
              if (min < 1)   return "just now";
              if (min < 60)  return `${min}m ago`;
              return `${Math.floor(min / 60)}h ago`;
            })()}
          </div>
          {onReanalyze && (
            <button
              onClick={onReanalyze}
              className="flex items-center gap-1 text-[9px] font-mono text-text-muted hover:text-accent-purple transition-colors duration-100 border border-border-subtle hover:border-accent-purple/40 px-2 py-0.5 rounded-sm"
            >
              <RotateCcw size={9} />
              Re-analyze
            </button>
          )}
        </div>
      </div>

      {/* ── Knockout round warning ──────────────────────────────────────────── */}
      {knockout && (
        <div
          className="flex items-start gap-3 p-3 rounded-sm border text-[11px] leading-relaxed"
          style={{ borderColor: "rgba(255,200,0,0.4)", backgroundColor: "rgba(255,200,0,0.08)", color: "#FFC800" }}
        >
          <AlertTriangle size={14} className="shrink-0 mt-0.5" />
          <div>
            <span className="font-mono font-medium uppercase tracking-wide">Knockout Round</span>
            {" — "}
            All markets settle on <strong>regulation time only (90 min)</strong>. A draw sends the match to extra time. Bet <em>To Advance</em> for full tournament advancement.
          </div>
        </div>
      )}

      {/* ── Banner ──────────────────────────────────────────────────────────── */}
      <div className="bg-bg-surface border border-border-subtle rounded-sm p-4 flex flex-col gap-3">
        <div className="flex items-start justify-between gap-4 flex-wrap">
          <div>
            <p className="text-[10px] text-text-muted uppercase tracking-[0.14em] mb-1">{fixture.league.name}</p>
            <h2 className="font-mono text-xl font-medium text-text-primary">
              {fixture.homeTeam.name} vs {fixture.awayTeam.name}
            </h2>
          </div>
          <div className="flex flex-col items-end gap-1 shrink-0">
            <span className="font-mono text-2xl font-medium text-text-primary">{gameAnalysis.predictedScore}</span>
            <span className="text-[9px] text-text-muted font-mono uppercase tracking-wider">predicted score</span>
          </div>
        </div>

        {/* Draw risk + confidence */}
        <div className="flex items-center gap-3 flex-wrap">
          <span
            className="text-[10px] font-mono font-medium px-2.5 py-1 rounded-sm"
            style={{ color: drawRiskCfg.color, backgroundColor: `${drawRiskCfg.color}18` }}
          >
            {drawRiskCfg.label}
          </span>
          <span className="text-[10px] text-text-muted font-mono">
            Analysis confidence: {gameAnalysis.confidence}
          </span>
        </div>

        {/* Draw risk reasoning */}
        {gameAnalysis.drawRiskReasoning && (
          <p className="text-[11px] text-text-secondary leading-relaxed">{gameAnalysis.drawRiskReasoning}</p>
        )}

        {/* Key edge factors */}
        {gameAnalysis.keyEdgeFactors.length > 0 && (
          <div className="flex flex-col gap-1 pt-1 border-t border-border-subtle">
            <p className="text-[9px] text-text-muted uppercase tracking-[0.1em]">Key edge factors</p>
            <ul className="flex flex-col gap-0.5">
              {gameAnalysis.keyEdgeFactors.map((f, i) => (
                <li key={i} className="flex items-start gap-2 text-[11px] text-text-secondary">
                  <span className="shrink-0 mt-0.5" style={{ color: "var(--accent-purple)" }}>▸</span>
                  {f}
                </li>
              ))}
            </ul>
          </div>
        )}

        {/* Motivations */}
        <div className="flex gap-4 flex-wrap text-[11px] text-text-secondary pt-1 border-t border-border-subtle">
          <div>
            <span className="text-[9px] text-text-muted font-mono uppercase tracking-wider">{fixture.homeTeam.name}: </span>
            {gameAnalysis.motivationA}
          </div>
          <div>
            <span className="text-[9px] text-text-muted font-mono uppercase tracking-wider">{fixture.awayTeam.name}: </span>
            {gameAnalysis.motivationB}
          </div>
        </div>
      </div>

      {/* ── Picks table ─────────────────────────────────────────────────────── */}
      {sortedPicks.length > 0 && (
        <div className="border border-border-subtle rounded-sm overflow-hidden">
          <div className="flex items-center justify-between px-4 py-2.5 border-b border-border-subtle bg-bg-elevated">
            <span className="text-[10px] text-text-muted uppercase tracking-[0.14em]">
              Recommended Picks ({sortedPicks.length})
            </span>
            <div className="flex items-center gap-3">
              <span className="text-[9px] text-text-muted font-mono">sorted by edge</span>
              {sortedPicks.some((p) => p.edge > 0 && !addedKeys.has(pickKey(p))) && (
                <button
                  onClick={handleAddAll}
                  disabled={addingAll}
                  className="flex items-center gap-1.5 px-3 py-1 rounded-sm text-[10px] font-mono border border-accent-green/40 text-accent-green hover:bg-accent-green/10 transition-colors disabled:opacity-60"
                >
                  {addingAll
                    ? <><Loader2 size={9} className="animate-spin" /> Adding…</>
                    : <><Layers size={9} /> ADD ALL PICKS</>}
                </button>
              )}
              {sortedPicks.every((p) => addedKeys.has(pickKey(p))) && addedKeys.size > 0 && (
                <span className="text-[10px] font-mono text-accent-green">All added ✓</span>
              )}
            </div>
          </div>
          <div className="bg-bg-surface">
            {sortedPicks.map((pick, i) => (
              <PickRow
                key={`${pick.market}-${pick.side}`}
                pick={pick}
                rank={i + 1}
                added={addedKeys.has(pickKey(pick))}
                onAddToLedger={setQuickAddTarget}
              />
            ))}
          </div>
        </div>
      )}

      {sortedPicks.length === 0 && (
        <div className="text-center py-8 border border-border-subtle rounded-sm text-text-muted text-sm">
          No value picks found for this game.
        </div>
      )}

      {/* ── Parlay ──────────────────────────────────────────────────────────── */}
      {parlay && <ParlayCard parlay={parlay} />}

      {/* ── Skip picks ──────────────────────────────────────────────────────── */}
      {skipPicks.length > 0 && (
        <div className="border border-border-subtle rounded-sm overflow-hidden">
          <button
            onClick={() => setShowSkip((p) => !p)}
            className="w-full flex items-center justify-between px-4 py-2.5 bg-bg-elevated hover:bg-bg-surface transition-colors duration-100"
          >
            <span className="text-[10px] text-text-muted uppercase tracking-[0.14em]">
              Markets Skipped ({skipPicks.length})
            </span>
            {showSkip ? <ChevronUp size={13} className="text-text-muted" /> : <ChevronDown size={13} className="text-text-muted" />}
          </button>
          {showSkip && (
            <div className="divide-y divide-border-subtle">
              {skipPicks.map((sp, i) => (
                <div key={i} className="flex items-start gap-3 px-4 py-3">
                  <span className="text-[11px] text-text-secondary font-medium w-36 shrink-0">{sp.market}</span>
                  <span className="text-[11px] text-text-muted">{sp.reason}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ── Accuracy tracker ────────────────────────────────────────────────── */}
      <div className="border border-border-subtle rounded-sm p-4">
        <AccuracyTracker />
      </div>

      {/* ── Quick-add modal ──────────────────────────────────────────────────── */}
      <QuickAddModal
        pick={quickAddTarget}
        fixture={fixture}
        analysisId={analysisId}
        onClose={() => setQuickAddTarget(null)}
        onSaved={(pick) => {
          setAddedKeys((prev) => { const n = new Set(prev); n.add(pickKey(pick)); return n; });
          setQuickAddTarget(null);
        }}
      />
    </div>
  );
}
