"use client";

import { useState, useEffect, useMemo } from "react";
import { Plus } from "lucide-react";
import { createClient } from "@/utils/supabase/client";
import { BetRow } from "@/components/ui/BetRow";
import { SettleBetModal } from "@/components/SettleBetModal";
import { toast } from "@/hooks/useToast";
import type { Bet } from "@/lib/types";

interface RecentBetsProps {
  bets: Bet[];
}

const COL_HEADERS = ["Game", "Market", "Side", "Book", "Odds", "Edge", "Stake", "Result", "P&L"];

function EmptyState() {
  return (
    <div className="flex flex-col items-center justify-center py-14 gap-5 px-6">
      <svg width="72" height="60" viewBox="0 0 72 60" fill="none" aria-hidden="true">
        {/* Bar chart illustration */}
        <rect x="4"  y="36" width="14" height="20" rx="2" fill="var(--accent-purple)" opacity="0.35" />
        <rect x="22" y="24" width="14" height="32" rx="2" fill="var(--accent-green)"  opacity="0.35" />
        <rect x="40" y="12" width="14" height="44" rx="2" fill="var(--accent-orange)" opacity="0.35" />
        <rect x="58" y="28" width="14" height="28" rx="2" fill="var(--accent-purple)" opacity="0.25" />
        {/* Baseline */}
        <line x1="0" y1="57" x2="72" y2="57" stroke="var(--border)" strokeWidth="1.5" strokeLinecap="round" />
        {/* Trend line */}
        <polyline
          points="11,42 29,30 47,18 65,34"
          fill="none"
          stroke="var(--accent-green)"
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          opacity="0.7"
        />
        {/* Dots */}
        {[[11,42],[29,30],[47,18],[65,34]].map(([x,y],i) => (
          <circle key={i} cx={x} cy={y} r="2.5" fill="var(--accent-green)" opacity="0.8" />
        ))}
      </svg>

      <div className="flex flex-col items-center gap-1.5 text-center">
        <p className="text-[14px] font-medium" style={{ color: "var(--text-secondary)" }}>
          Start tracking your edge
        </p>
        <p className="text-[12px] leading-relaxed max-w-[260px]" style={{ color: "var(--text-muted)" }}>
          Add your first bet to begin building your ledger. Edge data, win rates, and P&L will appear here automatically.
        </p>
      </div>

      <button
        onClick={() => window.dispatchEvent(new CustomEvent("open-add-bet"))}
        className="flex items-center gap-2 px-4 py-2.5 rounded-sm text-[12px] font-medium transition-all hover:brightness-110"
        style={{ backgroundColor: "var(--accent-green)", color: "var(--bg-base)" }}
      >
        <Plus size={13} strokeWidth={2.5} />
        Add First Bet
      </button>
    </div>
  );
}

export function RecentBets({ bets: initialBets }: RecentBetsProps) {
  const [bets, setBets] = useState<Bet[]>(initialBets);
  const [settleTarget, setSettleTarget] = useState<{ bet: Bet; result?: "Win" | "Loss" | "Push" } | null>(null);
  const [highlightMap, setHighlightMap] = useState<Record<string, "Win" | "Loss" | "Push">>({});

  // Sync when server re-renders (e.g. after router.refresh())
  useEffect(() => {
    setBets(initialBets);
  }, [initialBets]);

  // Supabase realtime subscription
  useEffect(() => {
    const supabase = createClient();
    const channel = supabase
      .channel("bets-realtime")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "bets" },
        (payload) => {
          if (payload.eventType === "INSERT") {
            const newBet = payload.new as Bet;
            setBets((prev) => {
              if (prev.some((b) => b.id === newBet.id)) return prev;
              return [newBet, ...prev];
            });
          } else if (payload.eventType === "UPDATE") {
            const updated = payload.new as Bet;
            setBets((prev) => prev.map((b) => (b.id === updated.id ? updated : b)));
          } else if (payload.eventType === "DELETE") {
            const deleted = payload.old as Partial<Bet>;
            setBets((prev) => prev.filter((b) => b.id !== deleted.id));
          }
        }
      )
      .subscribe();

    return () => { supabase.removeChannel(channel); };
  }, []);

  function handleQuickSettle(bet: Bet, result: "Win" | "Loss" | "Push") {
    setSettleTarget({ bet, result });
  }

  function handleSettled(settledBet: Bet, netPl: number) {
    setBets((prev) => prev.map((b) => (b.id === settledBet.id ? settledBet : b)));
    setHighlightMap((prev) => ({ ...prev, [settledBet.id]: settledBet.result as "Win" | "Loss" | "Push" }));
    setTimeout(() => {
      setHighlightMap((prev) => {
        const next = { ...prev };
        delete next[settledBet.id];
        return next;
      });
    }, 1200);
    toast({
      type: "success",
      title: `Bet settled as ${settledBet.result}`,
      description: `${settledBet.game} · ${netPl >= 0 ? "+" : ""}$${netPl.toFixed(2)}`,
    });
    setSettleTarget(null);
  }

  const displayBets = useMemo(() => bets.slice(0, 20), [bets]);

  return (
    <>
      <div className="flex flex-col gap-0">
        <div className="flex items-center gap-3 mb-3">
          <h2 className="text-[11px] text-text-muted uppercase tracking-[0.12em] font-medium">
            Recent Bets
          </h2>
          <span className="font-mono text-[11px] text-text-muted bg-bg-elevated px-1.5 py-0.5 rounded-sm border border-border-subtle">
            {bets.length}
          </span>
        </div>

        {displayBets.length === 0 ? (
          <div className="border border-border-subtle rounded-sm">
            <EmptyState />
          </div>
        ) : (
          <div className="border border-border-subtle rounded-sm overflow-x-auto">
            <table className="w-full min-w-[640px] text-left border-collapse">
              <thead>
                <tr className="border-b border-border bg-bg-elevated">
                  {COL_HEADERS.map((h) => (
                    <th
                      key={h}
                      className="py-2 px-3 text-[10px] text-text-muted uppercase tracking-[0.1em] font-medium whitespace-nowrap first:pl-3"
                    >
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {displayBets.map((bet, i) => (
                  <BetRow
                    key={bet.id}
                    bet={bet}
                    delay={i * 0.025}
                    showEdge
                    onSettle={handleQuickSettle}
                    highlightResult={highlightMap[bet.id] ?? null}
                  />
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <SettleBetModal
        bet={settleTarget?.bet ?? null}
        defaultResult={settleTarget?.result}
        onClose={() => setSettleTarget(null)}
        onSettled={handleSettled}
      />
    </>
  );
}
