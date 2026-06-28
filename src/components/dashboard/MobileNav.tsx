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

const NAV = [
  { label: "Home",      href: "/dashboard",            icon: LayoutDashboard, exact: true  },
  { label: "Bets",      href: "/dashboard/bets",       icon: ListOrdered,     exact: false },
  { label: "Predict",   href: "/dashboard/predict",    icon: Brain,           exact: false },
  { label: "Analytics", href: "/dashboard/analytics",  icon: BarChart2,       exact: false },
  { label: "Research",  href: "/dashboard/research",   icon: BookOpen,        exact: false },
  { label: "Settings",  href: "/dashboard/settings",   icon: Settings2,       exact: false },
];

export function MobileNav() {
  const pathname = usePathname();

  return (
    <nav
      className="lg:hidden fixed bottom-0 left-0 right-0 z-40 border-t flex items-stretch"
      style={{
        backgroundColor: "var(--bg-surface)",
        borderColor: "var(--border)",
        paddingBottom: "env(safe-area-inset-bottom, 0px)",
      }}
    >
      {NAV.map(({ label, href, icon: Icon, exact }) => {
        const active = exact ? pathname === href : pathname.startsWith(href);
        return (
          <Link
            key={href}
            href={href}
            className={cn(
              "flex-1 flex flex-col items-center justify-center gap-1 py-2.5 min-h-[56px] transition-colors",
              active ? "text-accent-purple" : "text-text-muted"
            )}
          >
            <Icon size={18} strokeWidth={active ? 2 : 1.5} />
            <span className="text-[8px] uppercase tracking-[0.1em]">{label}</span>
          </Link>
        );
      })}
    </nav>
  );
}
