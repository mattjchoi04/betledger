"use client";

import { PieChart, Pie, Cell, Tooltip, ResponsiveContainer } from "recharts";

interface WinLossDonutProps {
  wins: number;
  losses: number;
  pushes: number;
}

const tooltipStyle = {
  background: "var(--bg-elevated)",
  border: "1px solid var(--border)",
  borderRadius: "4px",
  color: "var(--text-primary)",
  fontFamily: "var(--font-jetbrains-mono), monospace",
  fontSize: "12px",
  padding: "6px 10px",
};

export function WinLossDonut({ wins, losses, pushes }: WinLossDonutProps) {
  const total = wins + losses + pushes;

  if (total === 0) {
    return (
      <div className="flex items-center justify-center h-[140px] border border-border-subtle rounded-sm">
        <p className="text-text-muted text-xs">No settled bets</p>
      </div>
    );
  }

  const data = [
    { name: "Win",  value: wins,   color: "var(--win-green)" },
    { name: "Loss", value: losses, color: "var(--loss-red)" },
    { name: "Push", value: pushes, color: "var(--text-muted)" },
  ].filter((d) => d.value > 0);

  const winRate = total > 0 ? ((wins / total) * 100).toFixed(1) : "0.0";

  return (
    <div className="flex items-center gap-4">
      <div className="h-[120px] w-[120px] shrink-0">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie
              data={data}
              cx="50%"
              cy="50%"
              innerRadius={34}
              outerRadius={52}
              strokeWidth={0}
              dataKey="value"
              startAngle={90}
              endAngle={-270}
            >
              {data.map((entry, i) => (
                <Cell key={i} fill={entry.color} />
              ))}
            </Pie>
            <Tooltip
              contentStyle={tooltipStyle}
              itemStyle={{ color: "var(--text-primary)" }}
            />
          </PieChart>
        </ResponsiveContainer>
      </div>

      {/* Legend + win rate */}
      <div className="flex flex-col gap-2 flex-1">
        <div className="flex flex-col gap-0.5">
          <span className="font-mono text-xl font-medium text-text-primary">{winRate}%</span>
          <span className="text-[10px] text-text-muted uppercase tracking-wider">Win Rate</span>
        </div>
        <div className="flex flex-col gap-1 mt-1">
          {data.map((d) => (
            <div key={d.name} className="flex items-center gap-2">
              <span
                className="inline-block w-2 h-2 rounded-sm shrink-0"
                style={{ background: d.color }}
              />
              <span className="text-xs text-text-secondary">{d.name}</span>
              <span className="font-mono text-xs text-text-muted ml-auto tabular-nums">
                {d.value}
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
