"use client";

export interface MarketStat {
  market: string;
  total: number;
  winRate: number;
  avgEdge: number | null;
  roi: number;
}

interface TopMarketsTableProps {
  markets: MarketStat[];
}

export function TopMarketsTable({ markets }: TopMarketsTableProps) {
  if (markets.length === 0) {
    return (
      <div className="flex items-center justify-center py-6 border border-border-subtle rounded-sm">
        <p className="text-text-muted text-xs">No market data yet</p>
      </div>
    );
  }

  return (
    <table className="w-full text-left border-collapse">
      <thead>
        <tr className="border-b border-border">
          {["Market", "Bets", "Win Rate", "Avg Edge", "ROI"].map((h) => (
            <th
              key={h}
              className="pb-2 px-1 text-[10px] text-text-muted uppercase tracking-[0.1em] font-medium first:pl-0"
            >
              {h}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {markets.map((m) => (
          <tr
            key={m.market}
            className="border-b border-border-subtle hover:bg-bg-elevated transition-colors duration-100"
          >
            <td className="py-1.5 px-1 pl-0 text-[12px] text-text-primary">{m.market}</td>
            <td className="py-1.5 px-1 font-mono text-[12px] text-text-secondary tabular-nums">
              {m.total}
            </td>
            <td className="py-1.5 px-1">
              <span
                className="font-mono text-[12px] tabular-nums"
                style={{
                  color:
                    m.winRate >= 55
                      ? "var(--accent-green)"
                      : m.winRate >= 45
                      ? "var(--text-secondary)"
                      : "var(--loss-red)",
                }}
              >
                {m.winRate.toFixed(1)}%
              </span>
            </td>
            <td className="py-1.5 px-1">
              {m.avgEdge != null ? (
                <span
                  className="font-mono text-[12px] tabular-nums"
                  style={{
                    color: m.avgEdge > 0 ? "var(--accent-green)" : "var(--loss-red)",
                  }}
                >
                  {m.avgEdge > 0 ? "+" : ""}
                  {(m.avgEdge * 100).toFixed(1)}%
                </span>
              ) : (
                <span className="text-text-muted text-[12px]">—</span>
              )}
            </td>
            <td className="py-1.5 px-1">
              <span
                className="font-mono text-[12px] tabular-nums"
                style={{
                  color: m.roi > 0 ? "var(--accent-green)" : m.roi < 0 ? "var(--loss-red)" : "var(--text-muted)",
                }}
              >
                {m.roi > 0 ? "+" : ""}
                {m.roi.toFixed(1)}%
              </span>
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
