"use client";

import { Link2, AlertTriangle } from "lucide-react";
import type { Parlay } from "@/lib/types/analysis";

interface ParlayCardProps {
  parlay: Parlay;
}

export function ParlayCard({ parlay }: ParlayCardProps) {
  if (!parlay || parlay.legs.length === 0) return null;

  return (
    <div className="flex flex-col gap-3 border border-accent-purple/30 rounded-sm p-4" style={{ backgroundColor: "rgba(138,43,226,0.04)" }}>
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Link2 size={13} style={{ color: "var(--accent-purple)" }} />
          <span className="text-[10px] text-text-muted uppercase tracking-[0.14em]">Parlay</span>
          <span className="text-[9px] font-mono px-1.5 py-0.5 rounded-sm" style={{ color: "var(--accent-purple)", backgroundColor: "rgba(138,43,226,0.12)" }}>
            {parlay.legs.length} legs
          </span>
        </div>
        <div className="flex items-center gap-3">
          <span className="text-[10px] text-text-muted font-mono">{parlay.unitSize}u · ${parlay.stake.toFixed(0)}</span>
          <span className="font-mono text-[12px] font-medium" style={{ color: "var(--accent-green)" }}>
            est. ${parlay.estimatedPayout.toFixed(0)} payout
          </span>
        </div>
      </div>

      {/* Legs */}
      <div className="flex flex-col gap-2">
        {parlay.legs.map((leg, i) => (
          <div key={i} className="flex items-start gap-3 pl-2 border-l-2" style={{ borderColor: "rgba(138,43,226,0.4)" }}>
            <div className="flex-1 min-w-0">
              <span className="text-[12px] text-text-primary font-medium">{leg.market}</span>
              <span className="text-[11px] text-text-secondary font-mono ml-2">— {leg.side}</span>
              {leg.reasoning && (
                <p className="text-[11px] text-text-muted mt-0.5 leading-relaxed">{leg.reasoning}</p>
              )}
            </div>
          </div>
        ))}
      </div>

      {/* Why this parlay */}
      {parlay.whyThisParlay && (
        <p className="text-[11px] text-text-secondary leading-relaxed border-t border-border-subtle pt-2.5">
          {parlay.whyThisParlay}
        </p>
      )}

      {/* Correlation warning */}
      {parlay.correlationWarning && (
        <div className="flex items-start gap-2 p-2.5 rounded-sm border" style={{ borderColor: "rgba(255,200,0,0.3)", backgroundColor: "rgba(255,200,0,0.06)" }}>
          <AlertTriangle size={11} strokeWidth={2} style={{ color: "#FFC800", flexShrink: 0, marginTop: 2 }} />
          <p className="text-[10px] font-mono" style={{ color: "#FFC800" }}>{parlay.correlationWarning}</p>
        </div>
      )}
    </div>
  );
}
