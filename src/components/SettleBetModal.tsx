"use client";

import { useState, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { X, Check, XCircle, RefreshCw } from "lucide-react";
import { cn } from "@/lib/cn";
import { settleBet } from "@/lib/api";
import type { Bet } from "@/lib/types";

export interface SettleBetModalProps {
  bet: Bet | null;
  onClose: () => void;
  onSettled: (bet: Bet, netPl: number, newBankroll: number) => void;
  defaultResult?: "Win" | "Loss" | "Push";
}

type SettleResult = "Win" | "Loss" | "Push";

function fmtAmerican(raw: string | null | undefined): string {
  if (!raw) return "";
  const n = parseInt(raw, 10);
  if (isNaN(n)) return raw;
  return n > 0 ? `+${n}` : String(n);
}

export function SettleBetModal({ bet, onClose, onSettled, defaultResult }: SettleBetModalProps) {
  const [result, setResult] = useState<SettleResult | null>(defaultResult ?? null);
  const [payoutInput, setPayoutInput] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [flashColor, setFlashColor] = useState<string>("");

  // Reset on open / bet change
  useEffect(() => {
    setResult(defaultResult ?? null);
    setPayoutInput("");
    setError(null);
    setSubmitting(false);
    setFlashColor("");
  }, [bet, defaultResult]);

  // Auto-fill payout for Loss / Push
  useEffect(() => {
    if (!bet) return;
    if (result === "Loss") setPayoutInput("0");
    else if (result === "Push") setPayoutInput(bet.stake.toFixed(2));
    else if (result === "Win") setPayoutInput("");
  }, [result, bet]);

  const activeBet = bet;
  if (!activeBet) return null;

  const payout = parseFloat(payoutInput) || 0;
  const netPL = result === "Push" ? 0 : payout - activeBet.stake;

  // Estimated payout from decimal odds
  const estimatedPayout =
    activeBet.odds_decimal != null
      ? parseFloat((activeBet.stake * activeBet.odds_decimal).toFixed(2))
      : null;

  async function handleSettle() {
    const b = activeBet;
    if (!b || !result || submitting) return;
    if (result === "Win" && (!payoutInput || payout <= 0)) {
      setError("Enter the payout you received");
      return;
    }

    setSubmitting(true);
    setError(null);

    try {
      const data = await settleBet({ id: b.id, result, payout });

      // Flash animation before close
      const color =
        result === "Win"
          ? "rgba(0, 229, 160, 0.18)"
          : result === "Loss"
          ? "rgba(255, 68, 85, 0.18)"
          : "rgba(85, 85, 112, 0.18)";
      setFlashColor(color);

      setTimeout(() => {
        onSettled(data.bet, data.netPl, data.newBankroll);
        onClose();
      }, 450);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Settlement failed");
      setSubmitting(false);
    }
  }

  const RESULT_CONFIG: Record<SettleResult, { label: string; icon: React.ReactNode; activeColor: string; activeBg: string }> = {
    Win: {
      label: "Win",
      icon: <Check size={16} strokeWidth={2.5} />,
      activeColor: "var(--accent-green)",
      activeBg: "rgba(0, 229, 160, 0.12)",
    },
    Loss: {
      label: "Loss",
      icon: <XCircle size={16} strokeWidth={2.5} />,
      activeColor: "var(--loss-red)",
      activeBg: "rgba(255, 68, 85, 0.12)",
    },
    Push: {
      label: "Push",
      icon: <RefreshCw size={14} strokeWidth={2.5} />,
      activeColor: "var(--text-secondary)",
      activeBg: "rgba(136, 136, 170, 0.12)",
    },
  };

  return (
    <AnimatePresence>
      {bet && (
        <>
          {/* Backdrop */}
          <motion.div
            key="settle-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.15 }}
            className="fixed inset-0 z-50 bg-black/70"
            onClick={onClose}
          />

          {/* Modal */}
          <motion.div
            key="settle-modal"
            initial={{ opacity: 0, scale: 0.96, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 12 }}
            transition={{ type: "spring", damping: 26, stiffness: 360 }}
            className="fixed inset-0 z-50 flex items-center justify-center p-4 pointer-events-none"
          >
            <motion.div
              animate={{ backgroundColor: flashColor || "transparent" }}
              transition={{ duration: flashColor ? 0.1 : 0.6 }}
              className="w-full max-w-[400px] bg-bg-surface border border-border rounded-sm shadow-2xl pointer-events-auto overflow-hidden"
            >
              {/* Header */}
              <div className="flex items-center justify-between px-5 py-4 border-b border-border">
                <div>
                  <h2 className="text-sm font-medium text-text-primary">Settle Bet</h2>
                  <p className="text-[11px] text-text-muted mt-0.5 font-mono truncate max-w-[260px]">
                    {bet.game} · {bet.side}
                  </p>
                </div>
                <button
                  onClick={onClose}
                  className="p-1.5 text-text-muted hover:text-text-primary rounded-sm hover:bg-bg-elevated transition-colors"
                >
                  <X size={14} />
                </button>
              </div>

              <div className="px-5 py-4 flex flex-col gap-4">
                {/* Bet summary */}
                <div className="flex items-center justify-between px-3 py-2.5 rounded-sm bg-bg-base border border-border-subtle">
                  <div className="flex flex-col gap-0.5">
                    <span className="text-[10px] text-text-muted uppercase tracking-wider">Market</span>
                    <span className="text-[12px] text-text-secondary">{bet.market_description}</span>
                  </div>
                  <div className="flex flex-col gap-0.5 items-end">
                    <span className="text-[10px] text-text-muted uppercase tracking-wider">Stake</span>
                    <span className="font-mono text-[13px] text-text-primary">${bet.stake.toFixed(2)}</span>
                  </div>
                  {bet.odds_american && (
                    <div className="flex flex-col gap-0.5 items-end">
                      <span className="text-[10px] text-text-muted uppercase tracking-wider">Odds</span>
                      <span className="font-mono text-[13px] text-text-primary">{fmtAmerican(bet.odds_american)}</span>
                    </div>
                  )}
                </div>

                {/* Result selection */}
                <div className="grid grid-cols-3 gap-2">
                  {(Object.keys(RESULT_CONFIG) as SettleResult[]).map((r) => {
                    const cfg = RESULT_CONFIG[r];
                    const active = result === r;
                    return (
                      <button
                        key={r}
                        type="button"
                        onClick={() => setResult(r)}
                        className={cn(
                          "flex flex-col items-center gap-2 py-4 rounded-sm border transition-all duration-150",
                          active
                            ? "border-current"
                            : "border-border bg-bg-elevated text-text-muted hover:border-text-secondary hover:text-text-secondary"
                        )}
                        style={
                          active
                            ? { color: cfg.activeColor, backgroundColor: cfg.activeBg, borderColor: cfg.activeColor }
                            : {}
                        }
                      >
                        {cfg.icon}
                        <span className="text-[11px] font-medium">{cfg.label}</span>
                      </button>
                    );
                  })}
                </div>

                {/* Payout input (Win only) */}
                <AnimatePresence>
                  {result === "Win" && (
                    <motion.div
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: "auto", opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                      transition={{ duration: 0.16 }}
                      className="overflow-hidden"
                    >
                      <div className="flex flex-col gap-1.5">
                        <label className="text-[10px] text-text-muted uppercase tracking-[0.12em]">
                          Payout Received ($)
                        </label>
                        <input
                          type="number"
                          step="0.01"
                          min={0}
                          value={payoutInput}
                          onChange={(e) => setPayoutInput(e.target.value)}
                          placeholder={
                            estimatedPayout != null
                              ? `Est. $${estimatedPayout.toFixed(2)}`
                              : "0.00"
                          }
                          autoFocus
                          className="w-full bg-bg-elevated border border-border rounded-sm px-3 py-2 font-mono text-[13px] text-text-primary focus:outline-none focus:border-accent-green transition-colors placeholder:text-text-muted"
                        />
                        {estimatedPayout != null && (
                          <button
                            type="button"
                            onClick={() => setPayoutInput(estimatedPayout.toFixed(2))}
                            className="text-[10px] text-accent-purple hover:text-accent-purple/80 text-left transition-colors"
                          >
                            Use estimated: ${estimatedPayout.toFixed(2)}
                          </button>
                        )}
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>

                {/* Net P&L preview */}
                <AnimatePresence>
                  {result && (result !== "Win" || payoutInput) && (
                    <motion.div
                      initial={{ opacity: 0, y: 4 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0 }}
                      transition={{ duration: 0.14 }}
                      className="flex items-center justify-between px-4 py-3 rounded-sm bg-bg-base border border-border-subtle"
                    >
                      <div className="flex flex-col gap-0.5">
                        <span className="text-[9px] text-text-muted uppercase tracking-wider">Stake</span>
                        <span className="font-mono text-[12px] text-text-secondary">${bet.stake.toFixed(2)}</span>
                      </div>
                      <span className="text-text-muted text-sm">→</span>
                      <div className="flex flex-col gap-0.5">
                        <span className="text-[9px] text-text-muted uppercase tracking-wider">Payout</span>
                        <span className="font-mono text-[12px] text-text-secondary">${payout.toFixed(2)}</span>
                      </div>
                      <span className="text-text-muted text-sm">=</span>
                      <div className="flex flex-col gap-0.5 items-end">
                        <span className="text-[9px] text-text-muted uppercase tracking-wider">Net P&L</span>
                        <span
                          className="font-mono text-[14px] font-medium"
                          style={{
                            color:
                              result === "Push"
                                ? "var(--text-secondary)"
                                : netPL >= 0
                                ? "var(--accent-green)"
                                : "var(--loss-red)",
                          }}
                        >
                          {result === "Push" ? "±$0.00" : `${netPL >= 0 ? "+" : ""}$${netPL.toFixed(2)}`}
                        </span>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>

                {/* Error */}
                {error && (
                  <div className="px-3 py-2 rounded-sm bg-loss-red/10 border border-loss-red/30">
                    <span className="text-[11px] text-loss-red font-mono">{error}</span>
                  </div>
                )}
              </div>

              {/* Footer */}
              <div className="px-5 pb-5 flex gap-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="flex-1 py-2.5 text-[12px] text-text-muted border border-border rounded-sm hover:border-text-muted hover:text-text-secondary transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleSettle}
                  disabled={!result || submitting}
                  className={cn(
                    "flex-[2] py-2.5 text-[12px] font-medium rounded-sm transition-all duration-150",
                    !result
                      ? "bg-bg-elevated text-text-muted border border-border cursor-not-allowed"
                      : submitting
                      ? "opacity-60 cursor-not-allowed"
                      : result === "Win"
                      ? "bg-accent-green text-bg-base hover:bg-accent-green/90"
                      : result === "Loss"
                      ? "bg-loss-red text-white hover:bg-loss-red/90"
                      : "bg-bg-elevated text-text-secondary border border-border hover:border-text-secondary"
                  )}
                >
                  {submitting ? "Settling..." : result ? `Settle as ${result}` : "Select result"}
                </button>
              </div>
            </motion.div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}
