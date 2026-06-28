import { cn } from "@/lib/cn";
import type { Confidence } from "@/lib/types";

const styles: Record<Confidence, { bg: string; color: string }> = {
  High:           { bg: "rgba(0,229,160,0.15)",  color: "#00E5A0" },
  "Medium-High":  { bg: "rgba(0,200,150,0.15)",  color: "#00C896" },
  Medium:         { bg: "rgba(255,200,0,0.15)",   color: "#FFC800" },
  "Low-Medium":   { bg: "rgba(255,107,53,0.15)",  color: "#FF6B35" },
  Low:            { bg: "rgba(255,68,85,0.15)",   color: "#FF4455" },
};

interface ConfidenceBadgeProps {
  value: Confidence;
  className?: string;
}

export function ConfidenceBadge({ value, className }: ConfidenceBadgeProps) {
  const { bg, color } = styles[value];
  return (
    <span
      className={cn("inline-flex items-center px-2 py-0.5 rounded-sm text-xs font-medium font-mono", className)}
      style={{ backgroundColor: bg, color }}
    >
      {value}
    </span>
  );
}
