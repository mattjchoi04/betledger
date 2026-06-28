"use client";

import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Cell,
  Tooltip,
  ResponsiveContainer,
} from "recharts";

export interface EdgeBin {
  label: string;
  count: number;
  color: string;
}

interface EdgeDistChartProps {
  bins: EdgeBin[];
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

export function EdgeDistChart({ bins }: EdgeDistChartProps) {
  const total = bins.reduce((s, b) => s + b.count, 0);

  if (total === 0) {
    return (
      <div className="flex items-center justify-center h-[100px] border border-border-subtle rounded-sm">
        <p className="text-text-muted text-xs">No edge data yet</p>
      </div>
    );
  }

  return (
    <div className="h-[100px]">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={bins} margin={{ top: 4, right: 4, left: -30, bottom: 0 }} barSize={20}>
          <XAxis
            dataKey="label"
            tick={{ fill: "var(--text-muted)", fontSize: 10, fontFamily: "monospace" }}
            axisLine={false}
            tickLine={false}
          />
          <YAxis
            tick={{ fill: "var(--text-muted)", fontSize: 10, fontFamily: "monospace" }}
            axisLine={false}
            tickLine={false}
            allowDecimals={false}
          />
          <Tooltip
            contentStyle={tooltipStyle}
            itemStyle={{ color: "var(--text-primary)" }}
            cursor={{ fill: "var(--bg-elevated)" }}
            formatter={(v) => [Number(v ?? 0), "Bets"]}
          />
          <Bar dataKey="count" radius={[2, 2, 0, 0]}>
            {bins.map((b, i) => (
              <Cell key={i} fill={b.color} fillOpacity={0.85} />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
