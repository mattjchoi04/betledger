"use client";

import { useEffect, useRef } from "react";
import { motion, useMotionValue, useTransform, animate } from "framer-motion";
import { cn } from "@/lib/cn";
import type { BetResult } from "@/lib/types";

interface PLNumberProps {
  value: number | null;
  result?: BetResult;
  className?: string;
  showSign?: boolean;
}

export function PLNumber({ value, result, className, showSign = true }: PLNumberProps) {
  const isPending = result === "Pending" || value === null;
  const isPush = result === "Push";

  const motionValue = useMotionValue(0);
  const prevValueRef = useRef(0);

  useEffect(() => {
    if (value === null) return;
    const controls = animate(motionValue, value, {
      duration: 0.6,
      ease: "easeOut",
    });
    prevValueRef.current = value;
    return controls.stop;
  }, [value, motionValue]);

  const displayed = useTransform(motionValue, (v) => {
    if (isPending) return "—";
    if (isPush) return "$0.00";
    const sign = showSign && v > 0 ? "+" : "";
    return `${sign}$${Math.abs(v).toFixed(2)}`;
  });

  const colorClass = isPending || isPush
    ? "text-text-muted"
    : (value ?? 0) >= 0
    ? "text-accent-green"
    : "text-loss-red";

  return (
    <motion.span
      className={cn("font-mono tabular-nums text-sm", colorClass, className)}
    >
      {displayed}
    </motion.span>
  );
}
