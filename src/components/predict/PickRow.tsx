"use client";

import { useState } from "react";
import { ChevronDown, ChevronUp, Plus, Check, AlertTriangle } from "lucide-react";
import { cn } from "@/lib/cn";
import type { PickWithPriceState } from "@/lib/types/analysis";
import type { Confidence } from "@/lib/types";

// ── Badges ────────────────────────────────────────────────────────────────────

const EDGE_CFG = {
  SHARP: { color: "var(--accent-green)",  bg: "rgba(0,229,160,0.12)"  },
  FAIR:  { color: "#FFC800",              bg: "rgba(255,200,0,0.12)"  },
  SOFT:  { color: "var(--text-secondary)", bg: "rgba(136,136,170,0.10)" },
};

const CONF_CFG: Record<Confidence, { color: string; bg: string }> = {
  "High":        { color: "var(--accent-green)",  bg: "rgba(0,229,160,0.12)"  },
  "Medium-High": { color: "var(--accent-green)",  bg: "rgba(0,229,160,0.08)"  },
  "Medium":      { color: "#FFC800",              bg: "rgba(255,200,0,0.10)"  },
  "Low-Medium":  { color: "var(--accent-orange)", bg: "rgba(255,107,53,0.10)" },
  "Low":         { color: "var(--loss-red)",      bg: "rgba(255,68,85,0.10)"  },
};

function EdgeBadge({ badge }: { badge: "SHARP" | "FAIR" | "SOFT" }) {
  const cfg = EDGE_CFG[badge];
  return (
    <span className="font-mono text-[9px] font-medium px-2 py-0.5 rounded-sm uppercase tracking-[0.08em]" style={{ color: cfg.color, backgroundColor: cfg.bg }}>
      {badge}
    </span>
  );
}

function ConfBadge({ conf }: { conf: Confidence }) {
  const cfg = CONF_CFG[conf] ?? CONF_CFG["Medium"];
  return (
    <span className="font-mono text-[9px] font-medium px-2 py-0.5 rounded-sm" style={{ color: cfg.color, backgroundColor: cfg.bg }}>
      {conf}
    </span>
  );
}

// ── Main component ────────────────────────────────────────────────────────────

interface PickRowProps {
  pick: PickWithPriceState;
  rank: number;
  added?: boolean;
  onAddToLedger: (pick: PickWithPriceState) => void;
}

export function PickRow({ pick, rank, added = false, onAddToLedger }: PickRowProps) {
  const [expanded, setExpanded] = useState(false);
  const edgePct = (pick.edge * 100).toFixed(1);
  const truePct = (pick.trueProb * 100).toFixed(0);
  const impliedPct = (pick.kalshiImpliedProb * 100).toFixed(0);

  return (
    <div className={cn(
      "border-b border-border-subtle last:border-0",
      pick.priceMoved && "bg-accent-orange/5",
    )}>
      {/* Main row */}
      <div className="flex items-center gap-2 px-4 py-3">
        {/* Rank */}
        <span className="text-[10px] text-text-muted font-mono w-5 shrink-0">{rank}</span>

        {/* Market + side */}
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-1.5 flex-wrap">
            <span className="text-[12px] text-text-primary font-medium">{pick.market}</span>
            <span className="text-[11px] text-text-secondary font-mono">— {pick.side}</span>
            {pick.priceMoved && (
              <span
                className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-sm text-[8px] font-mono uppercase font-medium"
                style={{ color: "var(--accent-orange)", backgroundColor: "rgba(255,107,53,0.15)" }}
              >
                <AlertTriangle size={7} strokeWidth={2.5} />
                ODDS MOVED +{(pick.priceMovedBy * 100).toFixed(1)}%
              </span>
            )}
          </div>
        </div>

        {/* Edge */}
        <div className="shrink-0 flex flex-col items-end gap-0.5">
          <span
            className="font-mono text-[13px] font-medium tabular-nums"
            style={{ color: pick.edge > 0 ? "var(--accent-green)" : "var(--loss-red)" }}
          >
            {pick.edge > 0 ? "+" : ""}{edgePct}%
          </span>
          <span className="text-[9px] text-text-muted font-mono">{truePct}% vs {impliedPct}%</span>
        </div>

        {/* Badges */}
        <div className="hidden sm:flex items-center gap-1.5 shrink-0">
          <EdgeBadge badge={pick.edgeBadge} />
          <ConfBadge conf={pick.confidence} />
        </div>

        {/* Unit/Stake */}
        <div className="hidden md:flex flex-col items-end shrink-0 min-w-[70px]">
          <span className="font-mono text-[11px] text-text-primary">${pick.stake.toFixed(0)}</span>
          <span className="text-[9px] text-text-muted font-mono">{pick.unitSize}u</span>
        </div>

        {/* Actions */}
        <div className="flex items-center gap-1 shrink-0">
          <button
            onClick={() => !added && onAddToLedger(pick)}
            className={cn(
              "flex items-center gap-1 px-2.5 py-1.5 rounded-sm text-[10px] font-mono border transition-colors duration-100 whitespace-nowrap",
              added
                ? "border-accent-green/30 text-accent-green bg-accent-green/10 cursor-default"
                : "border-accent-green/40 text-accent-green hover:bg-accent-green/10",
            )}
          >
            {added ? <Check size={9} strokeWidth={2.5} /> : <Plus size={9} strokeWidth={2.5} />}
            {added ? "Added" : "Add"}
          </button>
          <button
            onClick={() => setExpanded((p) => !p)}
            className="p-1.5 rounded-sm text-text-muted hover:text-text-primary transition-colors duration-100"
          >
            {expanded ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
          </button>
        </div>
      </div>

      {/* Expansion panel */}
      {expanded && (
        <div className="px-4 pb-4 border-t border-border-subtle bg-bg-elevated/50">
          <div className="flex gap-4 pt-3 flex-wrap">
            {/* Reasoning */}
            <div className="flex-1 min-w-[200px]">
              <p className="text-[9px] text-text-muted uppercase tracking-[0.1em] mb-1.5">Claude Reasoning</p>
              <p className="text-[12px] text-text-secondary leading-relaxed">{pick.reasoning}</p>
            </div>

            {/* Data support */}
            {pick.dataSupport.length > 0 && (
              <div className="flex-1 min-w-[200px]">
                <p className="text-[9px] text-text-muted uppercase tracking-[0.1em] mb-1.5">Data Supporting This Pick</p>
                <ul className="flex flex-col gap-1">
                  {pick.dataSupport.map((s, i) => (
                    <li key={i} className="flex items-start gap-1.5 text-[11px] text-text-secondary">
                      <span style={{ color: "var(--accent-green)" }} className="mt-0.5 shrink-0">✓</span>
                      {s}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>

          {/* Price movement detail */}
          {pick.priceMoved && (
            <div className="mt-3 p-2.5 rounded-sm border" style={{ borderColor: "rgba(255,107,53,0.3)", backgroundColor: "rgba(255,107,53,0.06)" }}>
              <p className="text-[10px] font-mono" style={{ color: "var(--accent-orange)" }}>
                ⚠ Kalshi price moved +{(pick.priceMovedBy * 100).toFixed(1)}% since this analysis ran — edge may be reduced. Re-analyze recommended.
              </p>
            </div>
          )}

          {/* Kalshi ticker */}
          {pick.kalshiTicker && (
            <p className="mt-2.5 text-[9px] text-text-muted font-mono">Kalshi: {pick.kalshiTicker}</p>
          )}
        </div>
      )}
    </div>
  );
}
