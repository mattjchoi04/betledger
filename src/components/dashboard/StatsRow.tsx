"use client";

import { StatCard } from "@/components/ui/StatCard";
import { PendingDot } from "@/components/ui/PendingDot";

interface StatsRowProps {
  totalPL: number;
  plTrend: "up" | "down" | null;
  winRate: number;
  winRateSparkline: number[];
  activeBets: number;
  edgeRate: number;
}

export function StatsRow({
  totalPL,
  plTrend,
  winRate,
  winRateSparkline,
  activeBets,
  edgeRate,
}: StatsRowProps) {
  return (
    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
      <StatCard
        label="Total P&L"
        value={totalPL}
        prefix="$"
        decimals={2}
        accent={totalPL >= 0 ? "green" : "red"}
        trend={plTrend}
      />
      <StatCard
        label="Win Rate"
        value={winRate}
        suffix="%"
        decimals={1}
        accent="purple"
        sparkline={winRateSparkline}
      />
      <StatCard
        label="Active Bets"
        value={activeBets}
        decimals={0}
        accent="orange"
        badge={activeBets > 0 ? <PendingDot size={7} className="mb-0.5" /> : undefined}
      />
      <StatCard
        label="Edge Rate"
        value={edgeRate}
        suffix="%"
        decimals={1}
        accent={edgeRate >= 50 ? "green" : edgeRate >= 30 ? "orange" : "red"}
      />
    </div>
  );
}
