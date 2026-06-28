"use client";

import { useState, useEffect, useRef } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { cn } from "@/lib/cn";
import { PLNumber } from "./PLNumber";
import { OddsDisplay } from "./OddsDisplay";
import { ConfidenceBadge } from "./ConfidenceBadge";
import { BookBadge } from "./BookBadge";
import { PendingDot } from "./PendingDot";
import { EdgeBadge } from "./EdgeBadge";
import type { Bet } from "@/lib/types";

const resultBorderColor: Record<string, string> = {
  Win:     "var(--win-green)",
  Loss:    "var(--loss-red)",
  Pending: "var(--accent-purple)",
  Push:    "var(--text-muted)",
};

interface BetRowProps {
  bet: Bet;
  delay?: number;
  showEdge?: boolean;
  className?: string;
  onSettle?: (bet: Bet, result: "Win" | "Loss" | "Push") => void;
  highlightResult?: "Win" | "Loss" | "Push" | null;
}

export function BetRow({ bet, delay = 0, showEdge = false, className, onSettle, highlightResult }: BetRowProps) {
  const [expanded, setExpanded] = useState(false);
  const [hovered, setHovered] = useState(false);
  const [flashBg, setFlashBg] = useState("");
  const borderColor = resultBorderColor[bet.result] ?? "var(--text-muted)";
  const isPending = bet.result === "Pending";

  // Refs to avoid stale closure in event listener
  const betRef = useRef(bet);
  betRef.current = bet;
  const onSettleRef = useRef(onSettle);
  onSettleRef.current = onSettle;

  // Row flash animation on settle
  useEffect(() => {
    if (!highlightResult) return;
    const color =
      highlightResult === "Win"
        ? "rgba(0, 229, 160, 0.18)"
        : highlightResult === "Loss"
        ? "rgba(255, 68, 85, 0.18)"
        : "rgba(85, 85, 112, 0.18)";
    setFlashBg(color);
    const t = setTimeout(() => setFlashBg(""), 300);
    return () => clearTimeout(t);
  }, [highlightResult]);

  // Keyboard shortcuts W/L/P when row is hovered
  useEffect(() => {
    if (!hovered || !isPending || !onSettleRef.current) return;
    function handleKey(e: KeyboardEvent) {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.target instanceof HTMLElement && e.target.isContentEditable) return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const k = e.key.toLowerCase();
      if (k === "w") onSettleRef.current?.(betRef.current, "Win");
      else if (k === "l") onSettleRef.current?.(betRef.current, "Loss");
      else if (k === "p") onSettleRef.current?.(betRef.current, "Push");
    }
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [hovered, isPending]);

  const kickoff = bet.kickoff
    ? new Date(bet.kickoff).toLocaleDateString("en-US", { month: "short", day: "numeric" })
    : null;

  return (
    <>
      <motion.tr
        initial={{ opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.18, delay, ease: "easeOut" }}
        onHoverStart={() => setHovered(true)}
        onHoverEnd={() => setHovered(false)}
        className={cn(
          "group border-b border-border-subtle cursor-pointer",
          "transition-colors duration-100",
          "hover:bg-bg-elevated",
          expanded && "bg-bg-elevated",
          className
        )}
        style={{
          borderLeft: `2px solid ${borderColor}`,
          backgroundColor: flashBg || undefined,
          transition: flashBg
            ? "background-color 0.08s ease-in"
            : "background-color 1.2s ease-out",
        }}
        onClick={() => setExpanded((v) => !v)}
      >
        {/* Game */}
        <td className="py-2 pl-3 pr-4 text-sm text-text-primary whitespace-nowrap">
          <div className="flex flex-col">
            <span className="text-[13px]">{bet.game}</span>
            {kickoff && (
              <span className="text-[11px] text-text-muted font-mono">{kickoff}</span>
            )}
          </div>
        </td>

        {/* Market */}
        <td className="py-2 px-3 text-sm text-text-secondary max-w-[160px]">
          <div className="truncate text-[13px]">{bet.market_description}</div>
          {bet.market_type && (
            <span className="text-[11px] text-text-muted">{bet.market_type}</span>
          )}
        </td>

        {/* Side */}
        <td className="py-2 px-3 font-mono text-[13px] text-text-primary whitespace-nowrap">
          {bet.side}
        </td>

        {/* Book */}
        <td className="py-2 px-3">
          {bet.book ? (
            <BookBadge value={bet.book} />
          ) : (
            <span className="text-text-muted text-xs">—</span>
          )}
        </td>

        {/* Odds */}
        <td className="py-2 px-3">
          <OddsDisplay
            american={bet.odds_american ?? bet.odds}
            decimal={bet.odds_decimal}
            impliedProbability={bet.implied_probability}
          />
        </td>

        {/* Edge (optional column) */}
        {showEdge && (
          <td className="py-2 px-3">
            <EdgeBadge edge={bet.edge != null ? bet.edge * 100 : null} />
          </td>
        )}

        {/* Stake */}
        <td className="py-2 px-3 font-mono text-[13px] text-text-secondary tabular-nums whitespace-nowrap">
          ${bet.stake.toFixed(2)}
        </td>

        {/* Result */}
        <td className="py-2 px-3">
          {bet.result === "Pending" ? (
            <div className="flex items-center gap-1.5">
              <PendingDot />
              <span className="text-[11px] font-mono text-text-muted">Pending</span>
              {hovered && onSettle && (
                <div className="flex gap-0.5 ml-0.5">
                  {(["W", "L", "P"] as const).map((k) => {
                    const res = k === "W" ? "Win" : k === "L" ? "Loss" : "Push";
                    return (
                      <button
                        key={k}
                        title={`Quick settle: ${res} (keyboard: ${k})`}
                        onClick={(e) => { e.stopPropagation(); onSettle(bet, res as "Win" | "Loss" | "Push"); }}
                        className="w-5 h-5 text-[9px] font-mono rounded-[3px] bg-bg-base border border-border text-text-muted hover:border-accent-purple hover:text-text-primary transition-colors leading-none"
                      >
                        {k}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          ) : (
            <span
              className="text-[11px] font-mono font-medium"
              style={{ color: borderColor }}
            >
              {bet.result}
            </span>
          )}
        </td>

        {/* P&L */}
        <td className="py-2 pl-3 pr-3 text-right">
          <PLNumber value={bet.net_pl} result={bet.result} />
        </td>
      </motion.tr>

      {/* Expanded detail row */}
      <AnimatePresence>
        {expanded && (
          <tr key={`${bet.id}-detail`}>
            <td colSpan={showEdge ? 9 : 8} className="p-0 border-b border-border-subtle">
              <motion.div
                initial={{ height: 0, opacity: 0 }}
                animate={{ height: "auto", opacity: 1 }}
                exit={{ height: 0, opacity: 0 }}
                transition={{ duration: 0.2, ease: "easeInOut" }}
                className="overflow-hidden"
              >
                <div className="px-4 py-3 bg-bg-elevated grid grid-cols-3 gap-4 text-sm">
                  {/* Confidence + Edge */}
                  <div className="flex flex-col gap-2">
                    {bet.confidence && (
                      <div className="flex items-center gap-2">
                        <span className="text-[10px] text-text-muted w-20 uppercase tracking-wider">Confidence</span>
                        <ConfidenceBadge value={bet.confidence} />
                      </div>
                    )}
                    {bet.edge != null && (
                      <div className="flex items-center gap-2">
                        <span className="text-[10px] text-text-muted w-20 uppercase tracking-wider">Edge</span>
                        <EdgeBadge edge={bet.edge * 100} />
                      </div>
                    )}
                    {bet.model_probability != null && (
                      <div className="flex items-center gap-2">
                        <span className="text-[10px] text-text-muted w-20 uppercase tracking-wider">Model prob</span>
                        <span className="font-mono text-xs text-text-secondary">
                          {(bet.model_probability * 100).toFixed(1)}%
                        </span>
                      </div>
                    )}
                    {bet.source && (
                      <div className="flex items-center gap-2">
                        <span className="text-[10px] text-text-muted w-20 uppercase tracking-wider">Source</span>
                        <span className="font-mono text-xs text-text-secondary">{bet.source}</span>
                      </div>
                    )}
                  </div>

                  {/* Notes */}
                  <div className="flex flex-col gap-1.5">
                    <span className="text-[10px] text-text-muted uppercase tracking-wider">Notes</span>
                    <p className="text-xs text-text-secondary leading-relaxed">
                      {bet.notes ?? <span className="italic text-text-muted">None</span>}
                    </p>
                  </div>

                  {/* Claude Analysis */}
                  <div className="flex flex-col gap-1.5">
                    <span className="text-[10px] text-text-muted uppercase tracking-wider">Analysis</span>
                    {bet.analysis ? (
                      <div className="flex flex-col gap-1">
                        {(() => {
                          const a = bet.analysis as Record<string, unknown>;
                          return (
                            <>
                              {a.one_line_summary != null && (
                                <p className="text-xs text-text-primary">{String(a.one_line_summary)}</p>
                              )}
                              {a.recommended_action != null && (
                                <span className="text-[10px] font-mono text-text-muted uppercase">
                                  Action: {String(a.recommended_action)}
                                </span>
                              )}
                              {a.edge_assessment != null && (
                                <span className="text-[10px] font-mono text-text-muted uppercase">
                                  Edge: {String(a.edge_assessment)}
                                </span>
                              )}
                            </>
                          );
                        })()}
                      </div>
                    ) : (
                      <span className="text-xs text-text-muted italic">None</span>
                    )}
                  </div>
                </div>
              </motion.div>
            </td>
          </tr>
        )}
      </AnimatePresence>
    </>
  );
}
