"use client";

import { useState, useMemo, useRef } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Check, Download, Upload, Trash2, AlertTriangle } from "lucide-react";
import { createClient } from "@/utils/supabase/client";
import { cn } from "@/lib/cn";

// ── Types ─────────────────────────────────────────────────────────────────────

export interface SettingsClientProps {
  initialSettings: Record<string, string>;
}

interface SettingsData {
  starting_bankroll: string;
  current_bankroll: string;
  base_unit: string;
  max_units: string;
  min_edge_threshold: string;
  sharp_threshold: string;
  fair_threshold: string;
  default_odds_format: string;
  default_date_range: string;
}

// ── Defaults ──────────────────────────────────────────────────────────────────

const DEFAULTS: SettingsData = {
  starting_bankroll: "500",
  current_bankroll: "500",
  base_unit: "15",
  max_units: "1.0",
  min_edge_threshold: "3",
  sharp_threshold: "5",
  fair_threshold: "2",
  default_odds_format: "american",
  default_date_range: "all",
};

// ── CSV helpers ───────────────────────────────────────────────────────────────

function escapeCSV(val: unknown): string {
  if (val == null) return "";
  const str = String(val);
  if (str.includes(",") || str.includes('"') || str.includes("\n")) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function parseCSVLine(line: string): string[] {
  const result: string[] = [];
  let current = "";
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') { current += '"'; i++; }
      else { inQuotes = !inQuotes; }
    } else if (ch === "," && !inQuotes) {
      result.push(current); current = "";
    } else {
      current += ch;
    }
  }
  result.push(current);
  return result;
}

const BET_CSV_HEADERS = [
  "game", "kickoff", "tournament", "venue", "team_a", "team_b", "book",
  "market_type", "market_description", "side", "odds", "odds_american",
  "odds_decimal", "implied_probability", "model_probability", "edge",
  "confidence", "unit_size", "stake", "result", "payout", "net_pl",
  "source", "is_parlay", "parlay_legs", "motivation_tag", "notes",
] as const;

// ── Shared UI ─────────────────────────────────────────────────────────────────

const INPUT_CLS = "bg-bg-elevated border border-border rounded-sm px-3 py-1.5 text-[13px] text-text-primary font-mono focus:outline-none focus:border-accent-purple transition-colors placeholder:text-text-muted";

function SectionPanel({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="bg-bg-surface border border-border-subtle rounded-sm overflow-hidden">
      <div className="px-5 py-3 border-b border-border-subtle">
        <h2 className="text-[10px] text-text-muted uppercase tracking-[0.18em] font-medium">{title}</h2>
      </div>
      <div className="px-5 py-1">{children}</div>
    </div>
  );
}

function SettingRow({
  id,
  label,
  hint,
  saved,
  children,
}: {
  id?: string;
  label: string;
  hint?: string;
  saved?: boolean;
  children: React.ReactNode;
}) {
  return (
    <div className="flex items-center justify-between py-3.5 border-b border-border-subtle last:border-0 gap-8">
      <div className="flex flex-col gap-0.5 min-w-0">
        <label htmlFor={id} className="text-[13px] text-text-primary cursor-pointer leading-tight">
          {label}
        </label>
        {hint && <p className="text-[11px] text-text-muted leading-snug">{hint}</p>}
      </div>
      <div className="flex items-center gap-2 shrink-0">
        {children}
        <AnimatePresence>
          {saved && (
            <motion.span
              key="check"
              initial={{ opacity: 0, scale: 0.7 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.7 }}
              transition={{ duration: 0.15 }}
              style={{ color: "var(--accent-green)" }}
            >
              <Check size={12} strokeWidth={3} />
            </motion.span>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}

function DollarInput({ id, value, onChange }: { id: string; value: string; onChange: (v: string) => void }) {
  return (
    <div className="relative">
      <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-text-muted text-[12px] pointer-events-none">$</span>
      <input
        id={id}
        type="number"
        min={0}
        step="1"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className={cn(INPUT_CLS, "w-28 pl-6 text-right")}
      />
    </div>
  );
}

function PctInput({ id, value, onChange, step = "0.5" }: { id: string; value: string; onChange: (v: string) => void; step?: string }) {
  return (
    <div className="relative">
      <input
        id={id}
        type="number"
        min={0}
        step={step}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className={cn(INPUT_CLS, "w-20 pr-6 text-right")}
      />
      <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-text-muted text-[12px] pointer-events-none">%</span>
    </div>
  );
}

// ── Segmented control ─────────────────────────────────────────────────────────

function Segmented<T extends string>({
  options,
  value,
  onChange,
}: {
  options: { label: string; value: T }[];
  value: T;
  onChange: (v: T) => void;
}) {
  return (
    <div className="flex bg-bg-base border border-border rounded-sm overflow-hidden">
      {options.map((opt) => (
        <button
          key={opt.value}
          type="button"
          onClick={() => onChange(opt.value)}
          className={cn(
            "px-3 py-1.5 text-[11px] font-mono transition-colors",
            value === opt.value
              ? "bg-accent-purple text-white"
              : "text-text-muted hover:text-text-primary hover:bg-bg-elevated"
          )}
        >
          {opt.label}
        </button>
      ))}
    </div>
  );
}

// ── Main export ────────────────────────────────────────────────────────────────

export function SettingsClient({ initialSettings }: SettingsClientProps) {
  const supabase = useMemo(() => createClient(), []);
  const saveTimers = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [settings, setSettings] = useState<SettingsData>({
    ...DEFAULTS,
    ...initialSettings,
  });
  const [savedKeys, setSavedKeys] = useState<Set<string>>(new Set());

  const [exporting, setExporting] = useState(false);
  const [importing, setImporting] = useState(false);
  const [importMsg, setImportMsg] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  const [clearInput, setClearInput] = useState("");
  const [clearing, setClearing] = useState(false);
  const [clearError, setClearError] = useState<string | null>(null);

  // ── Save helpers ─────────────────────────────────────────────────────────────

  async function persistSetting(key: string, value: string) {
    const { error } = await supabase
      .from("settings")
      .upsert({ key, value }, { onConflict: "key" });

    if (!error) {
      setSavedKeys((prev) => new Set(Array.from(prev).concat(key)));
      setTimeout(() => {
        setSavedKeys((prev) => {
          const s = new Set(prev);
          s.delete(key);
          return s;
        });
      }, 2000);
    }
  }

  function debouncedUpdate(key: keyof SettingsData, value: string, delay = 600) {
    setSettings((prev) => ({ ...prev, [key]: value }));
    const existing = saveTimers.current.get(key);
    if (existing) clearTimeout(existing);
    const timer = setTimeout(() => persistSetting(key, value), delay);
    saveTimers.current.set(key, timer);
  }

  function immediateUpdate(key: keyof SettingsData, value: string) {
    setSettings((prev) => ({ ...prev, [key]: value }));
    persistSetting(key, value);
  }

  const s = (key: keyof SettingsData) => savedKeys.has(key);

  // ── CSV export ────────────────────────────────────────────────────────────────

  async function handleExport() {
    setExporting(true);
    try {
      const { data } = await supabase
        .from("bets")
        .select("*")
        .order("created_at");

      if (!data?.length) { setExporting(false); return; }

      const rows = data.map((b) =>
        BET_CSV_HEADERS.map((h) => escapeCSV(b[h as keyof typeof b])).join(",")
      );
      const csv = [BET_CSV_HEADERS.join(","), ...rows].join("\n");
      const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `betledger_${new Date().toISOString().split("T")[0]}.csv`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } finally {
      setExporting(false);
    }
  }

  // ── CSV import ────────────────────────────────────────────────────────────────

  async function handleImport(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;

    setImporting(true);
    setImportMsg(null);

    try {
      const text = await file.text();
      const rawLines = text.split("\n").filter((l) => l.trim());
      if (rawLines.length < 2) throw new Error("CSV has no data rows");

      const headers = parseCSVLine(rawLines[0]).map((h) => h.trim());
      const rows = rawLines.slice(1).map((line) => {
        const vals = parseCSVLine(line);
        return Object.fromEntries(headers.map((h, i) => [h, vals[i] ?? ""]));
      });

      const inserts = rows
        .filter((r) => r.game && r.side)
        .map((r) => ({
          game: r.game,
          kickoff: r.kickoff || null,
          tournament: r.tournament || null,
          venue: r.venue || null,
          team_a: r.team_a || null,
          team_b: r.team_b || null,
          book: r.book || null,
          market_type: r.market_type || null,
          market_description: r.market_description || r.side,
          side: r.side,
          odds: r.odds || "",
          odds_american: r.odds_american || null,
          odds_decimal: r.odds_decimal ? parseFloat(r.odds_decimal) : null,
          implied_probability: r.implied_probability ? parseFloat(r.implied_probability) : null,
          model_probability: r.model_probability ? parseFloat(r.model_probability) : null,
          edge: r.edge ? parseFloat(r.edge) : null,
          confidence: r.confidence || null,
          unit_size: r.unit_size ? parseFloat(r.unit_size) : 1,
          stake: r.stake ? parseFloat(r.stake) : 0,
          result: r.result || "Pending",
          payout: r.payout ? parseFloat(r.payout) : 0,
          net_pl: r.net_pl ? parseFloat(r.net_pl) : 0,
          source: r.source || null,
          is_parlay: r.is_parlay === "true",
          parlay_legs: r.parlay_legs || null,
          motivation_tag: r.motivation_tag || null,
          notes: r.notes || null,
          analysis: null,
        }));

      if (!inserts.length) throw new Error("No valid rows to import");

      const { error } = await supabase.from("bets").insert(inserts);
      if (error) throw error;

      setImportMsg({ type: "ok", text: `Imported ${inserts.length} bet${inserts.length !== 1 ? "s" : ""}` });
      setTimeout(() => setImportMsg(null), 5000);
    } catch (err) {
      setImportMsg({ type: "err", text: err instanceof Error ? err.message : "Import failed" });
    } finally {
      setImporting(false);
      if (e.target) e.target.value = "";
    }
  }

  // ── Clear all data ────────────────────────────────────────────────────────────

  async function handleClearAll() {
    if (clearInput !== "DELETE") return;
    setClearing(true);
    setClearError(null);

    try {
      const { error } = await supabase.from("bets").delete().neq("id", "00000000-0000-0000-0000-000000000000");
      if (error) throw error;

      // Reset current bankroll to starting bankroll
      await supabase
        .from("settings")
        .upsert({ key: "current_bankroll", value: settings.starting_bankroll }, { onConflict: "key" });

      setSettings((prev) => ({ ...prev, current_bankroll: prev.starting_bankroll }));
      setClearInput("");
    } catch (err) {
      setClearError(err instanceof Error ? err.message : "Failed to clear data");
    } finally {
      setClearing(false);
    }
  }

  // ── Render ────────────────────────────────────────────────────────────────────

  return (
    <div className="px-6 py-5 max-w-2xl flex flex-col gap-5">
      <p className="text-[10px] text-text-muted uppercase tracking-[0.18em] font-medium">Settings</p>

      {/* ── Section 1: Bankroll ── */}
      <SectionPanel title="Bankroll">
        <SettingRow
          id="starting_bankroll"
          label="Starting bankroll"
          hint="Reference for total P&L calculations"
          saved={s("starting_bankroll")}
        >
          <DollarInput
            id="starting_bankroll"
            value={settings.starting_bankroll}
            onChange={(v) => debouncedUpdate("starting_bankroll", v)}
          />
        </SettingRow>

        <SettingRow
          id="current_bankroll"
          label="Current bankroll"
          hint="Live balance — auto-updated on settle"
          saved={s("current_bankroll")}
        >
          <DollarInput
            id="current_bankroll"
            value={settings.current_bankroll}
            onChange={(v) => debouncedUpdate("current_bankroll", v)}
          />
        </SettingRow>

        <SettingRow
          id="base_unit"
          label="Base unit size"
          hint="1 unit = this dollar amount"
          saved={s("base_unit")}
        >
          <DollarInput
            id="base_unit"
            value={settings.base_unit}
            onChange={(v) => debouncedUpdate("base_unit", v)}
          />
        </SettingRow>

        <SettingRow
          id="max_units"
          label="Max units per bet"
          hint="Hard cap on unit size when entering a bet"
          saved={s("max_units")}
        >
          <div className="relative">
            <input
              id="max_units"
              type="number"
              min={0.25}
              max={10}
              step={0.25}
              value={settings.max_units}
              onChange={(e) => debouncedUpdate("max_units", e.target.value)}
              className={cn(INPUT_CLS, "w-20 text-right pr-5")}
            />
            <span className="absolute right-2 top-1/2 -translate-y-1/2 text-text-muted text-[11px] pointer-events-none">u</span>
          </div>
        </SettingRow>

        <SettingRow
          id="min_edge_threshold"
          label="Min edge threshold"
          hint="Minimum edge % to qualify as a value bet"
          saved={s("min_edge_threshold")}
        >
          <PctInput
            id="min_edge_threshold"
            value={settings.min_edge_threshold}
            onChange={(v) => debouncedUpdate("min_edge_threshold", v)}
            step="0.5"
          />
        </SettingRow>
      </SectionPanel>

      {/* ── Section 2: Model Settings ── */}
      <SectionPanel title="Model Settings">
        <SettingRow
          label="AI model"
          hint="Used for match predictions and bet analysis"
        >
          <span className="font-mono text-[12px] px-2.5 py-1.5 rounded-sm border border-border bg-bg-elevated text-accent-purple select-none">
            claude-sonnet-4-6
          </span>
        </SettingRow>

        <SettingRow
          id="sharp_threshold"
          label="Sharp badge threshold"
          hint="Edge % above this = SHARP badge on bets"
          saved={s("sharp_threshold")}
        >
          <PctInput
            id="sharp_threshold"
            value={settings.sharp_threshold}
            onChange={(v) => debouncedUpdate("sharp_threshold", v)}
          />
        </SettingRow>

        <SettingRow
          id="fair_threshold"
          label="Fair badge threshold"
          hint="Edge % above this (below Sharp) = FAIR badge"
          saved={s("fair_threshold")}
        >
          <PctInput
            id="fair_threshold"
            value={settings.fair_threshold}
            onChange={(v) => debouncedUpdate("fair_threshold", v)}
          />
        </SettingRow>
      </SectionPanel>

      {/* ── Section 3: Display ── */}
      <SectionPanel title="Display">
        <SettingRow
          label="Default odds format"
          hint="How odds are displayed across the app"
          saved={s("default_odds_format")}
        >
          <Segmented
            options={[
              { label: "American", value: "american" },
              { label: "Decimal", value: "decimal" },
              { label: "Prob %", value: "probability" },
            ]}
            value={settings.default_odds_format as "american" | "decimal" | "probability"}
            onChange={(v) => immediateUpdate("default_odds_format", v)}
          />
        </SettingRow>

        <SettingRow
          label="Default date range"
          hint="Pre-selected range on the Analytics page"
          saved={s("default_date_range")}
        >
          <Segmented
            options={[
              { label: "7D", value: "7D" },
              { label: "30D", value: "30D" },
              { label: "All", value: "all" },
            ]}
            value={settings.default_date_range as "7D" | "30D" | "all"}
            onChange={(v) => immediateUpdate("default_date_range", v)}
          />
        </SettingRow>
      </SectionPanel>

      {/* ── Section 4: Data ── */}
      <SectionPanel title="Data">
        {/* Export */}
        <SettingRow label="Export bets" hint="Download all bets as CSV">
          <button
            type="button"
            onClick={handleExport}
            disabled={exporting}
            className={cn(
              "flex items-center gap-1.5 px-3 py-1.5 text-[12px] rounded-sm border transition-colors",
              exporting
                ? "border-border text-text-muted cursor-not-allowed"
                : "border-border text-text-secondary hover:border-accent-purple hover:text-accent-purple"
            )}
          >
            <Download size={12} />
            {exporting ? "Exporting…" : "Export CSV"}
          </button>
        </SettingRow>

        {/* Import */}
        <SettingRow label="Import bets" hint="Add bets from a CSV file (non-destructive)">
          <div className="flex flex-col items-end gap-1.5">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={importing}
              className={cn(
                "flex items-center gap-1.5 px-3 py-1.5 text-[12px] rounded-sm border transition-colors",
                importing
                  ? "border-border text-text-muted cursor-not-allowed"
                  : "border-border text-text-secondary hover:border-accent-purple hover:text-accent-purple"
              )}
            >
              <Upload size={12} />
              {importing ? "Importing…" : "Import CSV"}
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept=".csv"
              className="hidden"
              onChange={handleImport}
            />
            <AnimatePresence>
              {importMsg && (
                <motion.span
                  initial={{ opacity: 0, y: -4 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.15 }}
                  className={cn(
                    "text-[11px] font-mono",
                    importMsg.type === "ok" ? "text-accent-green" : "text-loss-red"
                  )}
                >
                  {importMsg.text}
                </motion.span>
              )}
            </AnimatePresence>
          </div>
        </SettingRow>
      </SectionPanel>

      {/* ── Danger Zone ── */}
      <div className="border border-loss-red/25 rounded-sm overflow-hidden">
        <div className="px-5 py-3 border-b border-loss-red/20 bg-loss-red/5">
          <div className="flex items-center gap-2">
            <AlertTriangle size={12} className="text-loss-red/70" />
            <h2 className="text-[10px] text-loss-red/70 uppercase tracking-[0.18em] font-medium">Danger Zone</h2>
          </div>
        </div>

        <div className="px-5 py-4 flex flex-col gap-4">
          <div>
            <p className="text-[13px] text-text-primary">Clear all bet data</p>
            <p className="text-[11px] text-text-muted mt-0.5 leading-relaxed">
              Permanently deletes every bet record and resets the current bankroll to the starting bankroll.
              Research notes are not affected. This cannot be undone.
            </p>
          </div>

          <div className="flex items-center gap-3">
            <input
              type="text"
              value={clearInput}
              onChange={(e) => setClearInput(e.target.value)}
              placeholder='Type "DELETE" to confirm'
              className="flex-1 bg-bg-elevated border border-border rounded-sm px-3 py-2 text-[13px] font-mono text-text-primary focus:outline-none focus:border-loss-red/50 placeholder:text-text-muted transition-colors"
            />
            <button
              type="button"
              onClick={handleClearAll}
              disabled={clearInput !== "DELETE" || clearing}
              className={cn(
                "flex items-center gap-2 px-4 py-2 text-[12px] font-medium rounded-sm border transition-colors whitespace-nowrap",
                clearInput === "DELETE" && !clearing
                  ? "bg-loss-red text-white border-loss-red hover:bg-loss-red/90"
                  : "border-border text-text-muted cursor-not-allowed bg-bg-elevated"
              )}
            >
              <Trash2 size={12} />
              {clearing ? "Clearing…" : "Clear All Data"}
            </button>
          </div>

          {clearError && (
            <p className="text-[11px] text-loss-red font-mono">{clearError}</p>
          )}
        </div>
      </div>
    </div>
  );
}
