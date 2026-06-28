import { cookies } from "next/headers";
import { createClient } from "@/utils/supabase/server";
import { RecentBets } from "@/components/dashboard/RecentBets";
import { PLChart } from "@/components/dashboard/PLChart";
import { WinLossDonut } from "@/components/dashboard/WinLossDonut";
import { TopMarketsTable } from "@/components/dashboard/TopMarketsTable";
import { AddBetDrawer } from "@/components/dashboard/AddBetDrawer";
import { TodaysPicks } from "@/components/dashboard/TodaysPicks";
import type { Bet } from "@/lib/types";
import type { PLDataPoint } from "@/components/dashboard/PLChart";
import type { MarketStat } from "@/components/dashboard/TopMarketsTable";

function Panel({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <div className={`bg-bg-surface border border-border-subtle rounded-sm p-4 ${className ?? ""}`}>
      {children}
    </div>
  );
}

function SectionLabel({ children }: { children: React.ReactNode }) {
  return (
    <h2 className="text-[10px] text-text-muted uppercase tracking-[0.12em] font-medium mb-3">
      {children}
    </h2>
  );
}

export default async function DashboardPage() {
  const cookieStore = await cookies();
  const supabase = createClient(cookieStore);

  let bets: Bet[] = [];
  try {
    const { data } = await supabase
      .from("bets")
      .select("*")
      .order("created_at", { ascending: false });
    bets = data ?? [];
  } catch {}

  // ── Derived stats ─────────────────────────────────────────────────────────────

  const settledBets = bets.filter((b) => b.result !== "Pending");
  const wins        = settledBets.filter((b) => b.result === "Win").length;
  const losses      = settledBets.filter((b) => b.result === "Loss").length;
  const pushes      = settledBets.filter((b) => b.result === "Push").length;
  const totalPL     = bets.reduce((sum, b) => sum + (b.net_pl ?? 0), 0);
  const activeBets  = bets.filter((b) => b.result === "Pending").length;

  // ── Edge capture rate ─────────────────────────────────────────────────────────
  const posEdgeBets     = settledBets.filter((b) => (b.edge ?? 0) > 0);
  const edgeCaptureWins = posEdgeBets.filter((b) => b.result === "Win").length;
  const edgeCaptureRate = posEdgeBets.length >= 1
    ? (edgeCaptureWins / posEdgeBets.length) * 100
    : null;

  // ── AI vs self win rates ──────────────────────────────────────────────────────
  const aiBets   = settledBets.filter((b) => b.source === "Claude" || b.source === "Claude Modified");
  const selfBets = settledBets.filter((b) => b.source === "Self");
  const aiWinRate   = aiBets.length   >= 3 ? (aiBets.filter((b)   => b.result === "Win").length / aiBets.length)   * 100 : null;
  const selfWinRate = selfBets.length >= 3 ? (selfBets.filter((b) => b.result === "Win").length / selfBets.length) * 100 : null;

  // ── Avg edge on wins vs losses ────────────────────────────────────────────────
  const winEdges  = settledBets.filter((b) => b.result === "Win"  && b.edge != null).map((b) => b.edge!);
  const lossEdges = settledBets.filter((b) => b.result === "Loss" && b.edge != null).map((b) => b.edge!);
  const avgEdgeWin  = winEdges.length  > 0 ? (winEdges.reduce((s, e)  => s + e, 0) / winEdges.length)  * 100 : null;
  const avgEdgeLoss = lossEdges.length > 0 ? (lossEdges.reduce((s, e) => s + e, 0) / lossEdges.length) * 100 : null;

  // ── Per-market stats ──────────────────────────────────────────────────────────
  const marketMap = new Map<string, { wins: number; total: number; totalEdge: number; edgeCount: number; totalStake: number; totalPL: number }>();

  bets.forEach((b) => {
    if (!b.market_type) return;
    const curr = marketMap.get(b.market_type) ?? { wins: 0, total: 0, totalEdge: 0, edgeCount: 0, totalStake: 0, totalPL: 0 };
    curr.total++;
    if (b.result === "Win") curr.wins++;
    if (b.edge != null) { curr.totalEdge += b.edge; curr.edgeCount++; }
    curr.totalStake += b.stake;
    curr.totalPL    += b.net_pl ?? 0;
    marketMap.set(b.market_type, curr);
  });

  const settledMarkets = Array.from(marketMap.entries())
    .map(([market]) => {
      const mSettled = settledBets.filter((b) => b.market_type === market);
      const mWins    = mSettled.filter((b) => b.result === "Win").length;
      return { market, settled: mSettled.length, wins: mWins, winRate: mSettled.length > 0 ? (mWins / mSettled.length) * 100 : 0 };
    })
    .filter((m) => m.settled >= 2)
    .sort((a, b) => b.winRate - a.winRate);

  const bestMarket  = settledMarkets[0] ?? null;
  const worstMarket = settledMarkets.length > 1 ? settledMarkets[settledMarkets.length - 1] : null;

  const topMarkets: MarketStat[] = Array.from(marketMap.entries())
    .map(([market, s]) => ({
      market,
      total:   s.total,
      winRate: s.total > 0 ? (s.wins / s.total) * 100 : 0,
      avgEdge: s.edgeCount > 0 ? s.totalEdge / s.edgeCount : null,
      roi:     s.totalStake > 0 ? (s.totalPL / s.totalStake) * 100 : 0,
    }))
    .sort((a, b) => b.total - a.total)
    .slice(0, 6);

  // ── P&L chart ─────────────────────────────────────────────────────────────────
  const sortedSettled = [...settledBets].sort(
    (a, b) => new Date(a.kickoff ?? a.created_at).getTime() - new Date(b.kickoff ?? b.created_at).getTime()
  );
  let cumulative = 0;
  const plChartData: PLDataPoint[] = sortedSettled.map((b) => {
    cumulative += b.net_pl ?? 0;
    return {
      date: new Date(b.kickoff ?? b.created_at).toLocaleDateString("en-US", { month: "short", day: "numeric" }),
      value: parseFloat(cumulative.toFixed(2)),
    };
  });

  const recentBets = bets.slice(0, 20);

  // ── Render ────────────────────────────────────────────────────────────────────

  return (
    <div className="px-6 py-5 flex flex-col gap-5 min-h-screen">

      {/* Edge Capture Rate — hero */}
      <div className="bg-bg-surface border border-border-subtle rounded-sm p-5">
        <div className="flex items-start justify-between gap-4 flex-wrap">
          <div>
            <p className="text-[10px] text-text-muted uppercase tracking-[0.16em] font-medium">
              Edge Capture Rate
            </p>
            <p className="text-[10px] text-text-muted mt-0.5 mb-3">
              Of bets where model showed positive edge — what % actually won?
            </p>
            <div className="flex items-baseline gap-3">
              <span
                className="font-mono text-[52px] font-bold leading-none tabular-nums"
                style={{
                  color: edgeCaptureRate === null ? "var(--text-muted)"
                    : edgeCaptureRate >= 55 ? "var(--accent-green)"
                    : edgeCaptureRate >= 45 ? "#FFC800"
                    : "var(--loss-red)",
                }}
              >
                {edgeCaptureRate === null ? "—" : `${edgeCaptureRate.toFixed(1)}%`}
              </span>
              <span className="text-[12px] text-text-muted font-mono leading-tight">
                {posEdgeBets.length === 0
                  ? "no positive-edge\nbets settled yet"
                  : `${edgeCaptureWins}W of\n${posEdgeBets.length} bets`}
              </span>
            </div>
          </div>

          {/* Secondary metrics */}
          <div className="flex flex-col gap-2.5 text-right">
            {bestMarket && (
              <div>
                <p className="text-[9px] text-text-muted uppercase tracking-wider mb-0.5">Best type</p>
                <p className="font-mono text-[12px]" style={{ color: "var(--accent-green)" }}>
                  {bestMarket.market}: {bestMarket.wins}W {bestMarket.settled - bestMarket.wins}L ({bestMarket.winRate.toFixed(0)}%)
                </p>
              </div>
            )}
            {worstMarket && worstMarket.market !== bestMarket?.market && (
              <div>
                <p className="text-[9px] text-text-muted uppercase tracking-wider mb-0.5">Worst type</p>
                <p className="font-mono text-[12px]" style={{ color: "var(--loss-red)" }}>
                  {worstMarket.market}: {worstMarket.wins}W {worstMarket.settled - worstMarket.wins}L ({worstMarket.winRate.toFixed(0)}%)
                </p>
              </div>
            )}
            {aiWinRate !== null && (
              <div>
                <p className="text-[9px] text-text-muted uppercase tracking-wider mb-0.5">AI vs Self</p>
                <p className="font-mono text-[12px] text-text-secondary">
                  AI {aiWinRate.toFixed(0)}%
                  {selfWinRate !== null ? ` · Self ${selfWinRate.toFixed(0)}%` : ""}
                </p>
              </div>
            )}
            {avgEdgeWin !== null && (
              <div>
                <p className="text-[9px] text-text-muted uppercase tracking-wider mb-0.5">Avg edge</p>
                <p className="font-mono text-[12px] text-text-secondary">
                  W: +{avgEdgeWin.toFixed(1)}%{avgEdgeLoss !== null ? ` · L: +${avgEdgeLoss.toFixed(1)}%` : ""}
                </p>
              </div>
            )}
          </div>
        </div>

        {/* Quick stats strip */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-5 pt-4 border-t border-border-subtle">
          {[
            { label: "Net P&L",    value: `${totalPL >= 0 ? "+" : ""}$${totalPL.toFixed(2)}`,  color: totalPL >= 0 ? "var(--accent-green)" : "var(--loss-red)" },
            { label: "Win Rate",   value: settledBets.length > 0 ? `${((wins / settledBets.length) * 100).toFixed(1)}%` : "—", color: "var(--accent-purple)" },
            { label: "W / L / P", value: `${wins} / ${losses} / ${pushes}`, color: "var(--text-secondary)" },
            { label: "Active",     value: String(activeBets), color: activeBets > 0 ? "var(--accent-orange)" : "var(--text-muted)" },
          ].map((s) => (
            <div key={s.label} className="flex flex-col gap-0.5">
              <span className="text-[9px] text-text-muted uppercase tracking-wider">{s.label}</span>
              <span className="font-mono text-[16px] tabular-nums font-medium" style={{ color: s.color }}>{s.value}</span>
            </div>
          ))}
        </div>
      </div>

      {/* Today's AI Picks */}
      <TodaysPicks />

      {/* Recent bets + charts */}
      <div className="flex flex-col lg:flex-row gap-4 flex-1">
        <div className="flex-[65] min-w-0">
          <RecentBets bets={recentBets} />
        </div>

        <div className="flex-[35] flex flex-col gap-4">
          <Panel>
            <SectionLabel>Cumulative P&L</SectionLabel>
            <PLChart data={plChartData} />
          </Panel>

          <Panel>
            <SectionLabel>Results</SectionLabel>
            <WinLossDonut wins={wins} losses={losses} pushes={pushes} />
          </Panel>

          <Panel>
            <SectionLabel>Top Markets</SectionLabel>
            <TopMarketsTable markets={topMarkets} />
          </Panel>
        </div>
      </div>

      <AddBetDrawer />
    </div>
  );
}
