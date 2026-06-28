"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  LayoutDashboard,
  ListOrdered,
  Brain,
  BarChart2,
  BookOpen,
  Settings2,
} from "lucide-react";
import { cn } from "@/lib/cn";
import { useCountUp } from "@/hooks/useCountUp";
import { DataFreshnessBar } from "@/components/dashboard/DataFreshnessBar";

const NAV_ITEMS = [
  { label: "Dashboard", href: "/dashboard", icon: LayoutDashboard, exact: true },
  { label: "Bets", href: "/dashboard/bets", icon: ListOrdered, exact: false },
  { label: "Predict", href: "/dashboard/predict", icon: Brain, exact: false },
  { label: "Analytics", href: "/dashboard/analytics", icon: BarChart2, exact: false },
  { label: "Research", href: "/dashboard/research", icon: BookOpen, exact: false },
  { label: "Settings", href: "/dashboard/settings", icon: Settings2, exact: false },
];

interface SidebarProps {
  currentBankroll: number;
  startingBankroll: number;
  baseUnit: number;
}

export function Sidebar({ currentBankroll, startingBankroll, baseUnit }: SidebarProps) {
  const pathname = usePathname();
  const animatedBankroll = useCountUp(currentBankroll, { decimals: 2, duration: 1000 });

  const bankrollUp = currentBankroll >= startingBankroll;

  return (
    <aside className="hidden lg:flex fixed left-0 top-0 h-full w-[220px] bg-bg-surface border-r border-border flex-col z-30">
      {/* Logo */}
      <div className="px-5 py-5 border-b border-border-subtle">
        <span className="font-mono text-base font-medium text-accent-green tracking-tight select-none">
          BetLedger
        </span>
      </div>

      {/* Nav */}
      <nav className="flex-1 px-2 py-3 flex flex-col gap-px overflow-y-auto">
        {NAV_ITEMS.map(({ label, href, icon: Icon, exact }) => {
          const isActive = exact ? pathname === href : pathname.startsWith(href);
          return (
            <Link
              key={href}
              href={href}
              className={cn(
                "flex items-center gap-2.5 py-2 rounded-sm text-sm transition-colors duration-100 select-none",
                "border-l-2",
                isActive
                  ? "border-accent-purple bg-bg-elevated text-text-primary pl-[10px] pr-3"
                  : "border-transparent text-text-secondary hover:bg-bg-elevated hover:text-text-primary pl-[10px] pr-3"
              )}
            >
              <Icon size={14} strokeWidth={1.6} className="shrink-0" />
              <span className="text-[13px]">{label}</span>
            </Link>
          );
        })}
      </nav>

      {/* Data freshness */}
      <DataFreshnessBar />

      {/* Bankroll */}
      <div className="px-4 py-4 border-t border-border-subtle">
        <p className="text-[9px] text-text-muted uppercase tracking-[0.12em] mb-1">Bankroll</p>
        <p
          className="font-mono text-xl font-medium tabular-nums"
          style={{ color: bankrollUp ? "var(--accent-green)" : "var(--loss-red)" }}
        >
          ${animatedBankroll.toFixed(2)}
        </p>
        <div className="mt-2 flex items-center gap-2">
          <span className="text-[9px] text-text-muted uppercase tracking-[0.12em]">Unit</span>
          <span className="font-mono text-xs text-text-secondary tabular-nums">
            ${baseUnit.toFixed(0)}
          </span>
        </div>
      </div>
    </aside>
  );
}
