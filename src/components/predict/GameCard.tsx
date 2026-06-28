"use client";

import { Loader2, Zap, Trophy, AlertTriangle, BarChart2 } from "lucide-react";
import { cn } from "@/lib/cn";
import type { FixtureCard } from "@/lib/types/analysis";
import type { MotivationTag, GameOddsRow } from "@/lib/types/football";

// ── Helpers ────────────────────────────────────────────────────────────────────

function fmtKickoff(iso: string): string {
  const d = new Date(iso);
  const now = new Date();
  const sameDay = d.toDateString() === now.toDateString();
  return d.toLocaleTimeString("en-US", {
    hour: "2-digit", minute: "2-digit",
    timeZone: "UTC",
    ...(sameDay ? {} : { month: "short", day: "numeric" }),
  }) + " UTC";
}

const MOTIVATION_CFG: Record<NonNullable<MotivationTag>, {
  label: string;
  color: string;
  bg: string;
  icon: typeof AlertTriangle;
}> = {
  must_win:          { label: "MUST WIN",  color: "var(--loss-red)",      bg: "rgba(255,68,85,0.12)",   icon: AlertTriangle },
  draw_ok:           { label: "DRAW OK",   color: "#FFC800",              bg: "rgba(255,200,0,0.12)",   icon: Zap           },
  dead_rubber:       { label: "DEAD RBBR", color: "var(--text-muted)",    bg: "rgba(136,136,170,0.08)", icon: Trophy        },
  already_qualified: { label: "QUALIFIED", color: "var(--accent-green)",  bg: "rgba(0,229,160,0.12)",   icon: Trophy        },
  unknown:           { label: "",          color: "",                      bg: "",                       icon: Trophy        },
};

function MotivationBadge({ tag }: { tag: MotivationTag }) {
  if (!tag || tag === "unknown") return null;
  const cfg = MOTIVATION_CFG[tag];
  const Icon = cfg.icon;
  return (
    <span
      className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-sm text-[9px] font-mono font-medium uppercase tracking-[0.08em] whitespace-nowrap"
      style={{ color: cfg.color, backgroundColor: cfg.bg }}
    >
      <Icon size={8} strokeWidth={2.5} />
      {cfg.label}
    </span>
  );
}

// ── Odds row ──────────────────────────────────────────────────────────────────

function fmt(n: number | null): string {
  if (n == null) return "—";
  return n.toFixed(2);
}

function OddsCell({ label, value, accent }: { label: string; value: number | null; accent?: boolean }) {
  return (
    <div className="flex flex-col items-center gap-0.5 min-w-0">
      <span className="text-[8px] text-text-muted font-mono uppercase tracking-wider leading-none">{label}</span>
      <span
        className="text-[11px] font-mono font-medium tabular-nums leading-none"
        style={{ color: accent ? "var(--accent-green)" : "var(--text-secondary)" }}
      >
        {fmt(value)}
      </span>
    </div>
  );
}

function OddsRow({ odds }: { odds: GameOddsRow }) {
  const hasH2H    = odds.home != null || odds.draw != null || odds.away != null;
  const hasTotals = odds.over25 != null || odds.under25 != null;
  if (!hasH2H && !hasTotals) return null;

  return (
    <div
      className="flex flex-col gap-1.5 pt-2.5 border-t"
      style={{ borderColor: "var(--border-subtle)" }}
    >
      {hasH2H && (
        <div className="flex items-center justify-between gap-1">
          <OddsCell label="1" value={odds.home} />
          <div className="w-px h-5 self-center" style={{ backgroundColor: "var(--border-subtle)" }} />
          <OddsCell label="X" value={odds.draw} />
          <div className="w-px h-5 self-center" style={{ backgroundColor: "var(--border-subtle)" }} />
          <OddsCell label="2" value={odds.away} />
          {hasTotals && (
            <>
              <div className="w-px h-5 self-center mx-1" style={{ backgroundColor: "var(--border-subtle)" }} />
              <OddsCell label="O2.5" value={odds.over25} accent />
              <OddsCell label="U2.5" value={odds.under25} />
            </>
          )}
        </div>
      )}
      <div className="text-[8px] text-text-muted font-mono text-right leading-none">
        {odds.bookCount} book{odds.bookCount !== 1 ? "s" : ""} · avg decimal
      </div>
    </div>
  );
}

function LiveDot() {
  return (
    <span className="flex items-center gap-1">
      <span className="relative flex h-1.5 w-1.5">
        <span className="animate-ping absolute inline-flex h-full w-full rounded-full opacity-75" style={{ backgroundColor: "var(--accent-green)" }} />
        <span className="relative inline-flex rounded-full h-1.5 w-1.5" style={{ backgroundColor: "var(--accent-green)" }} />
      </span>
      <span className="text-[9px] font-mono uppercase tracking-wider" style={{ color: "var(--accent-green)" }}>LIVE</span>
    </span>
  );
}

// ── Main component ────────────────────────────────────────────────────────────

interface GameCardProps {
  card: FixtureCard;
  onAnalyze: () => void;
  analyzing: boolean;
  hasCachedAnalysis?: boolean;
}

export function GameCard({ card, onAnalyze, analyzing, hasCachedAnalysis = false }: GameCardProps) {
  const { fixture, homeMotivation, awayMotivation, interestScore, odds } = card;
  const { status, homeTeam, awayTeam, goals, league, date } = fixture;

  const isLive    = !["NS", "FT", "AET", "PEN", "CANC", "PST"].includes(status.short);
  const isFinished = ["FT", "AET", "PEN"].includes(status.short);
  const hasMustWin = homeMotivation === "must_win" || awayMotivation === "must_win";

  return (
    <div
      className={cn(
        "flex flex-col gap-3 p-4 border rounded-sm transition-all duration-150",
        "bg-bg-surface hover:bg-bg-elevated",
        isLive
          ? "border-accent-green/40"
          : hasMustWin
          ? "border-loss-red/30"
          : "border-border-subtle",
      )}
    >
      {/* Competition + status row */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2 min-w-0">
          <span className="text-[9px] text-text-muted font-mono uppercase tracking-[0.1em] truncate">
            {league.name} · {league.country}
          </span>
          {interestScore >= 4 && (
            <span className="text-[8px] font-mono px-1 py-0.5 rounded-sm uppercase" style={{ color: "var(--accent-purple)", backgroundColor: "rgba(138,43,226,0.12)" }}>
              hot
            </span>
          )}
        </div>
        {isLive ? (
          <LiveDot />
        ) : (
          <span className="text-[9px] text-text-muted font-mono whitespace-nowrap">
            {isFinished ? "FT" : fmtKickoff(date)}
          </span>
        )}
      </div>

      {/* Teams + score */}
      <div className="flex items-center justify-between gap-3">
        <div className="flex-1 min-w-0">
          <div className="text-[13px] font-medium text-text-primary truncate">{homeTeam.name}</div>
          <div className="flex items-center gap-1.5 mt-0.5">
            {homeMotivation && <MotivationBadge tag={homeMotivation} />}
          </div>
        </div>

        {/* Score or vs */}
        <div className="shrink-0 text-center">
          {(isLive || isFinished) && goals.home !== null && goals.away !== null ? (
            <span className="font-mono text-base font-medium text-text-primary tabular-nums">
              {goals.home} – {goals.away}
            </span>
          ) : (
            <span className="text-text-muted text-sm font-mono">vs</span>
          )}
          {isLive && status.elapsed !== null && (
            <div className="text-[9px] text-accent-green font-mono text-center">{status.elapsed}&apos;</div>
          )}
        </div>

        <div className="flex-1 min-w-0 text-right">
          <div className="text-[13px] font-medium text-text-primary truncate text-right">{awayTeam.name}</div>
          <div className="flex items-center gap-1.5 mt-0.5 justify-end">
            {awayMotivation && <MotivationBadge tag={awayMotivation} />}
          </div>
        </div>
      </div>

      {/* Live odds */}
      {odds && <OddsRow odds={odds} />}

      {/* Analyze / View Analysis button */}
      {!isFinished && (
        <button
          onClick={onAnalyze}
          disabled={analyzing}
          className={cn(
            "w-full py-2 rounded-sm text-[11px] font-mono font-medium",
            "flex items-center justify-center gap-2",
            "border transition-colors duration-100",
            analyzing
              ? "border-border text-text-muted cursor-wait"
              : hasCachedAnalysis
              ? "border-accent-green/50 text-accent-green hover:bg-accent-green/10"
              : "border-accent-purple/50 text-accent-purple hover:bg-accent-purple/10",
          )}
        >
          {analyzing ? (
            <><Loader2 size={11} className="animate-spin" />Analyzing…</>
          ) : hasCachedAnalysis ? (
            <><BarChart2 size={11} />View Analysis</>
          ) : (
            <>Analyze</>
          )}
        </button>
      )}

      {isFinished && (
        <div className="text-center text-[9px] text-text-muted font-mono">finished — analysis unavailable</div>
      )}
    </div>
  );
}
