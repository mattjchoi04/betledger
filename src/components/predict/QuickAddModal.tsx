"use client";

import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { X, Check, Loader2 } from "lucide-react";
import { cn } from "@/lib/cn";
import type { PickWithPriceState } from "@/lib/types/analysis";
import type { BetInsert, MarketType } from "@/lib/types";
import type { Fixture } from "@/lib/types/football";

// ── Market type mapping ────────────────────────────────────────────────────────

const MARKET_MAP: Record<string, MarketType> = {
  "moneyline":              "Moneyline",
  "match result":           "Moneyline",
  "total goals":            "Total Goals",
  "totals":                 "Total Goals",
  "btts":                   "BTTS",
  "both teams to score":    "BTTS",
  "corners":                "Corners",
  "cards":                  "Cards",
  "ht/ft":                  "HT/FT",
  "half-time/full-time":    "HT/FT",
  "player prop":            "Player Prop",
  "spread":                 "Spread",
  "asian handicap":         "Spread",
};

function inferMarketType(market: string): MarketType {
  const lower = market.toLowerCase();
  for (const [key, val] of Object.entries(MARKET_MAP)) {
    if (lower.includes(key)) return val;
  }
  return "Other";
}

function impliedToAmerican(prob: number): string {
  if (prob <= 0 || prob >= 1) return "—";
  if (prob >= 0.5) return `${Math.round(-100 * prob / (1 - prob))}`;
  return `+${Math.round(100 * (1 - prob) / prob)}`;
}

// ── Component ─────────────────────────────────────────────────────────────────

interface QuickAddModalProps {
  pick: PickWithPriceState | null;
  fixture: Fixture;
  analysisId: string;
  onClose: () => void;
  onSaved?: (pick: PickWithPriceState) => void;
}

export function QuickAddModal({ pick, fixture, analysisId, onClose, onSaved }: QuickAddModalProps) {
  const [stake, setStake] = useState(() => pick ? String(pick.stake.toFixed(0)) : "15");
  const [saving, setSaving] = useState(false);
  const [saved, setSaved]   = useState(false);
  const [err, setErr]       = useState<string | null>(null);

  if (!pick) return null;

  const decimal    = 1 / Math.max(pick.kalshiImpliedProb, 0.001);
  const american   = impliedToAmerican(pick.kalshiImpliedProb);
  const edgePct    = (pick.edge * 100).toFixed(1);

  const handleSave = async () => {
    const stakeNum = parseFloat(stake);
    if (isNaN(stakeNum) || stakeNum <= 0) { setErr("Enter a valid stake."); return; }

    const bet: BetInsert = {
      game:               `${fixture.homeTeam.name} vs ${fixture.awayTeam.name}`,
      kickoff:            fixture.date,
      tournament:         fixture.league.name,
      venue:              fixture.venue.name ?? null,
      team_a:             fixture.homeTeam.name,
      team_b:             fixture.awayTeam.name,
      book:               "Kalshi",
      market_type:        inferMarketType(pick.market),
      market_description: `${pick.market} — ${pick.side}`,
      side:               pick.side,
      odds:               american !== "—" ? american : decimal.toFixed(2),
      odds_american:      american !== "—" ? american : null,
      odds_decimal:       parseFloat(decimal.toFixed(4)),
      implied_probability: pick.kalshiImpliedProb,
      model_probability:   pick.trueProb,
      edge:                pick.edge,
      confidence:          pick.confidence,
      unit_size:           pick.unitSize,
      stake:               stakeNum,
      result:              "Pending",
      payout:              0,
      net_pl:              0,
      source:              "Claude",
      is_parlay:           false,
      parlay_legs:         null,
      motivation_tag:      null,
      notes:               null,
      analysis:            { game_research_id: analysisId },
    };

    setSaving(true); setErr(null);
    try {
      const res = await fetch("/api/bets", {
        method:  "POST",
        headers: { "Content-Type": "application/json" },
        body:    JSON.stringify({ bet }),
      });
      if (!res.ok) {
        const j = await res.json();
        throw new Error(j.error ?? "Save failed");
      }
      setSaved(true);
      if (onSaved) onSaved(pick);
      else setTimeout(onClose, 1200);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Save failed");
    } finally {
      setSaving(false);
    }
  };

  return (
    <AnimatePresence>
      <motion.div
        key="overlay"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        className="fixed inset-0 z-50 flex items-center justify-center p-6"
      >
        <div className="absolute inset-0 bg-black/60" onClick={onClose} />
        <motion.div
          initial={{ scale: 0.96, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          exit={{ scale: 0.96, opacity: 0 }}
          transition={{ duration: 0.15 }}
          className="relative bg-bg-surface border border-border rounded-sm w-full max-w-sm z-10 p-5 flex flex-col gap-4"
        >
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-text-primary">Add to Ledger</span>
            <button onClick={onClose} className="text-text-muted hover:text-text-primary transition-colors duration-100">
              <X size={15} />
            </button>
          </div>

          {/* Pre-filled summary */}
          <div className="bg-bg-elevated border border-border-subtle rounded-sm p-3 flex flex-col gap-1.5">
            <div className="text-xs text-text-primary font-medium">
              {fixture.homeTeam.name} vs {fixture.awayTeam.name}
            </div>
            <div className="text-[11px] text-text-secondary font-mono">
              {pick.market} — {pick.side}
            </div>
            <div className="flex items-center gap-3 text-[10px] font-mono mt-0.5">
              <span className="text-text-muted">Kalshi: <span className="text-text-secondary">{(pick.kalshiImpliedProb * 100).toFixed(0)}%</span></span>
              <span className="text-text-muted">Model: <span style={{ color: "var(--accent-green)" }}>{(pick.trueProb * 100).toFixed(0)}%</span></span>
              <span className="text-text-muted">Edge: <span style={{ color: pick.edge > 0 ? "var(--accent-green)" : "var(--loss-red)" }}>{pick.edge > 0 ? "+" : ""}{edgePct}%</span></span>
            </div>
            <div className="flex items-center gap-2 mt-0.5">
              <span className="text-[10px] font-mono px-1.5 py-0.5 rounded-sm"
                style={{
                  color: pick.edgeBadge === "SHARP" ? "var(--accent-green)" : pick.edgeBadge === "FAIR" ? "#FFC800" : "var(--text-secondary)",
                  backgroundColor: pick.edgeBadge === "SHARP" ? "rgba(0,229,160,0.12)" : pick.edgeBadge === "FAIR" ? "rgba(255,200,0,0.10)" : "rgba(136,136,170,0.08)"
                }}>
                {pick.edgeBadge}
              </span>
              <span className="text-[10px] text-text-muted font-mono">{pick.unitSize}u · ${pick.stake.toFixed(0)} default</span>
            </div>
          </div>

          <div>
            <label className="text-[10px] text-text-muted uppercase tracking-[0.1em] mb-1 block">
              Stake ($) <span className="text-loss-red">*</span>
            </label>
            <input
              value={stake}
              onChange={(e) => setStake(e.target.value)}
              type="number" step="1" min="1"
              className="w-full bg-bg-base border border-border rounded-sm px-2.5 py-1.5 text-sm text-text-primary font-mono focus:outline-none focus:border-accent-purple transition-colors duration-100"
            />
          </div>

          {err && <p className="text-xs text-loss-red font-mono">{err}</p>}

          <button
            onClick={handleSave}
            disabled={saving || saved}
            className={cn(
              "w-full py-2 rounded-sm font-mono text-sm font-medium transition-all duration-100",
              "flex items-center justify-center gap-2",
              saved
                ? "bg-accent-green/20 text-accent-green"
                : "bg-accent-green text-bg-base hover:brightness-110",
              (saving || saved) && "cursor-not-allowed opacity-70",
            )}
          >
            {saved ? (
              <><Check size={14} /> Saved to Ledger</>
            ) : saving ? (
              <><Loader2 size={14} className="animate-spin" /> Saving…</>
            ) : (
              <>Save Bet</>
            )}
          </button>
        </motion.div>
      </motion.div>
    </AnimatePresence>
  );
}
