"use client";

import { useState, useMemo } from "react";
import {
  BarChart,
  Bar,
  LineChart,
  Line,
  ScatterChart,
  Scatter,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  ReferenceLine,
  Cell,
  Legend,
  ComposedChart,
  ZAxis,
} from "recharts";
import { ChevronUp, ChevronDown, ChevronsUpDown } from "lucide-react";
import { cn } from "@/lib/cn";
import type { Bet } from "@/lib/types";

// ── Types ─────────────────────────────────────────────────────────────────────

type DateRange = "7D" | "30D" | "all";

interface SourceStat {
  source: string;
  count: number;
  wins: number;
  winRate: number;
  avgEdge: number | null;
  roi: number;
  totalPL: number;
}

interface MarketStat {
  market: string;
  count: number;
  wins: number;
  winRate: number;
  winRatePct: number;
  roi: number;
  totalPL: number;
  avgOdds: number | null;
}

interface ScatterPoint {
  x: number;
  y: number;
}

interface ConfidenceStat {
  confidence: string;
  count: number;
  wins: number;
  actualWinRate: number;
  expectedWinRate: number;
}

interface MotivationStat {
  tag: string;
  count: number;
  wins: number;
  winRate: number;
}

interface VenueAnalytic {
  venue: string;
  games: number;
  wins: number;
  winRate: number;
  totalPL: number;
  avgEdge: number | null;
}

interface BookStat {
  book: string;
  count: number;
  wins: number;
  winRate: number;
  roi: number;
  avgOdds: number | null;
  avgEdge: number | null;
}

interface RollingPoint {
  label: string;
  winRate: number;
}

interface EdgeThresholdStat {
  label: string;
  threshold: number;
  count: number;
  hitRate: number | null;
}

// ── Constants ─────────────────────────────────────────────────────────────────

const CONFIDENCE_ORDER = ["High", "Medium-High", "Medium", "Low-Medium", "Low"];

const EXPECTED_WIN_RATES: Record<string, number> = {
  High: 70,
  "Medium-High": 63,
  Medium: 56,
  "Low-Medium": 49,
  Low: 43,
};

const TOOLTIP_CONTENT_STYLE = {
  background: "var(--bg-elevated)",
  border: "1px solid var(--border)",
  borderRadius: "4px",
  color: "var(--text-primary)",
  fontFamily: "var(--font-jetbrains-mono), monospace",
  fontSize: "11px",
  padding: "6px 10px",
};

const AXIS_TICK = {
  fill: "var(--text-muted)",
  fontSize: 10,
  fontFamily: "monospace",
};

// ── Utilities ─────────────────────────────────────────────────────────────────

function filterBetsByDate(bets: Bet[], range: DateRange): Bet[] {
  if (range === "all") return bets;
  const days = range === "7D" ? 7 : 30;
  const cutoff = Date.now() - days * 24 * 60 * 60 * 1000;
  return bets.filter(
    (b) => new Date(b.kickoff ?? b.created_at).getTime() >= cutoff
  );
}

function getSettled(bets: Bet[]) {
  return bets.filter((b) => b.result === "Win" || b.result === "Loss");
}

function fmtPct(n: number, d = 1) {
  return `${n.toFixed(d)}%`;
}

function fmtPL(n: number) {
  const sign = n >= 0 ? "+" : "";
  return `${sign}$${n.toFixed(2)}`;
}

function winRateColor(rate: number) {
  if (rate >= 0.55) return "var(--accent-green)";
  if (rate >= 0.45) return "#FFC800";
  return "var(--loss-red)";
}

// ── Sortable hook ─────────────────────────────────────────────────────────────

function useSortable<T>(data: T[], defaultKey?: keyof T) {
  const [sortKey, setSortKey] = useState<keyof T | null>(defaultKey ?? null);
  const [sortDir, setSortDir] = useState<"asc" | "desc">("desc");

  const sorted = useMemo(() => {
    if (!sortKey) return data;
    return [...data].sort((a, b) => {
      const av = a[sortKey];
      const bv = b[sortKey];
      if (av == null) return 1;
      if (bv == null) return -1;
      if (typeof av === "number" && typeof bv === "number") {
        return sortDir === "desc" ? bv - av : av - bv;
      }
      const cmp = String(av).localeCompare(String(bv));
      return sortDir === "desc" ? -cmp : cmp;
    });
  }, [data, sortKey, sortDir]);

  const onSort = (key: keyof T) => {
    if (sortKey === key) setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    else {
      setSortKey(key);
      setSortDir("desc");
    }
  };

  return { sorted, sortKey, sortDir, onSort };
}

// ── Shared UI ─────────────────────────────────────────────────────────────────

function Panel({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("bg-bg-surface border border-border-subtle rounded-sm", className)}>
      {children}
    </div>
  );
}

function SectionTitle({ label, badge }: { label: string; badge?: string }) {
  return (
    <div className="flex items-center gap-2 px-4 py-3 border-b border-border-subtle">
      <h2 className="text-[10px] text-text-muted uppercase tracking-[0.15em] font-medium">
        {label}
      </h2>
      {badge && (
        <span className="text-[9px] font-mono text-accent-purple bg-accent-purple/10 px-1.5 py-0.5 rounded-sm uppercase tracking-wider">
          {badge}
        </span>
      )}
    </div>
  );
}

function EmptyMsg({ text = "No data for this period" }: { text?: string }) {
  return (
    <div className="flex items-center justify-center py-10">
      <p className="text-text-muted text-xs">{text}</p>
    </div>
  );
}

function SortTh<T>({
  label,
  field,
  sortKey,
  sortDir,
  onSort,
  className,
  align = "left",
}: {
  label: string;
  field: keyof T;
  sortKey: keyof T | null;
  sortDir: "asc" | "desc";
  onSort: (f: keyof T) => void;
  className?: string;
  align?: "left" | "right";
}) {
  const active = sortKey === field;
  const Icon = !active ? ChevronsUpDown : sortDir === "desc" ? ChevronDown : ChevronUp;
  return (
    <th
      onClick={() => onSort(field)}
      className={cn(
        "py-2 px-3 text-[10px] text-text-muted uppercase tracking-[0.1em] font-medium cursor-pointer select-none whitespace-nowrap",
        "hover:text-text-secondary transition-colors duration-100",
        active && "text-text-primary",
        align === "right" && "text-right",
        className
      )}
    >
      <span className="inline-flex items-center gap-1">
        {align === "right" && (
          <Icon size={9} className={active ? "text-accent-purple" : "opacity-40"} />
        )}
        {label}
        {align === "left" && (
          <Icon size={9} className={active ? "text-accent-purple" : "opacity-40"} />
        )}
      </span>
    </th>
  );
}

function DateFilter({
  value,
  onChange,
}: {
  value: DateRange;
  onChange: (v: DateRange) => void;
}) {
  const opts: { label: string; value: DateRange }[] = [
    { label: "7D", value: "7D" },
    { label: "30D", value: "30D" },
    { label: "All Time", value: "all" },
  ];
  return (
    <div className="flex items-center gap-0.5 bg-bg-surface border border-border-subtle rounded-sm p-0.5 w-fit">
      {opts.map((o) => (
        <button
          key={o.value}
          onClick={() => onChange(o.value)}
          className={cn(
            "px-3 py-1.5 rounded-sm text-xs font-mono transition-colors duration-100",
            value === o.value
              ? "bg-bg-elevated text-text-primary border border-border"
              : "text-text-muted hover:text-text-secondary"
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

// ── Section 1: Source Performance ─────────────────────────────────────────────

function SourceTable({ bets }: { bets: Bet[] }) {
  const stats = useMemo<SourceStat[]>(() => {
    type Acc = { wins: number; total: number; totalEdge: number; edgeCount: number; totalStake: number; totalPL: number };
    const map = new Map<string, Acc>();
    getSettled(bets).forEach((b) => {
      const src = b.source ?? "Other";
      const c = map.get(src) ?? { wins: 0, total: 0, totalEdge: 0, edgeCount: 0, totalStake: 0, totalPL: 0 };
      c.total++;
      if (b.result === "Win") c.wins++;
      if (b.edge != null) { c.totalEdge += b.edge; c.edgeCount++; }
      c.totalStake += b.stake;
      c.totalPL += b.net_pl ?? 0;
      map.set(src, c);
    });
    return Array.from(map.entries()).map(([source, s]) => ({
      source,
      count: s.total,
      wins: s.wins,
      winRate: s.total > 0 ? s.wins / s.total : 0,
      avgEdge: s.edgeCount > 0 ? s.totalEdge / s.edgeCount : null,
      roi: s.totalStake > 0 ? s.totalPL / s.totalStake : 0,
      totalPL: s.totalPL,
    }));
  }, [bets]);

  const { sorted, sortKey, sortDir, onSort } = useSortable<SourceStat>(stats, "roi");
  const bestROI = Math.max(...stats.map((s) => s.roi), -Infinity);

  if (stats.length === 0) return <EmptyMsg />;

  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left border-collapse">
        <thead>
          <tr className="border-b border-border">
            <SortTh label="Source" field="source" sortKey={sortKey} sortDir={sortDir} onSort={onSort} className="pl-4" />
            <SortTh label="Bets" field="count" align="right" sortKey={sortKey} sortDir={sortDir} onSort={onSort} />
            <SortTh label="Wins" field="wins" align="right" sortKey={sortKey} sortDir={sortDir} onSort={onSort} />
            <SortTh label="Win Rate" field="winRate" align="right" sortKey={sortKey} sortDir={sortDir} onSort={onSort} />
            <SortTh label="Avg Edge" field="avgEdge" align="right" sortKey={sortKey} sortDir={sortDir} onSort={onSort} />
            <SortTh label="ROI%" field="roi" align="right" sortKey={sortKey} sortDir={sortDir} onSort={onSort} />
            <SortTh label="P&L" field="totalPL" align="right" sortKey={sortKey} sortDir={sortDir} onSort={onSort} className="pr-4" />
          </tr>
        </thead>
        <tbody>
          {sorted.map((row) => {
            const topROI = row.roi === bestROI && bestROI > 0;
            return (
              <tr
                key={row.source}
                className="border-b border-border-subtle hover:bg-bg-elevated transition-colors duration-100"
                style={topROI ? { borderLeft: "2px solid var(--accent-green)" } : {}}
              >
                <td className="py-2 pl-4 pr-3 text-[13px] text-text-primary font-medium">{row.source}</td>
                <td className="py-2 px-3 font-mono text-[12px] text-text-secondary tabular-nums text-right">{row.count}</td>
                <td className="py-2 px-3 font-mono text-[12px] text-text-secondary tabular-nums text-right">{row.wins}</td>
                <td className="py-2 px-3 font-mono text-[12px] tabular-nums text-right" style={{ color: winRateColor(row.winRate) }}>
                  {fmtPct(row.winRate * 100)}
                </td>
                <td className="py-2 px-3 font-mono text-[12px] tabular-nums text-right" style={{ color: row.avgEdge == null ? "var(--text-muted)" : row.avgEdge > 0 ? "var(--accent-green)" : "var(--loss-red)" }}>
                  {row.avgEdge == null ? "—" : `${row.avgEdge > 0 ? "+" : ""}${fmtPct(row.avgEdge * 100)}`}
                </td>
                <td className="py-2 px-3 font-mono text-[12px] tabular-nums text-right" style={{ color: row.roi >= 0 ? "var(--accent-green)" : "var(--loss-red)" }}>
                  {row.roi >= 0 ? "+" : ""}{fmtPct(row.roi * 100)}
                </td>
                <td className="py-2 pl-3 pr-4 font-mono text-[12px] tabular-nums text-right" style={{ color: row.totalPL >= 0 ? "var(--accent-green)" : "var(--loss-red)" }}>
                  {fmtPL(row.totalPL)}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

// ── Section 2: Market Type Breakdown ──────────────────────────────────────────

function MarketBreakdown({ bets }: { bets: Bet[] }) {
  const stats = useMemo<MarketStat[]>(() => {
    type Acc = { wins: number; total: number; totalStake: number; totalPL: number; totalOdds: number; oddsCount: number };
    const map = new Map<string, Acc>();
    getSettled(bets).forEach((b) => {
      const mkt = b.market_type ?? "Other";
      const c = map.get(mkt) ?? { wins: 0, total: 0, totalStake: 0, totalPL: 0, totalOdds: 0, oddsCount: 0 };
      c.total++;
      if (b.result === "Win") c.wins++;
      c.totalStake += b.stake;
      c.totalPL += b.net_pl ?? 0;
      if (b.odds_decimal) { c.totalOdds += b.odds_decimal; c.oddsCount++; }
      map.set(mkt, c);
    });
    return Array.from(map.entries())
      .map(([market, s]) => ({
        market,
        count: s.total,
        wins: s.wins,
        winRate: s.total > 0 ? s.wins / s.total : 0,
        winRatePct: s.total > 0 ? (s.wins / s.total) * 100 : 0,
        roi: s.totalStake > 0 ? s.totalPL / s.totalStake : 0,
        totalPL: s.totalPL,
        avgOdds: s.oddsCount > 0 ? s.totalOdds / s.oddsCount : null,
      }))
      .sort((a, b) => b.count - a.count);
  }, [bets]);

  const { sorted, sortKey, sortDir, onSort } = useSortable<MarketStat>(stats, "count");

  if (stats.length === 0) return <EmptyMsg />;

  return (
    <div className="flex flex-col gap-4 p-4">
      <div className="h-[180px]">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={stats} margin={{ top: 4, right: 8, left: -24, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="var(--border-subtle)" vertical={false} />
            <XAxis dataKey="market" tick={AXIS_TICK} axisLine={false} tickLine={false} />
            <YAxis tick={AXIS_TICK} axisLine={false} tickLine={false} tickFormatter={(v) => `${v}%`} domain={[0, 100]} />
            <Tooltip
              contentStyle={TOOLTIP_CONTENT_STYLE}
              formatter={(v: unknown) => [`${Number(v ?? 0).toFixed(1)}%`, "Win Rate"]}
            />
            <ReferenceLine y={50} stroke="var(--border)" strokeDasharray="4 4" />
            <Bar dataKey="winRatePct" name="Win Rate" radius={[2, 2, 0, 0]} barSize={20}>
              {stats.map((entry, i) => (
                <Cell
                  key={i}
                  fill={entry.winRate > 0.55 ? "var(--accent-green)" : entry.winRate > 0.45 ? "#FFC800" : "var(--loss-red)"}
                  fillOpacity={0.85}
                />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>

      <table className="w-full text-left border-collapse">
        <thead>
          <tr className="border-b border-border">
            <SortTh label="Market" field="market" sortKey={sortKey} sortDir={sortDir} onSort={onSort} />
            <SortTh label="Bets" field="count" align="right" sortKey={sortKey} sortDir={sortDir} onSort={onSort} />
            <SortTh label="Win Rate" field="winRate" align="right" sortKey={sortKey} sortDir={sortDir} onSort={onSort} />
            <SortTh label="Avg Odds" field="avgOdds" align="right" sortKey={sortKey} sortDir={sortDir} onSort={onSort} />
            <SortTh label="ROI" field="roi" align="right" sortKey={sortKey} sortDir={sortDir} onSort={onSort} />
            <SortTh label="P&L" field="totalPL" align="right" sortKey={sortKey} sortDir={sortDir} onSort={onSort} />
          </tr>
        </thead>
        <tbody>
          {sorted.map((row) => (
            <tr key={row.market} className="border-b border-border-subtle hover:bg-bg-elevated transition-colors duration-100">
              <td className="py-2 px-3 text-[12px] text-text-primary">{row.market}</td>
              <td className="py-2 px-3 font-mono text-[12px] text-text-secondary tabular-nums text-right">{row.count}</td>
              <td className="py-2 px-3 font-mono text-[12px] tabular-nums text-right" style={{ color: winRateColor(row.winRate) }}>
                {fmtPct(row.winRate * 100)}
              </td>
              <td className="py-2 px-3 font-mono text-[12px] text-text-secondary tabular-nums text-right">
                {row.avgOdds != null ? row.avgOdds.toFixed(2) : "—"}
              </td>
              <td className="py-2 px-3 font-mono text-[12px] tabular-nums text-right" style={{ color: row.roi >= 0 ? "var(--accent-green)" : "var(--loss-red)" }}>
                {row.roi >= 0 ? "+" : ""}{fmtPct(row.roi * 100)}
              </td>
              <td className="py-2 px-3 font-mono text-[12px] tabular-nums text-right" style={{ color: row.totalPL >= 0 ? "var(--accent-green)" : "var(--loss-red)" }}>
                {fmtPL(row.totalPL)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

// ── Section 3: Edge Calibration ────────────────────────────────────────────────

function EdgeCalibration({ bets }: { bets: Bet[] }) {
  const { positiveData, negativeData, correlation } = useMemo(() => {
    const pts: ScatterPoint[] = getSettled(bets)
      .filter((b) => b.edge != null)
      .map((b, i) => ({
        x: parseFloat(((b.edge ?? 0) * 100).toFixed(2)),
        y: b.result === "Win"
          ? 1 + ((i % 9) - 4) * 0.018
          : ((i % 9) - 4) * 0.018,
      }));

    const pos = pts.filter((p) => p.x >= 0);
    const neg = pts.filter((p) => p.x < 0);

    let corr: number | null = null;
    if (pts.length >= 3) {
      const n = pts.length;
      const mx = pts.reduce((s, p) => s + p.x, 0) / n;
      const my = pts.reduce((s, p) => s + p.y, 0) / n;
      const num = pts.reduce((s, p) => s + (p.x - mx) * (p.y - my), 0);
      const den = Math.sqrt(
        pts.reduce((s, p) => s + (p.x - mx) ** 2, 0) *
          pts.reduce((s, p) => s + (p.y - my) ** 2, 0)
      );
      corr = den === 0 ? 0 : parseFloat((num / den).toFixed(3));
    }

    return { positiveData: pos, negativeData: neg, correlation: corr };
  }, [bets]);

  if (positiveData.length + negativeData.length === 0) {
    return (
      <div className="p-4">
        <EmptyMsg text="No bets with edge data. Edge is stored when using Predict + Quick Add." />
      </div>
    );
  }

  return (
    <div className="p-4 flex flex-col gap-3">
      {correlation != null && (
        <div className="flex items-center gap-3 text-[11px] font-mono">
          <span className="text-text-muted">r =</span>
          <span
            style={{
              color:
                correlation > 0.25
                  ? "var(--accent-green)"
                  : correlation > 0
                  ? "#FFC800"
                  : "var(--loss-red)",
            }}
          >
            {correlation > 0 ? "+" : ""}{correlation.toFixed(3)}
          </span>
          <span className="text-text-muted text-[10px]">
            {correlation > 0.3
              ? "model edge is predictive"
              : correlation > 0.1
              ? "weak positive signal"
              : "poor calibration — review model"}
          </span>
        </div>
      )}

      <div className="h-[200px]">
        <ResponsiveContainer width="100%" height="100%">
          <ScatterChart margin={{ top: 8, right: 8, left: -24, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="var(--border-subtle)" />
            <XAxis
              type="number"
              dataKey="x"
              name="Edge %"
              tick={AXIS_TICK}
              axisLine={false}
              tickLine={false}
              tickFormatter={(v) => `${v > 0 ? "+" : ""}${v}%`}
            />
            <YAxis
              type="number"
              dataKey="y"
              name="Result"
              tick={AXIS_TICK}
              axisLine={false}
              tickLine={false}
              tickFormatter={(v) => (Number(v) >= 0.5 ? "Win" : "Loss")}
              domain={[-0.25, 1.25]}
              ticks={[0, 1]}
            />
            <ZAxis range={[22, 22]} />
            <Tooltip
              contentStyle={TOOLTIP_CONTENT_STYLE}
              formatter={(v, name) => [
                String(name) === "Result"
                  ? Number(v ?? 0) >= 0.5 ? "Win" : "Loss"
                  : `${Number(v ?? 0).toFixed(2)}%`,
                String(name ?? ""),
              ]}
            />
            <ReferenceLine
              x={0}
              stroke="var(--border)"
              strokeDasharray="4 4"
              label={{ value: "0%", fill: "var(--text-muted)", fontSize: 9, position: "insideTopRight" }}
            />
            <ReferenceLine y={0.5} stroke="var(--text-muted)" strokeDasharray="2 2" />
            <Scatter data={negativeData} fill="var(--loss-red)" fillOpacity={0.55} name="Negative edge" />
            <Scatter data={positiveData} fill="var(--accent-green)" fillOpacity={0.55} name="Positive edge" />
          </ScatterChart>
        </ResponsiveContainer>
      </div>

      <p className="text-[10px] text-text-muted leading-relaxed">
        Each dot is a settled bet. Green = positive edge. Points above midline = wins. Strong positive correlation (r &gt; 0.3) means the model&apos;s edge estimate is calibrated.
      </p>
    </div>
  );
}

// ── Section 4: Confidence Calibration ─────────────────────────────────────────

function ConfidenceCalibration({ bets }: { bets: Bet[] }) {
  const stats = useMemo<ConfidenceStat[]>(() => {
    type Acc = { wins: number; total: number; totalImplied: number; impliedCount: number };
    const map = new Map<string, Acc>();
    getSettled(bets)
      .filter((b) => b.confidence != null)
      .forEach((b) => {
        const conf = b.confidence!;
        const c = map.get(conf) ?? { wins: 0, total: 0, totalImplied: 0, impliedCount: 0 };
        c.total++;
        if (b.result === "Win") c.wins++;
        if (b.implied_probability != null) { c.totalImplied += b.implied_probability; c.impliedCount++; }
        map.set(conf, c);
      });

    return CONFIDENCE_ORDER.filter((conf) => map.has(conf)).map((conf) => {
      const s = map.get(conf)!;
      const avgImpl = s.impliedCount > 0 ? (s.totalImplied / s.impliedCount) * 100 : null;
      return {
        confidence: conf,
        count: s.total,
        wins: s.wins,
        actualWinRate: s.total > 0 ? (s.wins / s.total) * 100 : 0,
        expectedWinRate: avgImpl ?? EXPECTED_WIN_RATES[conf] ?? 50,
      };
    });
  }, [bets]);

  if (stats.length === 0) {
    return <div className="p-4"><EmptyMsg text="No bets with confidence ratings" /></div>;
  }

  return (
    <div className="p-4 flex flex-col gap-3">
      <div className="h-[190px]">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={stats} margin={{ top: 4, right: 8, left: -24, bottom: 0 }} barCategoryGap="20%">
            <CartesianGrid strokeDasharray="3 3" stroke="var(--border-subtle)" vertical={false} />
            <XAxis dataKey="confidence" tick={AXIS_TICK} axisLine={false} tickLine={false} />
            <YAxis tick={AXIS_TICK} axisLine={false} tickLine={false} tickFormatter={(v) => `${v}%`} domain={[0, 100]} />
            <Tooltip
              contentStyle={TOOLTIP_CONTENT_STYLE}
              formatter={(v: unknown) => [`${Number(v ?? 0).toFixed(1)}%`]}
            />
            <Bar dataKey="expectedWinRate" name="Expected" fill="var(--text-muted)" fillOpacity={0.45} radius={[2, 2, 0, 0]} barSize={16} />
            <Bar dataKey="actualWinRate" name="Actual" radius={[2, 2, 0, 0]} barSize={16}>
              {stats.map((entry, i) => (
                <Cell
                  key={i}
                  fill={entry.actualWinRate >= entry.expectedWinRate ? "var(--accent-green)" : "var(--loss-red)"}
                  fillOpacity={0.85}
                />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>

      <div className="flex gap-4">
        <div className="flex items-center gap-1.5">
          <span className="w-3 h-2 inline-block rounded-sm" style={{ background: "var(--text-muted)", opacity: 0.45 }} />
          <span className="text-[10px] text-text-muted">Expected (implied prob)</span>
        </div>
        <div className="flex items-center gap-1.5">
          <span className="w-3 h-2 inline-block rounded-sm" style={{ background: "var(--accent-green)" }} />
          <span className="text-[10px] text-text-muted">Actual ≥ expected</span>
        </div>
        <div className="flex items-center gap-1.5">
          <span className="w-3 h-2 inline-block rounded-sm" style={{ background: "var(--loss-red)" }} />
          <span className="text-[10px] text-text-muted">Actual &lt; expected</span>
        </div>
      </div>
    </div>
  );
}

// ── Section 5: Motivation Tag Analysis ────────────────────────────────────────

function MotivationChart({ bets }: { bets: Bet[] }) {
  const stats = useMemo<MotivationStat[]>(() => {
    type Acc = { wins: number; total: number };
    const map = new Map<string, Acc>();
    getSettled(bets)
      .filter((b) => b.motivation_tag != null)
      .forEach((b) => {
        const tag = b.motivation_tag!;
        const c = map.get(tag) ?? { wins: 0, total: 0 };
        c.total++;
        if (b.result === "Win") c.wins++;
        map.set(tag, c);
      });

    const ORDER = ["Must Win", "Draw OK", "Dead Rubber", "Neutral"];
    return ORDER.filter((t) => map.has(t)).map((tag) => {
      const s = map.get(tag)!;
      return { tag, count: s.total, wins: s.wins, winRate: s.total > 0 ? (s.wins / s.total) * 100 : 0 };
    });
  }, [bets]);

  if (stats.length === 0) {
    return (
      <div className="p-4">
        <EmptyMsg text="No bets with motivation tags. Add context when logging bets to populate this section." />
      </div>
    );
  }

  return (
    <div className="p-4 flex gap-5 items-start">
      <div className="flex-1 h-[175px]">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={stats} margin={{ top: 4, right: 8, left: -24, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="var(--border-subtle)" vertical={false} />
            <XAxis dataKey="tag" tick={AXIS_TICK} axisLine={false} tickLine={false} />
            <YAxis tick={AXIS_TICK} axisLine={false} tickLine={false} tickFormatter={(v) => `${v}%`} domain={[0, 100]} />
            <Tooltip
              contentStyle={TOOLTIP_CONTENT_STYLE}
              formatter={(v: unknown) => [`${Number(v ?? 0).toFixed(1)}%`, "Win Rate"]}
            />
            <ReferenceLine y={50} stroke="var(--border)" strokeDasharray="4 4" />
            <Bar dataKey="winRate" radius={[2, 2, 0, 0]} barSize={24}>
              {stats.map((entry, i) => (
                <Cell key={i} fill={entry.winRate >= 50 ? "var(--accent-green)" : "var(--loss-red)"} fillOpacity={0.85} />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>

      <div className="w-52 shrink-0 flex flex-col divide-y divide-border-subtle">
        {stats.map((row) => (
          <div key={row.tag} className="flex items-center justify-between py-2">
            <span className="text-[11px] text-text-secondary">{row.tag}</span>
            <div className="flex items-center gap-2">
              <span
                className="font-mono text-[11px] tabular-nums"
                style={{ color: row.winRate >= 50 ? "var(--accent-green)" : "var(--loss-red)" }}
              >
                {row.winRate.toFixed(1)}%
              </span>
              <span className="font-mono text-[10px] text-text-muted">({row.count})</span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

// ── Section 6: Venue Database ─────────────────────────────────────────────────

function VenueTable({ bets }: { bets: Bet[] }) {
  const stats = useMemo<VenueAnalytic[]>(() => {
    type Acc = { wins: number; total: number; totalPL: number; totalEdge: number; edgeCount: number };
    const map = new Map<string, Acc>();
    bets
      .filter((b) => b.venue)
      .forEach((b) => {
        const v = b.venue!;
        const c = map.get(v) ?? { wins: 0, total: 0, totalPL: 0, totalEdge: 0, edgeCount: 0 };
        c.total++;
        if (b.result === "Win") c.wins++;
        c.totalPL += b.net_pl ?? 0;
        if (b.edge != null) { c.totalEdge += b.edge; c.edgeCount++; }
        map.set(v, c);
      });
    return Array.from(map.entries())
      .map(([venue, s]) => ({
        venue,
        games: s.total,
        wins: s.wins,
        winRate: s.total > 0 ? s.wins / s.total : 0,
        totalPL: s.totalPL,
        avgEdge: s.edgeCount > 0 ? s.totalEdge / s.edgeCount : null,
      }))
      .sort((a, b) => b.games - a.games);
  }, [bets]);

  const { sorted, sortKey, sortDir, onSort } = useSortable<VenueAnalytic>(stats, "games");

  if (stats.length === 0) {
    return <div className="p-4"><EmptyMsg text="No venue data. Fill in the venue field when logging bets." /></div>;
  }

  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left border-collapse">
        <thead>
          <tr className="border-b border-border">
            <SortTh label="Venue" field="venue" sortKey={sortKey} sortDir={sortDir} onSort={onSort} className="pl-4" />
            <SortTh label="Games" field="games" align="right" sortKey={sortKey} sortDir={sortDir} onSort={onSort} />
            <SortTh label="Wins" field="wins" align="right" sortKey={sortKey} sortDir={sortDir} onSort={onSort} />
            <SortTh label="Win Rate" field="winRate" align="right" sortKey={sortKey} sortDir={sortDir} onSort={onSort} />
            <SortTh label="Avg Edge" field="avgEdge" align="right" sortKey={sortKey} sortDir={sortDir} onSort={onSort} />
            <SortTh label="Over 2.5 Hit" field="games" align="right" sortKey={sortKey} sortDir={sortDir} onSort={onSort} className="text-text-muted" />
            <SortTh label="P&L" field="totalPL" align="right" sortKey={sortKey} sortDir={sortDir} onSort={onSort} className="pr-4" />
          </tr>
        </thead>
        <tbody>
          {sorted.map((row) => (
            <tr key={row.venue} className="border-b border-border-subtle hover:bg-bg-elevated transition-colors duration-100">
              <td className="py-2 pl-4 pr-3 text-[12px] text-text-primary">{row.venue}</td>
              <td className="py-2 px-3 font-mono text-[12px] text-text-secondary tabular-nums text-right">{row.games}</td>
              <td className="py-2 px-3 font-mono text-[12px] text-text-secondary tabular-nums text-right">{row.wins}</td>
              <td className="py-2 px-3 font-mono text-[12px] tabular-nums text-right" style={{ color: winRateColor(row.winRate) }}>
                {fmtPct(row.winRate * 100)}
              </td>
              <td className="py-2 px-3 font-mono text-[12px] tabular-nums text-right" style={{ color: row.avgEdge == null ? "var(--text-muted)" : row.avgEdge > 0 ? "var(--accent-green)" : "var(--loss-red)" }}>
                {row.avgEdge == null ? "—" : `${row.avgEdge > 0 ? "+" : ""}${fmtPct(row.avgEdge * 100)}`}
              </td>
              <td className="py-2 px-3 font-mono text-[11px] text-text-muted tabular-nums text-right">—</td>
              <td className="py-2 pl-3 pr-4 font-mono text-[12px] tabular-nums text-right" style={{ color: row.totalPL >= 0 ? "var(--accent-green)" : "var(--loss-red)" }}>
                {fmtPL(row.totalPL)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

// ── Section 7: Book Comparison ─────────────────────────────────────────────────

function BookComparison({ bets }: { bets: Bet[] }) {
  const stats = useMemo<BookStat[]>(() => {
    type Acc = { wins: number; total: number; totalStake: number; totalPL: number; totalOdds: number; oddsCount: number; totalEdge: number; edgeCount: number };
    const map = new Map<string, Acc>();
    getSettled(bets)
      .filter((b) => b.book)
      .forEach((b) => {
        const book = b.book!;
        const c = map.get(book) ?? { wins: 0, total: 0, totalStake: 0, totalPL: 0, totalOdds: 0, oddsCount: 0, totalEdge: 0, edgeCount: 0 };
        c.total++;
        if (b.result === "Win") c.wins++;
        c.totalStake += b.stake;
        c.totalPL += b.net_pl ?? 0;
        if (b.odds_decimal) { c.totalOdds += b.odds_decimal; c.oddsCount++; }
        if (b.edge != null) { c.totalEdge += b.edge; c.edgeCount++; }
        map.set(book, c);
      });
    return Array.from(map.entries())
      .map(([book, s]) => ({
        book,
        count: s.total,
        wins: s.wins,
        winRate: s.total > 0 ? s.wins / s.total : 0,
        roi: s.totalStake > 0 ? s.totalPL / s.totalStake : 0,
        avgOdds: s.oddsCount > 0 ? s.totalOdds / s.oddsCount : null,
        avgEdge: s.edgeCount > 0 ? s.totalEdge / s.edgeCount : null,
      }))
      .sort((a, b) => b.roi - a.roi);
  }, [bets]);

  const { sorted, sortKey, sortDir, onSort } = useSortable<BookStat>(stats, "roi");

  if (stats.length === 0) {
    return <div className="p-4"><EmptyMsg text="No bets with book data" /></div>;
  }

  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left border-collapse">
        <thead>
          <tr className="border-b border-border">
            <SortTh label="Book" field="book" sortKey={sortKey} sortDir={sortDir} onSort={onSort} className="pl-4" />
            <SortTh label="Bets" field="count" align="right" sortKey={sortKey} sortDir={sortDir} onSort={onSort} />
            <SortTh label="Win Rate" field="winRate" align="right" sortKey={sortKey} sortDir={sortDir} onSort={onSort} />
            <SortTh label="ROI%" field="roi" align="right" sortKey={sortKey} sortDir={sortDir} onSort={onSort} />
            <SortTh label="Avg Odds" field="avgOdds" align="right" sortKey={sortKey} sortDir={sortDir} onSort={onSort} />
            <SortTh label="Avg Edge" field="avgEdge" align="right" sortKey={sortKey} sortDir={sortDir} onSort={onSort} className="pr-4" />
          </tr>
        </thead>
        <tbody>
          {sorted.map((row) => (
            <tr key={row.book} className="border-b border-border-subtle hover:bg-bg-elevated transition-colors duration-100">
              <td className="py-2 pl-4 pr-3 text-[13px] text-text-primary font-medium">{row.book}</td>
              <td className="py-2 px-3 font-mono text-[12px] text-text-secondary tabular-nums text-right">{row.count}</td>
              <td className="py-2 px-3 font-mono text-[12px] tabular-nums text-right" style={{ color: winRateColor(row.winRate) }}>
                {fmtPct(row.winRate * 100)}
              </td>
              <td className="py-2 px-3 font-mono text-[12px] tabular-nums text-right" style={{ color: row.roi >= 0 ? "var(--accent-green)" : "var(--loss-red)" }}>
                {row.roi >= 0 ? "+" : ""}{fmtPct(row.roi * 100)}
              </td>
              <td className="py-2 px-3 font-mono text-[12px] text-text-secondary tabular-nums text-right">
                {row.avgOdds != null ? row.avgOdds.toFixed(2) : "—"}
              </td>
              <td className="py-2 pl-3 pr-4 font-mono text-[12px] tabular-nums text-right" style={{ color: row.avgEdge == null ? "var(--text-muted)" : row.avgEdge > 0 ? "var(--accent-green)" : "var(--loss-red)" }}>
                {row.avgEdge == null ? "—" : `${row.avgEdge > 0 ? "+" : ""}${fmtPct(row.avgEdge * 100)}`}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

// ── Section 8: Rolling Performance ────────────────────────────────────────────

function RollingPerformance({ bets }: { bets: Bet[] }) {
  const { rollingData, overallWinRate } = useMemo(() => {
    const chrono = [...getSettled(bets)].sort(
      (a, b) =>
        new Date(a.kickoff ?? a.created_at).getTime() -
        new Date(b.kickoff ?? b.created_at).getTime()
    );

    const overall =
      chrono.length > 0
        ? (chrono.filter((b) => b.result === "Win").length / chrono.length) * 100
        : 50;

    const WINDOW = 10;
    if (chrono.length < WINDOW) return { rollingData: [] as RollingPoint[], overallWinRate: overall };

    const data: RollingPoint[] = chrono.slice(WINDOW - 1).map((_, i) => {
      const slice = chrono.slice(i, i + WINDOW);
      const wins = slice.filter((b) => b.result === "Win").length;
      const last = slice[slice.length - 1];
      return {
        label: new Date(last.kickoff ?? last.created_at).toLocaleDateString("en-US", {
          month: "short",
          day: "numeric",
        }),
        winRate: (wins / WINDOW) * 100,
      };
    });

    return { rollingData: data, overallWinRate: overall };
  }, [bets]);

  if (rollingData.length === 0) {
    return (
      <div className="p-4">
        <EmptyMsg text="Need at least 10 settled bets for rolling window chart" />
      </div>
    );
  }

  return (
    <div className="p-4">
      <div className="h-[175px]">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={rollingData} margin={{ top: 4, right: 8, left: -24, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="var(--border-subtle)" vertical={false} />
            <XAxis
              dataKey="label"
              tick={AXIS_TICK}
              axisLine={false}
              tickLine={false}
              interval="preserveStartEnd"
            />
            <YAxis
              tick={AXIS_TICK}
              axisLine={false}
              tickLine={false}
              tickFormatter={(v) => `${v}%`}
              domain={[0, 100]}
            />
            <Tooltip
              contentStyle={TOOLTIP_CONTENT_STYLE}
              formatter={(v: unknown) => [`${Number(v ?? 0).toFixed(1)}%`, "Win Rate"]}
            />
            <ReferenceLine
              y={overallWinRate}
              stroke="var(--accent-purple)"
              strokeDasharray="4 4"
              label={{
                value: `Overall ${overallWinRate.toFixed(1)}%`,
                fill: "var(--text-muted)",
                fontSize: 9,
                position: "insideTopRight",
              }}
            />
            <Line
              type="monotone"
              dataKey="winRate"
              stroke="var(--accent-green)"
              strokeWidth={1.5}
              dot={false}
              activeDot={{ r: 3, strokeWidth: 0, fill: "var(--accent-green)" }}
            />
          </LineChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

// ── Section 9: Edge Distribution ─────────────────────────────────────────────

function EdgeDistribution({ bets }: { bets: Bet[] }) {
  const thresholdStats = useMemo<EdgeThresholdStat[]>(() => {
    const THRESHOLDS = [0, 1, 2, 3, 5, 7, 10, 15];
    const settledWithEdge = getSettled(bets).filter((b) => b.edge != null);
    return THRESHOLDS.map((t) => {
      const eligible = settledWithEdge.filter((b) => (b.edge! * 100) >= t);
      const hits = eligible.filter((b) => b.result === "Win").length;
      return {
        label: `≥${t}%`,
        threshold: t,
        count: eligible.length,
        hitRate: eligible.length > 0 ? parseFloat(((hits / eligible.length) * 100).toFixed(1)) : null,
      };
    });
  }, [bets]);

  const hasData = thresholdStats.some((s) => s.count > 0);

  if (!hasData) {
    return <div className="p-4"><EmptyMsg text="No bets with edge data recorded" /></div>;
  }

  return (
    <div className="p-4 flex flex-col gap-3">
      <div className="h-[175px]">
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={thresholdStats} margin={{ top: 4, right: 40, left: -24, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="var(--border-subtle)" vertical={false} />
            <XAxis dataKey="label" tick={AXIS_TICK} axisLine={false} tickLine={false} />
            <YAxis yAxisId="left" tick={AXIS_TICK} axisLine={false} tickLine={false} />
            <YAxis
              yAxisId="right"
              orientation="right"
              tick={AXIS_TICK}
              axisLine={false}
              tickLine={false}
              tickFormatter={(v) => `${v}%`}
              domain={[0, 100]}
            />
            <Tooltip
              contentStyle={TOOLTIP_CONTENT_STYLE}
              formatter={(v, name) =>
                String(name) === "Hit Rate"
                  ? [`${Number(v ?? 0).toFixed(1)}%`, String(name)]
                  : [`${Number(v ?? 0)}`, String(name ?? "")]
              }
            />
            <Legend wrapperStyle={{ fontSize: 10, color: "var(--text-muted)" }} />
            <Bar
              yAxisId="left"
              dataKey="count"
              name="Bets"
              fill="var(--accent-purple)"
              fillOpacity={0.45}
              radius={[2, 2, 0, 0]}
              barSize={18}
            />
            <Line
              yAxisId="right"
              type="monotone"
              dataKey="hitRate"
              name="Hit Rate"
              stroke="var(--accent-green)"
              strokeWidth={2}
              dot={{ r: 3, fill: "var(--accent-green)", strokeWidth: 0 }}
              connectNulls={false}
            />
          </ComposedChart>
        </ResponsiveContainer>
      </div>
      <p className="text-[10px] text-text-muted leading-relaxed">
        Bars (left axis): bets above each edge threshold. Line (right axis): win rate at each threshold. The point where hit rate inflects upward is your effective minimum edge cutoff.
      </p>
    </div>
  );
}

// ── Main export ────────────────────────────────────────────────────────────────

export function AnalyticsClient({ bets }: { bets: Bet[] }) {
  const [dateRange, setDateRange] = useState<DateRange>("all");

  const filtered = useMemo(() => filterBetsByDate(bets, dateRange), [bets, dateRange]);

  const settledCount = getSettled(filtered).length;

  return (
    <div className="px-6 py-5 flex flex-col gap-5 min-h-0">
      {/* Header */}
      <div className="flex items-start justify-between">
        <div>
          <p className="text-[10px] text-text-muted uppercase tracking-[0.18em] font-medium">
            Analytics
          </p>
          <p className="text-[13px] text-text-secondary mt-1">
            {filtered.length} bets · {settledCount} settled
          </p>
        </div>
        <DateFilter value={dateRange} onChange={setDateRange} />
      </div>

      {/* Grid */}
      <div className="grid grid-cols-2 gap-4">
        <Panel className="col-span-2">
          <SectionTitle label="Source Performance" />
          <SourceTable bets={filtered} />
        </Panel>

        <Panel className="col-span-2">
          <SectionTitle label="Market Type Breakdown" />
          <MarketBreakdown bets={filtered} />
        </Panel>

        <Panel>
          <SectionTitle label="Edge Calibration" badge="insight module" />
          <EdgeCalibration bets={filtered} />
        </Panel>

        <Panel>
          <SectionTitle label="Confidence Calibration" />
          <ConfidenceCalibration bets={filtered} />
        </Panel>

        <Panel className="col-span-2">
          <SectionTitle label="Motivation Tag Analysis" />
          <MotivationChart bets={filtered} />
        </Panel>

        <Panel>
          <SectionTitle label="Venue Database" />
          <VenueTable bets={filtered} />
        </Panel>

        <Panel>
          <SectionTitle label="Book Comparison" />
          <BookComparison bets={filtered} />
        </Panel>

        <Panel className="col-span-2">
          <SectionTitle label="Rolling Performance — 10-bet window" />
          <RollingPerformance bets={filtered} />
        </Panel>

        <Panel className="col-span-2">
          <SectionTitle label="Edge Distribution" badge="insight module" />
          <EdgeDistribution bets={filtered} />
        </Panel>
      </div>
    </div>
  );
}
