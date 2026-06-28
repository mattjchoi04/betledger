"use client";

import { useState, useMemo } from "react";
import { motion } from "framer-motion";
import { CheckCircle, XCircle, RefreshCw, Clock } from "lucide-react";
import { SettleBetModal } from "@/components/SettleBetModal";
import { toast } from "@/hooks/useToast";
import { cn } from "@/lib/cn";
import type { Bet, BetResult } from "@/lib/types";

export interface BetsClientProps {
  initialBets: Bet[];
}

type ResultFilter = "All" | BetResult;
type CategoryFilter = "ALL" | "ML" | "TOTALS" | "PROPS" | "EXTRAS";

const RESULT_FILTERS: ResultFilter[] = ["All", "Pending", "Win", "Loss", "Push"];
const CATEGORY_FILTERS: { label: string; value: CategoryFilter; markets: string[] }[] = [
  { label: "ALL",    value: "ALL",    markets: [] },
  { label: "ML",     value: "ML",     markets: ["Moneyline", "Spread"] },
  { label: "TOTALS", value: "TOTALS", markets: ["Total Goals"] },
  { label: "PROPS",  value: "PROPS",  markets: ["Player Prop"] },
  { label: "EXTRAS", value: "EXTRAS", markets: ["Corners", "Cards", "HT/FT", "BTTS", "Other"] },
];

const FILTERS = RESULT_FILTERS;

const RESULT_CFG: Record<BetResult, { color: string; bg: string; icon: React.ElementType }> = {
  Win:     { color: "var(--accent-green)",   bg: "rgba(0,229,160,0.10)",   icon: CheckCircle },
  Loss:    { color: "var(--loss-red)",        bg: "rgba(255,68,85,0.10)",   icon: XCircle     },
  Push:    { color: "var(--text-secondary)", bg: "rgba(136,136,170,0.10)", icon: RefreshCw   },
  Pending: { color: "var(--accent-orange)",  bg: "rgba(255,107,53,0.10)",  icon: Clock       },
};

const CONFIDENCE_COLOR: Record<string, string> = {
  "High":         "var(--accent-green)",
  "Medium-High":  "var(--accent-green)",
  "Medium":       "var(--accent-orange)",
  "Low-Medium":   "var(--loss-red)",
  "Low":          "var(--loss-red)",
};

function ResultBadge({ result }: { result: BetResult }) {
  const cfg = RESULT_CFG[result];
  const Icon = cfg.icon;
  return (
    <span
      className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-sm text-[10px] font-mono font-medium whitespace-nowrap"
      style={{ color: cfg.color, backgroundColor: cfg.bg }}
    >
      <Icon size={9} strokeWidth={2.5} />
      {result}
    </span>
  );
}

export function BetsClient({ initialBets }: BetsClientProps) {
  const [bets, setBets] = useState<Bet[]>(initialBets);
  const [filter, setFilter] = useState<ResultFilter>("All");
  const [category, setCategory] = useState<CategoryFilter>("ALL");
  const [settleTarget, setSettleTarget] = useState<{ bet: Bet; result?: "Win" | "Loss" | "Push" } | null>(null);

  const filtered = useMemo(() => {
    let result = filter === "All" ? bets : bets.filter((b) => b.result === filter);
    if (category !== "ALL") {
      const catMarkets = CATEGORY_FILTERS.find((c) => c.value === category)?.markets ?? [];
      result = result.filter((b) => b.market_type && catMarkets.includes(b.market_type));
    }
    return result;
  }, [bets, filter, category]);

  const stats = useMemo(() => {
    const settled = bets.filter((b) => b.result !== "Pending");
    const wins    = settled.filter((b) => b.result === "Win").length;
    const losses  = settled.filter((b) => b.result === "Loss").length;
    const pending = bets.filter((b) => b.result === "Pending").length;
    const totalPL = bets.reduce((s, b) => s + (b.net_pl ?? 0), 0);
    const winRate = settled.length > 0 ? (wins / settled.length) * 100 : 0;

    // Per-category win rates
    const catStats = CATEGORY_FILTERS.filter((c) => c.value !== "ALL").map((c) => {
      const catBets = settled.filter((b) => b.market_type && c.markets.includes(b.market_type));
      const catWins = catBets.filter((b) => b.result === "Win").length;
      return { label: c.label, total: catBets.length, wins: catWins, winRate: catBets.length > 0 ? (catWins / catBets.length) * 100 : null };
    });

    return { total: bets.length, wins, losses, pending, totalPL, winRate, catStats };
  }, [bets]);

  function handleSettled(settledBet: Bet, netPl: number) {
    setBets((prev) => prev.map((b) => (b.id === settledBet.id ? settledBet : b)));
    toast({
      type: "success",
      title: `Settled as ${settledBet.result}`,
      description: `${settledBet.game} · ${netPl >= 0 ? "+" : ""}$${netPl.toFixed(2)}`,
    });
    setSettleTarget(null);
  }

  const statItems = [
    { label: "Total",    value: String(stats.total),                                                  color: "var(--text-primary)"                                              },
    { label: "Win Rate", value: `${stats.winRate.toFixed(1)}%`,                                       color: "var(--accent-green)"                                              },
    { label: "W / L",   value: `${stats.wins} / ${stats.losses}`,                                    color: stats.wins >= stats.losses ? "var(--accent-green)" : "var(--loss-red)" },
    { label: "Pending",  value: String(stats.pending),                                                color: "var(--accent-orange)"                                             },
    { label: "Net P&L",  value: `${stats.totalPL >= 0 ? "+" : ""}$${stats.totalPL.toFixed(2)}`,      color: stats.totalPL >= 0 ? "var(--accent-green)" : "var(--loss-red)"     },
  ];

  return (
    <div className="px-6 py-5 flex flex-col gap-4">
      {/* Header */}
      <div className="flex items-center justify-between">
        <p className="text-[10px] text-text-muted uppercase tracking-[0.18em] font-medium">All Bets</p>
        <span className="font-mono text-[11px] text-text-muted">{bets.length} total</span>
      </div>

      {/* Summary stats */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
        {statItems.map((s) => (
          <div key={s.label} className="flex flex-col gap-0.5 px-3 py-2.5 bg-bg-surface border border-border-subtle rounded-sm">
            <span className="text-[9px] text-text-muted uppercase tracking-wider">{s.label}</span>
            <span className="font-mono text-[14px] tabular-nums" style={{ color: s.color }}>
              {s.value}
            </span>
          </div>
        ))}
      </div>

      {/* Category stats bar */}
      {stats.catStats.some((c) => c.total > 0) && (
        <div className="flex items-center gap-3 flex-wrap">
          {stats.catStats.filter((c) => c.total > 0).map((c) => (
            <button
              key={c.label}
              onClick={() => setCategory(c.label as CategoryFilter)}
              className={cn(
                "flex items-center gap-1.5 px-2.5 py-1.5 rounded-sm border text-[10px] font-mono transition-colors",
                category === c.label
                  ? "bg-bg-surface border-border text-text-primary"
                  : "border-border-subtle text-text-muted hover:text-text-secondary",
              )}
            >
              <span>{c.label}</span>
              {c.winRate !== null && (
                <span style={{
                  color: c.winRate >= 60 ? "var(--accent-green)" : c.winRate >= 50 ? "#FFC800" : "var(--loss-red)",
                }}>
                  {c.wins}W {c.total - c.wins}L ({c.winRate.toFixed(0)}%)
                </span>
              )}
            </button>
          ))}
        </div>
      )}

      {/* Filter tabs — result + category */}
      <div className="flex flex-col gap-2">
        <div className="flex items-center gap-1 bg-bg-elevated border border-border-subtle rounded-sm p-1 w-fit">
          {FILTERS.map((f) => (
            <button
              key={f}
              onClick={() => setFilter(f)}
              className={cn(
                "px-3 py-1 text-[11px] font-mono rounded-sm transition-colors duration-100",
                filter === f
                  ? "bg-bg-surface text-text-primary border border-border-subtle shadow-sm"
                  : "text-text-muted hover:text-text-primary",
              )}
            >
              {f}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-1 bg-bg-elevated border border-border-subtle rounded-sm p-1 w-fit">
          {CATEGORY_FILTERS.map((c) => (
            <button
              key={c.value}
              onClick={() => setCategory(c.value)}
              className={cn(
                "px-3 py-1 text-[11px] font-mono rounded-sm transition-colors duration-100",
                category === c.value
                  ? "bg-bg-surface text-text-primary border border-border-subtle shadow-sm"
                  : "text-text-muted hover:text-text-primary",
              )}
            >
              {c.label}
            </button>
          ))}
        </div>
      </div>

      {/* Table */}
      {filtered.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-16 gap-2 border border-border-subtle rounded-sm bg-bg-surface">
          <p className="text-[13px] text-text-muted">No bets found</p>
          <p className="text-[11px] text-text-muted">
            {filter === "All"
              ? "Add your first bet from the dashboard"
              : `No ${filter.toLowerCase()} bets yet`}
          </p>
        </div>
      ) : (
        <div className="border border-border-subtle rounded-sm overflow-x-auto">
          <table className="w-full min-w-[820px] text-left border-collapse">
            <thead>
              <tr className="border-b border-border bg-bg-elevated">
                {["Game", "Market", "Side", "Book", "Odds", "Confidence", "Unit", "Stake", "Result", "P&L", ""].map((h) => (
                  <th
                    key={h}
                    className="py-2 px-3 text-[10px] text-text-muted uppercase tracking-[0.1em] font-medium whitespace-nowrap first:pl-4"
                  >
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {filtered.map((bet, i) => (
                <motion.tr
                  key={bet.id}
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  transition={{ duration: 0.1, delay: Math.min(i * 0.012, 0.3) }}
                  className="border-b border-border-subtle hover:bg-bg-elevated/60 transition-colors duration-100"
                >
                  {/* Game */}
                  <td className="py-2.5 pl-4 pr-3 max-w-[180px]">
                    <div className="text-[12px] text-text-primary truncate">{bet.game}</div>
                    {bet.kickoff && (
                      <div className="text-[10px] text-text-muted font-mono mt-0.5">
                        {new Date(bet.kickoff).toLocaleDateString("en-US", { month: "short", day: "numeric" })}
                      </div>
                    )}
                  </td>

                  {/* Market */}
                  <td className="py-2.5 px-3 max-w-[150px]">
                    <div className="text-[11px] text-text-secondary truncate">{bet.market_description}</div>
                    {bet.market_type && (
                      <div className="text-[10px] text-text-muted mt-0.5">{bet.market_type}</div>
                    )}
                  </td>

                  {/* Side */}
                  <td className="py-2.5 px-3">
                    <span className="font-mono text-[12px] text-text-primary">{bet.side}</span>
                  </td>

                  {/* Book */}
                  <td className="py-2.5 px-3">
                    <span className="font-mono text-[11px] text-text-secondary">{bet.book ?? "—"}</span>
                  </td>

                  {/* Odds */}
                  <td className="py-2.5 px-3">
                    <span className="font-mono text-[12px] text-text-primary">
                      {bet.odds_american ?? bet.odds}
                    </span>
                  </td>

                  {/* Confidence */}
                  <td className="py-2.5 px-3">
                    {bet.confidence ? (
                      <span
                        className="text-[11px] font-mono"
                        style={{ color: CONFIDENCE_COLOR[bet.confidence] ?? "var(--text-secondary)" }}
                      >
                        {bet.confidence}
                      </span>
                    ) : (
                      <span className="text-text-muted text-[11px]">—</span>
                    )}
                  </td>

                  {/* Unit */}
                  <td className="py-2.5 px-3">
                    <span className="font-mono text-[11px] text-text-secondary">
                      {bet.unit_size.toFixed(2)}u
                    </span>
                  </td>

                  {/* Stake */}
                  <td className="py-2.5 px-3">
                    <span className="font-mono text-[12px] text-text-primary">
                      ${bet.stake.toFixed(2)}
                    </span>
                  </td>

                  {/* Result */}
                  <td className="py-2.5 px-3">
                    <ResultBadge result={bet.result} />
                  </td>

                  {/* P&L */}
                  <td className="py-2.5 px-3">
                    {bet.result === "Pending" ? (
                      <span className="text-[11px] text-text-muted font-mono">—</span>
                    ) : (
                      <span
                        className="font-mono text-[12px] tabular-nums"
                        style={{
                          color:
                            bet.result === "Push"
                              ? "var(--text-secondary)"
                              : (bet.net_pl ?? 0) >= 0
                              ? "var(--accent-green)"
                              : "var(--loss-red)",
                        }}
                      >
                        {bet.result === "Push"
                          ? "±$0.00"
                          : `${(bet.net_pl ?? 0) >= 0 ? "+" : ""}$${Math.abs(bet.net_pl ?? 0).toFixed(2)}`}
                      </span>
                    )}
                  </td>

                  {/* Settle action */}
                  <td className="py-2.5 px-3 text-right">
                    {bet.result === "Pending" && (
                      <button
                        onClick={() => setSettleTarget({ bet })}
                        className="px-2.5 py-1 text-[10px] font-mono border border-border text-text-secondary hover:border-accent-purple hover:text-accent-purple rounded-sm transition-colors whitespace-nowrap"
                      >
                        Settle
                      </button>
                    )}
                  </td>
                </motion.tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <SettleBetModal
        bet={settleTarget?.bet ?? null}
        defaultResult={settleTarget?.result}
        onClose={() => setSettleTarget(null)}
        onSettled={handleSettled}
      />
    </div>
  );
}
