"use client";

import { useState, useEffect, useMemo } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { X, Minus, Plus, ChevronDown, Zap } from "lucide-react";
import { cn } from "@/lib/cn";
import { EdgeBadge } from "@/components/ui/EdgeBadge";
import { saveBet } from "@/lib/api";
import { useMediaQuery } from "@/hooks/useMediaQuery";
import { toast } from "@/hooks/useToast";
import type { Bet, BetInsert, Book, MarketType, Confidence, BetSource, MotivationTag } from "@/lib/types";

// ── Pre-fill interface (from Predictor page) ──────────────────────────────────

export interface BetEntryPreFill {
  homeTeam?: string;
  awayTeam?: string;
  game?: string;
  side?: string;
  odds?: string;
  marketType?: MarketType;
  modelProbability?: number; // fraction 0–1
  edge?: number;             // fraction 0–1
  confidence?: Confidence;
}

export interface BetEntryFormProps {
  open: boolean;
  onClose: () => void;
  preFill?: BetEntryPreFill;
  baseUnit?: number;
  onSuccess?: (bet: Bet) => void;
}

// ── Odds utilities ─────────────────────────────────────────────────────────────

interface OddsResult {
  american: number;
  decimal: number;
  impliedPct: number;
  implied: number; // fraction
}

function parseOdds(raw: string): OddsResult | null {
  const s = raw.trim();
  if (!s) return null;

  // Percentage: "62%" or "52.5%"
  if (s.endsWith("%")) {
    const pct = parseFloat(s);
    if (isNaN(pct) || pct <= 0 || pct >= 100) return null;
    const dec = 100 / pct;
    const am = dec >= 2 ? (dec - 1) * 100 : -(100 / (dec - 1));
    return { american: Math.round(am), decimal: parseFloat(dec.toFixed(4)), impliedPct: parseFloat(pct.toFixed(2)), implied: pct / 100 };
  }

  // American with explicit sign: "+120" or "-165"
  if (/^[+-]\d+$/.test(s)) {
    const am = parseInt(s, 10);
    if (isNaN(am) || am === 0) return null;
    const dec = am > 0 ? am / 100 + 1 : 100 / Math.abs(am) + 1;
    const imp = 1 / dec;
    return { american: am, decimal: parseFloat(dec.toFixed(4)), impliedPct: parseFloat((imp * 100).toFixed(2)), implied: parseFloat(imp.toFixed(6)) };
  }

  // Decimal: "1.91" or "2.50"
  if (s.includes(".")) {
    const dec = parseFloat(s);
    if (isNaN(dec) || dec <= 1.01) return null;
    const am = dec >= 2 ? (dec - 1) * 100 : -(100 / (dec - 1));
    const imp = 1 / dec;
    return { american: Math.round(am), decimal: dec, impliedPct: parseFloat((imp * 100).toFixed(2)), implied: parseFloat(imp.toFixed(6)) };
  }

  // Bare integer ≥ 100: treat as positive American (e.g., "120" → +120)
  const n = parseInt(s, 10);
  if (!isNaN(n) && n >= 100) {
    const dec = n / 100 + 1;
    const imp = 1 / dec;
    return { american: n, decimal: parseFloat(dec.toFixed(4)), impliedPct: parseFloat((imp * 100).toFixed(2)), implied: parseFloat(imp.toFixed(6)) };
  }

  return null;
}

function fmtAmerican(n: number): string {
  return n > 0 ? `+${n}` : String(n);
}

// ── Internal helpers ──────────────────────────────────────────────────────────

const INPUT = "w-full bg-bg-elevated border border-border rounded-sm px-3 py-2 text-[13px] text-text-primary font-mono focus:outline-none focus:border-accent-purple transition-colors placeholder:text-text-muted placeholder:font-sans";
const SELECT = cn(INPUT, "appearance-none cursor-pointer font-sans pr-8");

interface FieldProps { label: string; required?: boolean; children: React.ReactNode }
function Field({ label, required, children }: FieldProps) {
  return (
    <div className="flex flex-col gap-1.5">
      <label className="text-[10px] text-text-muted uppercase tracking-[0.12em]">
        {label}{required && <span className="text-loss-red ml-0.5">*</span>}
      </label>
      {children}
    </div>
  );
}

function SectionLabel({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex items-center gap-3 mt-1 mb-0.5">
      <span className="text-[9px] text-text-muted uppercase tracking-[0.18em] shrink-0">{children}</span>
      <div className="flex-1 h-px bg-border-subtle" />
    </div>
  );
}

function SelectWrap({ value, onChange, children, className }: { value: string; onChange: (v: string) => void; children: React.ReactNode; className?: string }) {
  return (
    <div className="relative">
      <select value={value} onChange={(e) => onChange(e.target.value)} className={cn(SELECT, className)}>
        {children}
      </select>
      <ChevronDown size={12} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-text-muted pointer-events-none" />
    </div>
  );
}

// ── Form state ────────────────────────────────────────────────────────────────

interface FormState {
  game: string;
  kickoff: string;
  venue: string;
  book: string;
  marketType: string;
  marketDescription: string;
  side: string;
  oddsInput: string;
  modelProbInput: string;
  confidence: string;
  unitSize: number;
  source: string;
  isParlay: boolean;
  parlayLegs: string;
  motivationTag: string;
  notes: string;
}

const DEFAULTS: FormState = {
  game: "", kickoff: "", venue: "", book: "",
  marketType: "", marketDescription: "", side: "",
  oddsInput: "", modelProbInput: "", confidence: "",
  unitSize: 1.0, source: "", isParlay: false,
  parlayLegs: "", motivationTag: "", notes: "",
};

// ── Main component ─────────────────────────────────────────────────────────────

export function BetEntryForm({ open, onClose, preFill, baseUnit = 15, onSuccess }: BetEntryFormProps) {
  const isMobile = useMediaQuery("(max-width: 639px)");
  const [form, setForm] = useState<FormState>({ ...DEFAULTS });
  const [recentGames, setRecentGames] = useState<string[]>([]);
  const [showGameDropdown, setShowGameDropdown] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const set = <K extends keyof FormState>(k: K, v: FormState[K]) =>
    setForm((f) => ({ ...f, [k]: v }));

  // Reset / pre-fill when opened
  useEffect(() => {
    if (!open) return;
    setError(null);
    setSubmitting(false);
    setShowGameDropdown(false);

    if (preFill) {
      const game =
        preFill.homeTeam && preFill.awayTeam
          ? `${preFill.homeTeam} vs ${preFill.awayTeam}`
          : preFill.game ?? "";

      setForm({
        ...DEFAULTS,
        game,
        side: preFill.side ?? "",
        oddsInput: preFill.odds ?? "",
        marketType: preFill.marketType ?? "",
        modelProbInput:
          preFill.modelProbability != null
            ? (preFill.modelProbability * 100).toFixed(1)
            : "",
        confidence: preFill.confidence ?? "",
      });
    } else {
      setForm({ ...DEFAULTS });
    }
  }, [open, preFill]);

  // Fetch recent games for autocomplete
  useEffect(() => {
    if (!open) return;
    fetch("/api/bets?limit=50")
      .then((r) => r.json())
      .then((bets: Bet[]) => {
        if (!Array.isArray(bets)) return;
        const unique = Array.from(new Set(bets.map((b) => b.game))).slice(0, 20);
        setRecentGames(unique);
      })
      .catch(() => {});
  }, [open]);

  // Derived odds state
  const oddsData = useMemo(() => parseOdds(form.oddsInput), [form.oddsInput]);
  const modelProb = form.modelProbInput ? parseFloat(form.modelProbInput) / 100 : null;
  const impliedProb = oddsData?.implied ?? null;
  const edge = modelProb != null && impliedProb != null ? modelProb - impliedProb : null;
  const stake = parseFloat((form.unitSize * baseUnit).toFixed(2));
  const estimatedPayout = oddsData?.decimal != null ? parseFloat((stake * oddsData.decimal).toFixed(2)) : null;
  const estPL = estimatedPayout != null ? parseFloat((estimatedPayout - stake).toFixed(2)) : null;

  // Autocomplete filter
  const gameMatches = recentGames.filter(
    (g) =>
      form.game.length >= 2 &&
      g.toLowerCase().includes(form.game.toLowerCase()) &&
      g !== form.game
  );

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (!form.game.trim()) { setError("Game is required"); return; }
    if (!form.marketDescription.trim()) { setError("Market description is required"); return; }
    if (!form.side.trim()) { setError("Side is required"); return; }
    if (!form.oddsInput.trim()) { setError("Odds are required"); return; }
    if (!oddsData) { setError("Invalid odds format — try: +120, 2.00, or 62%"); return; }

    setSubmitting(true);
    try {
      const betInsert: BetInsert = {
        game: form.game.trim(),
        kickoff: form.kickoff || null,
        tournament: null,
        team_a: null,
        team_b: null,
        venue: form.venue.trim() || null,
        book: (form.book as Book) || null,
        market_type: (form.marketType as MarketType) || null,
        market_description: form.marketDescription.trim(),
        side: form.side.trim(),
        odds: form.oddsInput.trim(),
        odds_american: fmtAmerican(oddsData.american),
        odds_decimal: oddsData.decimal,
        implied_probability: oddsData.implied,
        model_probability: modelProb,
        edge: edge,
        confidence: (form.confidence as Confidence) || null,
        unit_size: form.unitSize,
        stake,
        result: "Pending",
        payout: 0,
        net_pl: 0,
        source: (form.source as BetSource) || null,
        is_parlay: form.isParlay,
        parlay_legs: form.isParlay ? form.parlayLegs.trim() || null : null,
        motivation_tag: (form.motivationTag as MotivationTag) || null,
        notes: form.notes.trim() || null,
        analysis: null,
      };

      const saved = await saveBet({ bet: betInsert });
      onSuccess?.(saved);
      toast({ type: "success", title: "Bet saved", description: `${betInsert.game} · $${betInsert.stake.toFixed(2)}` });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save bet");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AnimatePresence>
      {open && (
        <>
          {/* Backdrop */}
          <motion.div
            key="backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.15 }}
            className="fixed inset-0 z-40 bg-black/60"
            onClick={onClose}
          />

          {/* Drawer — right panel on desktop, bottom sheet on mobile */}
          <motion.div
            key="drawer"
            initial={isMobile ? { y: "100%" } : { x: "100%" }}
            animate={isMobile ? { y: 0 } : { x: 0 }}
            exit={isMobile ? { y: "100%" } : { x: "100%" }}
            transition={{ type: "spring", damping: 30, stiffness: 280 }}
            className={cn(
              "fixed z-50 flex flex-col bg-bg-surface shadow-2xl",
              isMobile
                ? "bottom-0 left-0 right-0 h-[92dvh] rounded-t-xl border-t border-border"
                : "right-0 top-0 h-full w-[500px] border-l border-border"
            )}
          >
            {/* Header */}
            <div className="flex items-center justify-between px-5 py-4 border-b border-border shrink-0">
              <div>
                <h2 className="text-sm font-medium text-text-primary">Add Bet</h2>
                {preFill && (
                  <div className="flex items-center gap-1.5 mt-0.5">
                    <Zap size={10} className="text-accent-purple" />
                    <p className="text-[10px] text-accent-purple">Pre-filled from Predictor</p>
                  </div>
                )}
              </div>
              <button
                onClick={onClose}
                className="p-1.5 text-text-muted hover:text-text-primary rounded-sm hover:bg-bg-elevated transition-colors"
              >
                <X size={15} />
              </button>
            </div>

            {/* Scrollable form body */}
            <form id="bet-entry-form" onSubmit={handleSubmit} className="flex-1 overflow-y-auto px-5 py-4 flex flex-col gap-4">
              {/* ── Game Info ── */}
              <SectionLabel>Game Info</SectionLabel>

              <Field label="Game" required>
                <div className="relative">
                  <input
                    value={form.game}
                    onChange={(e) => set("game", e.target.value)}
                    onFocus={() => setShowGameDropdown(true)}
                    onBlur={() => setTimeout(() => setShowGameDropdown(false), 180)}
                    placeholder="e.g. Man United vs Arsenal"
                    className={INPUT}
                  />
                  {showGameDropdown && gameMatches.length > 0 && (
                    <div className="absolute top-full left-0 right-0 z-10 mt-1 bg-bg-elevated border border-border rounded-sm shadow-lg max-h-48 overflow-y-auto">
                      {gameMatches.map((g) => (
                        <button
                          key={g}
                          type="button"
                          onMouseDown={() => { set("game", g); setShowGameDropdown(false); }}
                          className="block w-full px-3 py-2 text-left text-[12px] text-text-secondary hover:bg-bg-surface hover:text-text-primary transition-colors"
                        >
                          {g}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </Field>

              <div className="grid grid-cols-2 gap-3">
                <Field label="Kickoff">
                  <input
                    type="datetime-local"
                    value={form.kickoff}
                    onChange={(e) => set("kickoff", e.target.value)}
                    className={cn(INPUT, "color-scheme-dark")}
                  />
                </Field>
                <Field label="Venue">
                  <input
                    value={form.venue}
                    onChange={(e) => set("venue", e.target.value)}
                    placeholder="Stadium name"
                    className={INPUT}
                  />
                </Field>
              </div>

              {/* ── Market ── */}
              <SectionLabel>Market</SectionLabel>

              <div className="grid grid-cols-2 gap-3">
                <Field label="Book">
                  <SelectWrap value={form.book} onChange={(v) => set("book", v)}>
                    <option value="">Select book</option>
                    <option value="Kalshi">Kalshi</option>
                    <option value="Fliff">Fliff</option>
                    <option value="FanDuel">FanDuel</option>
                    <option value="Other">Other</option>
                  </SelectWrap>
                </Field>
                <Field label="Market Type">
                  <SelectWrap value={form.marketType} onChange={(v) => set("marketType", v)}>
                    <option value="">Select type</option>
                    <option value="Moneyline">Moneyline</option>
                    <option value="Total Goals">Total Goals</option>
                    <option value="Spread">Spread</option>
                    <option value="BTTS">BTTS</option>
                    <option value="Corners">Corners</option>
                    <option value="Cards">Cards</option>
                    <option value="HT/FT">HT/FT</option>
                    <option value="Player Prop">Player Prop</option>
                    <option value="Parlay">Parlay</option>
                    <option value="Other">Other</option>
                  </SelectWrap>
                </Field>
              </div>

              <Field label="Market Description" required>
                <input
                  value={form.marketDescription}
                  onChange={(e) => set("marketDescription", e.target.value)}
                  placeholder="e.g. Over 2.5 goals, Both teams to score"
                  className={INPUT}
                />
              </Field>

              <Field label="Side" required>
                <input
                  value={form.side}
                  onChange={(e) => set("side", e.target.value)}
                  placeholder="e.g. Over, Yes, Man United ML"
                  className={INPUT}
                />
              </Field>

              {/* ── Odds & Edge ── */}
              <SectionLabel>Odds &amp; Edge</SectionLabel>

              <Field label="Odds" required>
                <input
                  value={form.oddsInput}
                  onChange={(e) => set("oddsInput", e.target.value)}
                  placeholder="Enter American (+120), Decimal (2.00), or Percent (62%)"
                  className={INPUT}
                />

                <AnimatePresence>
                  {oddsData && (
                    <motion.div
                      initial={{ opacity: 0, y: -4 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0 }}
                      transition={{ duration: 0.14 }}
                      className="flex items-center gap-0 mt-1 rounded-sm border border-border-subtle overflow-hidden"
                    >
                      {[
                        { label: "US", value: fmtAmerican(oddsData.american) },
                        { label: "DEC", value: oddsData.decimal.toFixed(3) },
                        { label: "IMP", value: `${oddsData.impliedPct.toFixed(2)}%`, color: "var(--text-secondary)" },
                      ].map((item, i) => (
                        <div
                          key={item.label}
                          className={cn(
                            "flex-1 flex flex-col gap-0.5 px-3 py-2 bg-bg-base",
                            i > 0 && "border-l border-border-subtle"
                          )}
                        >
                          <span className="text-[9px] text-text-muted uppercase tracking-wider">{item.label}</span>
                          <span className="font-mono text-[12px] text-text-primary" style={item.color ? { color: item.color } : {}}>
                            {item.value}
                          </span>
                        </div>
                      ))}
                      {edge != null && (
                        <div className="flex flex-col gap-0.5 px-3 py-2 bg-bg-base border-l border-border-subtle">
                          <span className="text-[9px] text-text-muted uppercase tracking-wider">Edge</span>
                          <EdgeBadge edge={edge * 100} />
                        </div>
                      )}
                    </motion.div>
                  )}
                </AnimatePresence>
              </Field>

              <div className="grid grid-cols-2 gap-3">
                <Field label="Model Probability (%)">
                  <input
                    type="number"
                    step="0.1"
                    min={0}
                    max={100}
                    value={form.modelProbInput}
                    onChange={(e) => set("modelProbInput", e.target.value)}
                    placeholder="e.g. 58.5"
                    className={INPUT}
                  />
                </Field>
                <Field label="Edge (auto-calculated)">
                  <div className="flex items-center h-[37px] px-3 rounded-sm bg-bg-base border border-border-subtle">
                    {edge != null ? (
                      <div className="flex items-center gap-2">
                        <EdgeBadge edge={edge * 100} />
                        <span className="font-mono text-[11px] text-text-muted">
                          {modelProb != null ? `${(modelProb * 100).toFixed(1)}%` : "—"} −{" "}
                          {impliedProb != null ? `${(impliedProb * 100).toFixed(1)}%` : "—"}
                        </span>
                      </div>
                    ) : (
                      <span className="text-[12px] text-text-muted font-mono">enter odds + model %</span>
                    )}
                  </div>
                </Field>
              </div>

              {/* ── Position ── */}
              <SectionLabel>Position</SectionLabel>

              <div className="grid grid-cols-2 gap-3">
                <Field label="Confidence">
                  <SelectWrap value={form.confidence} onChange={(v) => set("confidence", v)}>
                    <option value="">Select confidence</option>
                    <option value="High">High</option>
                    <option value="Medium-High">Medium-High</option>
                    <option value="Medium">Medium</option>
                    <option value="Low-Medium">Low-Medium</option>
                    <option value="Low">Low</option>
                  </SelectWrap>
                </Field>

                <Field label={`Unit size (×$${baseUnit})`}>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => set("unitSize", Math.max(0.25, parseFloat((form.unitSize - 0.25).toFixed(2))))}
                      className="w-8 h-9 shrink-0 rounded-sm bg-bg-elevated border border-border flex items-center justify-center hover:border-accent-purple text-text-muted hover:text-text-primary transition-colors"
                    >
                      <Minus size={12} />
                    </button>
                    <span className="flex-1 text-center font-mono text-[13px] text-text-primary tabular-nums">
                      {form.unitSize.toFixed(2)}u
                    </span>
                    <button
                      type="button"
                      onClick={() => set("unitSize", parseFloat((form.unitSize + 0.25).toFixed(2)))}
                      className="w-8 h-9 shrink-0 rounded-sm bg-bg-elevated border border-border flex items-center justify-center hover:border-accent-purple text-text-muted hover:text-text-primary transition-colors"
                    >
                      <Plus size={12} />
                    </button>
                  </div>
                </Field>
              </div>

              {/* Stake / Payout summary */}
              <div className="grid grid-cols-3 rounded-sm border border-border-subtle overflow-hidden">
                {[
                  { label: "Stake", value: `$${stake.toFixed(2)}`, color: "var(--text-primary)" },
                  {
                    label: "Est. Payout",
                    value: estimatedPayout != null ? `$${estimatedPayout.toFixed(2)}` : "—",
                    color: estimatedPayout != null ? "var(--accent-green)" : "var(--text-muted)",
                  },
                  {
                    label: "Est. P&L",
                    value: estPL != null ? `${estPL >= 0 ? "+" : ""}$${Math.abs(estPL).toFixed(2)}` : "—",
                    color: estPL == null ? "var(--text-muted)" : estPL >= 0 ? "var(--accent-green)" : "var(--loss-red)",
                  },
                ].map((item, i) => (
                  <div key={item.label} className={cn("flex flex-col gap-0.5 px-3 py-2.5 bg-bg-base", i > 0 && "border-l border-border-subtle")}>
                    <span className="text-[9px] text-text-muted uppercase tracking-wider">{item.label}</span>
                    <span className="font-mono text-[13px] tabular-nums" style={{ color: item.color }}>
                      {item.value}
                    </span>
                  </div>
                ))}
              </div>

              {/* ── Classification ── */}
              <SectionLabel>Classification</SectionLabel>

              <div className="grid grid-cols-2 gap-3">
                <Field label="Source">
                  <SelectWrap value={form.source} onChange={(v) => set("source", v)}>
                    <option value="">Select source</option>
                    <option value="Claude">Claude</option>
                    <option value="Self">Self</option>
                    <option value="Model">Model</option>
                    <option value="Claude Modified">Claude Modified</option>
                    <option value="Other">Other</option>
                  </SelectWrap>
                </Field>

                <Field label="Motivation Tag">
                  <SelectWrap value={form.motivationTag} onChange={(v) => set("motivationTag", v)}>
                    <option value="">Select tag</option>
                    <option value="Must Win">Must Win</option>
                    <option value="Draw OK">Draw OK</option>
                    <option value="Dead Rubber">Dead Rubber</option>
                    <option value="Neutral">Neutral</option>
                  </SelectWrap>
                </Field>
              </div>

              {/* Parlay toggle */}
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => set("isParlay", !form.isParlay)}
                  className={cn(
                    "relative w-9 h-5 rounded-full transition-colors duration-150 shrink-0",
                    form.isParlay ? "bg-accent-purple" : "bg-border"
                  )}
                >
                  <span
                    className={cn(
                      "absolute top-0.5 w-4 h-4 rounded-full bg-white transition-transform duration-150",
                      form.isParlay ? "translate-x-4" : "translate-x-0.5"
                    )}
                  />
                </button>
                <span className="text-[12px] text-text-secondary">Is Parlay</span>
              </div>

              <AnimatePresence>
                {form.isParlay && (
                  <motion.div
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: "auto", opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    transition={{ duration: 0.16 }}
                    className="overflow-hidden"
                  >
                    <Field label="Parlay Legs">
                      <input
                        value={form.parlayLegs}
                        onChange={(e) => set("parlayLegs", e.target.value)}
                        placeholder="e.g. Man United ML + Over 2.5"
                        className={INPUT}
                      />
                    </Field>
                  </motion.div>
                )}
              </AnimatePresence>

              <Field label="Notes">
                <textarea
                  value={form.notes}
                  onChange={(e) => set("notes", e.target.value)}
                  placeholder="Optional research notes, reasoning, key stats..."
                  rows={3}
                  className={cn(INPUT, "resize-none")}
                />
              </Field>

              {/* Spacer so last field doesn't hide under footer */}
              <div className="h-2" />
            </form>

            {/* Footer */}
            <div className="border-t border-border px-5 py-4 flex flex-col gap-2 shrink-0">
              {error && (
                <div className="flex items-center gap-2 px-3 py-2 rounded-sm bg-loss-red/10 border border-loss-red/30">
                  <span className="text-loss-red text-[10px] font-mono">{error}</span>
                </div>
              )}

              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="flex-1 py-2.5 text-[12px] text-text-muted border border-border rounded-sm hover:border-text-muted hover:text-text-secondary transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  form="bet-entry-form"
                  disabled={submitting}
                  className={cn(
                    "flex-[2] py-2.5 text-[12px] font-medium rounded-sm transition-colors",
                    submitting
                      ? "bg-accent-purple/40 text-text-muted cursor-not-allowed"
                      : "bg-accent-purple text-white hover:bg-accent-purple/90"
                  )}
                >
                  {submitting ? "Saving..." : "Save Bet"}
                </button>
              </div>
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}
