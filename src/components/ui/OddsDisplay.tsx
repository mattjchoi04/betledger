import { cn } from "@/lib/cn";

interface OddsDisplayProps {
  american?: string | null;
  decimal?: number | null;
  impliedProbability?: number | null;
  className?: string;
}

export function OddsDisplay({ american, decimal, impliedProbability, className }: OddsDisplayProps) {
  return (
    <div className={cn("flex flex-col gap-0.5", className)}>
      {american && (
        <div className="flex items-baseline gap-1">
          <span className="font-mono text-sm text-text-primary">{american}</span>
          <span className="text-[10px] text-text-muted uppercase tracking-wider">US</span>
        </div>
      )}
      {decimal != null && (
        <div className="flex items-baseline gap-1">
          <span className="font-mono text-xs text-text-secondary">{decimal.toFixed(2)}</span>
          <span className="text-[10px] text-text-muted uppercase tracking-wider">DEC</span>
        </div>
      )}
      {impliedProbability != null && (
        <div className="flex items-baseline gap-1">
          <span className="font-mono text-xs text-text-secondary">
            {(impliedProbability * 100).toFixed(1)}%
          </span>
          <span className="text-[10px] text-text-muted uppercase tracking-wider">IMP</span>
        </div>
      )}
    </div>
  );
}
