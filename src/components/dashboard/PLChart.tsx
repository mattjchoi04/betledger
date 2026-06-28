"use client";

import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  ReferenceLine,
} from "recharts";

export interface PLDataPoint {
  date: string;
  value: number;
}

interface PLChartProps {
  data: PLDataPoint[];
}

function buildGradient(data: PLDataPoint[]) {
  if (data.length === 0) return { color: "var(--accent-green)", zeroOffset: null };

  const max = Math.max(...data.map((d) => d.value));
  const min = Math.min(...data.map((d) => d.value));

  if (min >= 0) return { color: "var(--accent-green)", zeroOffset: null };
  if (max <= 0) return { color: "var(--loss-red)", zeroOffset: null };

  // Zero crossing offset from top of chart (0 = top, 1 = bottom)
  const zeroOffset = max / (max - min);
  return { color: null, zeroOffset };
}

const tooltipStyle = {
  background: "var(--bg-elevated)",
  border: "1px solid var(--border)",
  borderRadius: "4px",
  color: "var(--text-primary)",
  fontFamily: "var(--font-jetbrains-mono), monospace",
  fontSize: "12px",
  padding: "8px 12px",
};

export function PLChart({ data }: PLChartProps) {
  const { color, zeroOffset } = buildGradient(data);
  const lastValue = data.at(-1)?.value ?? 0;

  if (data.length === 0) {
    return (
      <div className="flex items-center justify-center h-[160px] border border-border-subtle rounded-sm">
        <p className="text-text-muted text-xs">No settled bets yet</p>
      </div>
    );
  }

  return (
    <div className="h-[160px]">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 4, right: 4, left: -24, bottom: 0 }}>
          <defs>
            {color ? (
              <linearGradient id="plFill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor={color} stopOpacity={0.25} />
                <stop offset="95%" stopColor={color} stopOpacity={0.02} />
              </linearGradient>
            ) : (
              <linearGradient id="plFill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="var(--accent-green)" stopOpacity={0.25} />
                <stop
                  offset={`${(zeroOffset! * 100).toFixed(1)}%`}
                  stopColor="var(--accent-green)"
                  stopOpacity={0.05}
                />
                <stop
                  offset={`${(zeroOffset! * 100).toFixed(1)}%`}
                  stopColor="var(--loss-red)"
                  stopOpacity={0.05}
                />
                <stop offset="100%" stopColor="var(--loss-red)" stopOpacity={0.2} />
              </linearGradient>
            )}
          </defs>

          <CartesianGrid
            strokeDasharray="3 3"
            stroke="var(--border-subtle)"
            vertical={false}
          />
          <XAxis
            dataKey="date"
            tick={{ fill: "var(--text-muted)", fontSize: 10, fontFamily: "monospace" }}
            axisLine={false}
            tickLine={false}
            interval="preserveStartEnd"
          />
          <YAxis
            tick={{ fill: "var(--text-muted)", fontSize: 10, fontFamily: "monospace" }}
            axisLine={false}
            tickLine={false}
            tickFormatter={(v) => `$${v}`}
          />
          <Tooltip
            contentStyle={tooltipStyle}
            itemStyle={{ color: "var(--text-primary)" }}
            labelStyle={{ color: "var(--text-muted)", marginBottom: 4 }}
            formatter={(v) => [`$${Number(v ?? 0).toFixed(2)}`, "P&L"]}
          />
          <ReferenceLine y={0} stroke="var(--border)" strokeDasharray="4 4" />
          <Area
            type="monotone"
            dataKey="value"
            stroke={color ?? (lastValue >= 0 ? "var(--accent-green)" : "var(--loss-red)")}
            strokeWidth={1.5}
            fill="url(#plFill)"
            dot={false}
            activeDot={{ r: 3, strokeWidth: 0 }}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}
