import { cn } from "@/lib/cn";

interface PendingDotProps {
  className?: string;
  size?: number;
}

export function PendingDot({ className, size = 6 }: PendingDotProps) {
  return (
    <span
      className={cn("inline-block rounded-full bg-accent-purple animate-pulse-dot", className)}
      style={{ width: size, height: size }}
    />
  );
}
