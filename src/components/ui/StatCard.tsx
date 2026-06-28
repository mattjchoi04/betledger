"use client";

import { cn } from "@/lib/cn";
import { useCountUp } from "@/hooks/useCountUp";
import { ResponsiveContainer, LineChart, Line } from "recharts";

type AccentColor = "green" | "purple" | "orange" | "red";

const accentMap: Record<AccentColor, string> = {
  green:  "var(--accent-green)",
  purple: "var(--accent-purple)",
  orange: "var(--accent-orange)",
  red:    "var(--loss-red)",
};

interface StatCardProps {
  label: string;
  value: number;
  prefix?: string;
  suffix?: string;
  decimals?: number;
  accent?: AccentColor;
  trend?: "up" | "down" | null;
  sparkline?: number[];
  badge?: React.ReactNode;
  className?: string;
}

export function StatCard({
  label,
  value,
  prefix = "",
  suffix = "",
  decimals = 2,
  accent = "green",
  trend,
  sparkline,
  badge,
  className,
}: StatCardProps) {
  const animated = useCountUp(value, { decimals });
  const accentColor = accentMap[accent];
  const sparkData = sparkline?.map((v, i) => ({ i, v }));

  return (
    <div
      className={cn(
        "relative bg-bg-surface border border-border-subtle rounded-sm p-3 flex flex-col gap-1",
        className
      )}
      style={{ borderLeft: `2px solid ${accentColor}` }}
    >
      {sparkData && sparkData.length > 0 && (
        <div className="absolute right-3 top-3 w-16 h-8 opacity-40 pointer-events-none">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={sparkData}>
              <Line
                type="monotone"
                dataKey="v"
                stroke={accentColor}
                strokeWidth={1.5}
                dot={false}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
      )}

      <div className="flex items-baseline gap-1.5">
        <span className="font-mono text-2xl font-medium text-text-primary tabular-nums">
          {prefix}{animated.toFixed(decimals)}{suffix}
        </span>
        {badge}
        {trend && (
          <span
            className="text-sm font-mono"
            style={{ color: trend === "up" ? "var(--accent-green)" : "var(--loss-red)" }}
          >
            {trend === "up" ? "↑" : "↓"}
          </span>
        )}
      </div>

      <span className="text-[10px] text-text-secondary uppercase tracking-[0.1em]">{label}</span>
    </div>
  );
}
