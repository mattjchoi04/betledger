import { cn } from "@/lib/cn";
import type { Book } from "@/lib/types";

const styles: Record<Book, { bg: string; color: string }> = {
  Kalshi:  { bg: "rgba(0,229,160,0.15)",  color: "#00E5A0" },
  Fliff:   { bg: "rgba(255,107,53,0.15)", color: "#FF6B35" },
  FanDuel: { bg: "rgba(20,147,255,0.15)", color: "#1493FF" },
  Other:   { bg: "rgba(85,85,112,0.2)",   color: "#8888AA" },
};

interface BookBadgeProps {
  value: Book;
  className?: string;
}

export function BookBadge({ value, className }: BookBadgeProps) {
  const { bg, color } = styles[value];
  return (
    <span
      className={cn(
        "inline-flex items-center px-2 py-0.5 rounded-sm text-xs font-mono tracking-wide",
        className
      )}
      style={{ backgroundColor: bg, color }}
    >
      {value}
    </span>
  );
}
