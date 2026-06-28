import { cn } from "@/lib/cn";

interface EdgeBadgeProps {
  edge: number | null;
  className?: string;
}

export function EdgeBadge({ edge, className }: EdgeBadgeProps) {
  if (edge === null) return null;

  const isPositive = edge > 0;
  const isNeutral = edge === 0;

  const style = isNeutral
    ? { bg: "rgba(85,85,112,0.2)", color: "#8888AA" }
    : isPositive
    ? { bg: "rgba(0,229,160,0.15)", color: "#00E5A0" }
    : { bg: "rgba(255,68,85,0.15)", color: "#FF4455" };

  const label = isNeutral
    ? "0.0% edge"
    : isPositive
    ? `+${edge.toFixed(1)}% edge`
    : `−${Math.abs(edge).toFixed(1)}% edge`;

  return (
    <span
      className={cn("inline-flex items-center px-2 py-0.5 rounded-sm text-xs font-mono", className)}
      style={{ backgroundColor: style.bg, color: style.color }}
    >
      {label}
    </span>
  );
}
