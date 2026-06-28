"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useRouter } from "next/navigation";
import { X, Plus, ChevronRight, ChevronLeft, Check, Loader2, Zap } from "lucide-react";
import { toast } from "@/hooks/useToast";
import { cn } from "@/lib/cn";
import type { Book, MarketType, Confidence, BetInsert } from "@/lib/types";

// ── Constants ─────────────────────────────────────────────────────────────────

const MARKET_GRID: { label: string; value: MarketType }[] = [
  { label: "ML",          value: "Moneyline"   },
  { label: "Spread",      value: "Spread"      },
  { label: "Total Goals", value: "Total Goals" },
  { label: "BTTS",        value: "BTTS"        },
  { label: "Corners",     value: "Corners"     },
  { label: "Cards",       value: "Cards"       },
  { label: "Fouls",       value: "Other"       },
  { label: "HT/FT",       value: "HT/FT"       },
  { label: "Player Prop", value: "Player Prop" },
];

const BOOKS: { label: string; value: Book }[] = [
  { label: "KALSHI",   value: "Kalshi"  },
  { label: "FLIFF",    value: "Fliff"   },
  { label: "FanDuel",  value: "FanDuel" },
  { label: "OTHER",    value: "Other"   },
];

const CONFIDENCES: { label: string; value: Confidence; short: string }[] = [
  { label: "HIGH",     value: "High",        short: "HIGH" },
  { label: "MED-HIGH", value: "Medium-High", short: "MH"   },
  { label: "MED",      value: "Medium",      short: "MED"  },
  { label: "LOW-MED",  value: "Low-Medium",  short: "LM"   },
  { label: "LOW",      value: "Low",         short: "LOW"  },
];

const UNIT_SIZES: number[] = [0.25, 0.5, 0.75, 1.0];
const BASE_UNIT = 15; // $15 per 1 unit

// ── Helpers ───────────────────────────────────────────────────────────────────

function parseOdds(raw: string): { decimal: number | null; implied: number | null; american: string } {
  const s = raw.trim();
  if (!s) return { decimal: null, implied: null, american: "" };

  // Implied % e.g. "52%"
  if (/^\d+(\.\d+)?%$/.test(s)) {
    const pct = parseFloat(s) / 100;
    if (pct > 0 && pct < 1) {
      const d = 1 / pct;
      const am = d >= 2 ? `+${Math.round((d - 1) * 100)}` : `${Math.round(-100 / (d - 1))}`;
      return { decimal: d, implied: pct, american: am };
    }
  }

  // Decimal e.g. "1.91"
  if (/^\d+\.\d+$/.test(s) && parseFloat(s) < 100) {
    const d = parseFloat(s);
    if (d > 1) {
      const am = d >= 2 ? `+${Math.round((d - 1) * 100)}` : `${Math.round(-100 / (d - 1))}`;
      return { decimal: d, implied: 1 / d, american: am };
    }
  }

  // American e.g. "-110" or "+250"
  const n = parseFloat(s.replace(/\s/g, ""));
  if (!isNaN(n) && Math.abs(n) >= 100) {
    const d = n > 0 ? n / 100 + 1 : 100 / Math.abs(n) + 1;
    return { decimal: d, implied: 1 / d, american: s };
  }

  return { decimal: null, implied: null, american: s };
}

// ── Types ─────────────────────────────────────────────────────────────────────

interface FixtureSuggestion {
  id: number;
  label: string;
  kickoff: string;
  tournament: string;
  team_a: string;
  team_b: string;
}

interface KalshiChip {
  ticker: string;
  label: string;
  impliedProb: number;
  americanOdds: string;
}

type WizardForm = {
  game: string;
  market_type: MarketType | "";
  side: string;
  odds: string;
  book: Book | "";
  confidence: Confidence | "";
  unit_size: number;
  kickoff: string;
  tournament: string;
  team_a: string;
  team_b: string;
};

const EMPTY: WizardForm = {
  game: "", market_type: "", side: "", odds: "",
  book: "", confidence: "", unit_size: 1,
  kickoff: "", tournament: "", team_a: "", team_b: "",
};

// ── Step indicator ────────────────────────────────────────────────────────────

function StepPips({ current }: { current: number }) {
  return (
    <div className="flex items-center gap-1.5">
      {[1, 2, 3].map((s) => (
        <div
          key={s}
          className={cn(
            "h-[3px] rounded-full transition-all duration-200",
            s < current ? "w-6 bg-accent-green" :
            s === current ? "w-6 bg-accent-green" :
            "w-2 bg-border",
          )}
        />
      ))}
    </div>
  );
}

// ── Main component ────────────────────────────────────────────────────────────

export function AddBetDrawer() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [form, setForm] = useState<WizardForm>(EMPTY);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [suggestions, setSuggestions] = useState<FixtureSuggestion[]>([]);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [loadingSuggestions, setLoadingSuggestions] = useState(false);
  const suggestionsRef = useRef<HTMLDivElement>(null);

  const [kalshiChips, setKalshiChips] = useState<KalshiChip[]>([]);
  const [loadingKalshi, setLoadingKalshi] = useState(false);

  // External open events
  useEffect(() => {
    const handler = () => { setOpen(true); setStep(1); };
    window.addEventListener("open-add-bet", handler);
    return () => window.removeEventListener("open-add-bet", handler);
  }, []);

  // Pre-fill from picks engine
  useEffect(() => {
    const handler = (e: Event) => {
      const detail = (e as CustomEvent<Partial<WizardForm>>).detail;
      if (!detail) return;
      setForm((f) => ({ ...f, ...detail }));
      setStep(detail.side ? 3 : detail.game ? 2 : 1);
      setOpen(true);
    };
    window.addEventListener("open-add-bet-prefill", handler);
    return () => window.removeEventListener("open-add-bet-prefill", handler);
  }, []);

  const fetchSuggestions = useCallback(async (query: string) => {
    if (query.length < 2) { setSuggestions([]); return; }
    setLoadingSuggestions(true);
    try {
      const today = new Date().toISOString().slice(0, 10);
      const res = await fetch(`/api/gamedata?date=${today}`);
      if (!res.ok) return;
      const data = await res.json() as { fixtures?: Array<{ id: number; homeTeam: string; awayTeam: string; kickoff: string; competition: string }> };
      const q = query.toLowerCase();
      const matched = (data.fixtures ?? [])
        .filter((f) => `${f.homeTeam} ${f.awayTeam}`.toLowerCase().includes(q))
        .slice(0, 6)
        .map((f) => ({
          id: f.id,
          label: `${f.homeTeam} vs ${f.awayTeam}`,
          kickoff: f.kickoff,
          tournament: f.competition,
          team_a: f.homeTeam,
          team_b: f.awayTeam,
        }));
      setSuggestions(matched);
      setShowSuggestions(matched.length > 0);
    } catch { /* non-critical */ } finally {
      setLoadingSuggestions(false);
    }
  }, []);

  const fetchKalshi = useCallback(async (fixtureId: number) => {
    setLoadingKalshi(true);
    setKalshiChips([]);
    try {
      const res = await fetch(`/api/gamedata/${fixtureId}`);
      if (!res.ok) return;
      const data = await res.json();
      const markets: Array<{ ticker: string; title: string; impliedProbYes: number }> = data?.kalshi?.markets ?? [];
      const chips: KalshiChip[] = markets.slice(0, 8).map((m) => {
        const prob = m.impliedProbYes;
        const d = 1 / Math.max(prob, 0.001);
        const am = d >= 2 ? `+${Math.round((d - 1) * 100)}` : `${Math.round(-100 / (d - 1))}`;
        return { ticker: m.ticker, label: m.title, impliedProb: prob, americanOdds: am };
      });
      setKalshiChips(chips);
    } catch { /* non-critical */ } finally {
      setLoadingKalshi(false);
    }
  }, []);

  const selectFixture = useCallback((fix: FixtureSuggestion) => {
    setForm((f) => ({
      ...f, game: fix.label, kickoff: fix.kickoff,
      tournament: fix.tournament, team_a: fix.team_a, team_b: fix.team_b,
    }));
    setShowSuggestions(false);
    fetchKalshi(fix.id);
  }, [fetchKalshi]);

  const handleClose = () => {
    setOpen(false);
    setError(null);
    setTimeout(() => { setStep(1); setForm(EMPTY); setKalshiChips([]); setSuggestions([]); }, 300);
  };

  const handleSubmit = async () => {
    setError(null);
    if (!form.game || !form.market_type || !form.side || !form.odds) {
      setError("Game, market, side, and odds are required.");
      return;
    }
    const { decimal, implied, american } = parseOdds(form.odds);
    const stakeNum = form.unit_size * BASE_UNIT;

    const bet: BetInsert = {
      game:               form.game.trim(),
      kickoff:            form.kickoff || null,
      tournament:         form.tournament || null,
      venue:              null,
      team_a:             form.team_a || null,
      team_b:             form.team_b || null,
      book:               (form.book as Book) || null,
      market_type:        form.market_type as MarketType,
      market_description: `${form.market_type} — ${form.side}`,
      side:               form.side.trim(),
      odds:               form.odds.trim(),
      odds_american:      american || null,
      odds_decimal:       decimal,
      implied_probability: implied,
      model_probability:  null,
      edge:               null,
      confidence:         (form.confidence as Confidence) || null,
      unit_size:          form.unit_size,
      stake:              stakeNum,
      result:             "Pending",
      payout:             0,
      net_pl:             0,
      source:             "Self",
      is_parlay:          false,
      parlay_legs:        null,
      motivation_tag:     null,
      notes:              null,
      analysis:           null,
    };

    setSubmitting(true);
    try {
      const res = await fetch("/api/bets", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ bet }),
      });
      if (!res.ok) throw new Error((await res.json()).error ?? "Failed");
      handleClose();
      toast({ type: "success", title: "Bet saved", description: `${bet.game} · ${bet.market_type} · $${stakeNum.toFixed(0)}` });
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setSubmitting(false);
    }
  };

  const oddsInfo = parseOdds(form.odds);
  const stake = form.unit_size * BASE_UNIT;
  const estProfit = oddsInfo.decimal ? stake * (oddsInfo.decimal - 1) : null;
  const step1Ok = !!form.game && !!form.market_type;
  const step2Ok = !!form.side && !!form.odds && oddsInfo.decimal !== null;

  const stepLabel = step === 1 ? "What are you betting?" : step === 2 ? "Fill in the details" : "Size your position";

  return (
    <>
      {/* Floating trigger */}
      <button
        onClick={() => { setOpen(true); setStep(1); }}
        className="fixed bottom-6 right-6 z-40 flex items-center gap-2 bg-accent-green text-bg-base font-mono text-sm font-medium px-4 py-2.5 rounded-sm shadow-lg hover:brightness-110 transition-all duration-100"
      >
        <Plus size={14} strokeWidth={2.5} />
        Add Bet
      </button>

      <AnimatePresence>
        {open && (
          <>
            <motion.div
              key="bd" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
              transition={{ duration: 0.15 }}
              className="fixed inset-0 bg-black/60 z-40"
              onClick={handleClose}
            />

            <motion.aside
              key="dr" initial={{ x: "100%" }} animate={{ x: 0 }} exit={{ x: "100%" }}
              transition={{ type: "tween", duration: 0.22, ease: "easeInOut" }}
              className="fixed right-0 top-0 h-full w-[400px] bg-bg-surface border-l border-border z-50 flex flex-col"
            >
              {/* Header */}
              <div className="px-5 py-4 border-b border-border-subtle flex items-center justify-between">
                <div className="flex flex-col gap-1.5">
                  <span className="text-sm font-medium text-text-primary">{stepLabel}</span>
                  <div className="flex items-center gap-3">
                    <StepPips current={step} />
                    <span className="text-[10px] text-text-muted font-mono">Step {step} / 3</span>
                  </div>
                </div>
                <button onClick={handleClose} className="text-text-muted hover:text-text-primary p-1 transition-colors">
                  <X size={16} />
                </button>
              </div>

              {/* Body */}
              <div className="flex-1 overflow-y-auto px-5 py-5 flex flex-col gap-5">

                {/* STEP 1 — WHAT */}
                {step === 1 && (
                  <>
                    <div>
                      <label className="text-[10px] text-text-muted uppercase tracking-[0.1em] mb-1.5 block">
                        Game <span className="text-loss-red">*</span>
                      </label>
                      <div className="relative" ref={suggestionsRef}>
                        <input
                          value={form.game}
                          onChange={(e) => {
                            setForm((f) => ({ ...f, game: e.target.value }));
                            fetchSuggestions(e.target.value);
                          }}
                          onFocus={() => form.game.length >= 2 && setShowSuggestions(suggestions.length > 0)}
                          onBlur={() => setTimeout(() => setShowSuggestions(false), 180)}
                          placeholder="USA vs Bolivia"
                          className="w-full bg-bg-base border border-border rounded-sm px-3 py-2 text-sm text-text-primary font-mono placeholder:text-text-muted focus:outline-none focus:border-accent-purple transition-colors"
                        />
                        {loadingSuggestions && (
                          <Loader2 size={11} className="absolute right-3 top-1/2 -translate-y-1/2 text-text-muted animate-spin" />
                        )}
                        {showSuggestions && suggestions.length > 0 && (
                          <div className="absolute top-full left-0 right-0 mt-1 bg-bg-surface border border-border rounded-sm shadow-lg z-10 overflow-hidden">
                            {suggestions.map((s) => (
                              <button
                                key={s.id}
                                onMouseDown={() => selectFixture(s)}
                                className="w-full flex items-start gap-3 px-3 py-2.5 text-left hover:bg-bg-elevated transition-colors border-b border-border-subtle last:border-0"
                              >
                                <div className="min-w-0 flex-1">
                                  <div className="text-[12px] text-text-primary font-medium truncate">{s.label}</div>
                                  <div className="text-[10px] text-text-muted font-mono mt-0.5">
                                    {s.tournament} · {new Date(s.kickoff).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })}
                                  </div>
                                </div>
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                      {loadingKalshi && (
                        <div className="flex items-center gap-1.5 mt-1.5 text-[10px] text-text-muted font-mono">
                          <Loader2 size={9} className="animate-spin" />
                          Loading Kalshi markets…
                        </div>
                      )}
                    </div>

                    <div>
                      <label className="text-[10px] text-text-muted uppercase tracking-[0.1em] mb-2 block">
                        Market <span className="text-loss-red">*</span>
                      </label>
                      <div className="grid grid-cols-3 gap-2">
                        {MARKET_GRID.map((m) => (
                          <button
                            key={`${m.value}-${m.label}`}
                            onClick={() => setForm((f) => ({ ...f, market_type: m.value }))}
                            className={cn(
                              "py-3 text-[12px] font-mono rounded-sm border transition-all duration-100",
                              form.market_type === m.value
                                ? "bg-accent-green/15 border-accent-green text-accent-green font-medium"
                                : "bg-bg-base border-border text-text-secondary hover:border-accent-purple hover:text-text-primary",
                            )}
                          >
                            {m.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  </>
                )}

                {/* STEP 2 — DETAILS */}
                {step === 2 && (
                  <>
                    <div className="bg-bg-elevated border border-border-subtle rounded-sm px-3 py-2 flex items-center justify-between gap-2">
                      <span className="text-[12px] text-text-primary font-medium truncate">{form.game}</span>
                      <span className="text-[10px] font-mono text-accent-purple shrink-0 px-2 py-0.5 bg-accent-purple/10 border border-accent-purple/20 rounded-sm">
                        {MARKET_GRID.find((m) => m.value === form.market_type)?.label ?? form.market_type}
                      </span>
                    </div>

                    {kalshiChips.length > 0 && (
                      <div>
                        <div className="flex items-center gap-1.5 mb-2">
                          <Zap size={9} style={{ color: "var(--accent-purple)" }} />
                          <span className="text-[10px] text-text-muted uppercase tracking-[0.1em]">Kalshi — tap to auto-fill odds</span>
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {kalshiChips.map((chip) => (
                            <button
                              key={chip.ticker}
                              onClick={() => setForm((f) => ({
                                ...f,
                                odds: chip.americanOdds,
                                book: "Kalshi",
                                side: f.side || (chip.label.length <= 30 ? chip.label : f.side),
                              }))}
                              className="flex items-center gap-1.5 px-2 py-1 rounded-sm text-[10px] font-mono border border-border bg-bg-base hover:border-accent-purple text-text-secondary transition-colors"
                            >
                              <span className="text-text-muted truncate max-w-[110px]">{chip.label}</span>
                              <span style={{ color: "var(--accent-green)" }}>{chip.americanOdds}</span>
                              <span className="text-text-muted">{(chip.impliedProb * 100).toFixed(0)}%</span>
                            </button>
                          ))}
                        </div>
                      </div>
                    )}

                    <div>
                      <label className="text-[10px] text-text-muted uppercase tracking-[0.1em] mb-1.5 block">
                        Side / Selection <span className="text-loss-red">*</span>
                      </label>
                      <input
                        value={form.side}
                        onChange={(e) => setForm((f) => ({ ...f, side: e.target.value }))}
                        placeholder="Yes / No / USA / Over 2.5…"
                        className="w-full bg-bg-base border border-border rounded-sm px-3 py-2 text-sm text-text-primary font-mono placeholder:text-text-muted focus:outline-none focus:border-accent-purple transition-colors"
                        autoFocus
                      />
                    </div>

                    <div>
                      <label className="text-[10px] text-text-muted uppercase tracking-[0.1em] mb-1.5 block">
                        Odds <span className="text-loss-red">*</span>
                        <span className="normal-case tracking-normal ml-1.5 text-[9px]">American / decimal / implied %</span>
                      </label>
                      <input
                        value={form.odds}
                        onChange={(e) => setForm((f) => ({ ...f, odds: e.target.value }))}
                        placeholder="-110  or  1.91  or  52%"
                        className="w-full bg-bg-base border border-border rounded-sm px-3 py-2 text-sm text-text-primary font-mono placeholder:text-text-muted focus:outline-none focus:border-accent-purple transition-colors"
                      />
                      {oddsInfo.decimal && (
                        <div className="flex items-center gap-3 mt-1.5 text-[10px] font-mono text-text-muted">
                          <span>Decimal: <span className="text-text-secondary">{oddsInfo.decimal.toFixed(2)}</span></span>
                          <span>Implied: <span className="text-text-secondary">{(oddsInfo.implied! * 100).toFixed(1)}%</span></span>
                          <span>American: <span className="text-text-secondary">{oddsInfo.american}</span></span>
                        </div>
                      )}
                    </div>

                    <div>
                      <label className="text-[10px] text-text-muted uppercase tracking-[0.1em] mb-2 block">Book</label>
                      <div className="grid grid-cols-4 gap-2">
                        {BOOKS.map((b) => (
                          <button
                            key={b.value}
                            onClick={() => setForm((f) => ({ ...f, book: b.value }))}
                            className={cn(
                              "py-2.5 text-[11px] font-mono rounded-sm border transition-all duration-100",
                              form.book === b.value
                                ? "bg-accent-purple/15 border-accent-purple text-accent-purple font-medium"
                                : "bg-bg-base border-border text-text-secondary hover:border-border",
                            )}
                          >
                            {b.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  </>
                )}

                {/* STEP 3 — SIZE */}
                {step === 3 && (
                  <>
                    <div className="bg-bg-elevated border border-border-subtle rounded-sm px-3 py-2.5 flex flex-col gap-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[12px] text-text-primary font-medium truncate">{form.game}</span>
                        <span className="text-[10px] text-text-muted font-mono shrink-0">{form.book || "—"}</span>
                      </div>
                      <div className="text-[11px] text-text-secondary font-mono">
                        {MARKET_GRID.find((m) => m.value === form.market_type)?.label ?? form.market_type} — {form.side}
                      </div>
                      <span className="text-[12px] font-mono font-medium" style={{ color: "var(--accent-green)" }}>
                        {oddsInfo.american || form.odds}
                      </span>
                    </div>

                    <div>
                      <label className="text-[10px] text-text-muted uppercase tracking-[0.1em] mb-2 block">Confidence</label>
                      <div className="grid grid-cols-5 gap-1.5">
                        {CONFIDENCES.map((c) => (
                          <button
                            key={c.value}
                            onClick={() => setForm((f) => ({ ...f, confidence: c.value }))}
                            className={cn(
                              "py-3 text-[10px] font-mono rounded-sm border transition-all duration-100",
                              form.confidence === c.value
                                ? "bg-accent-orange/15 border-accent-orange text-accent-orange font-medium"
                                : "bg-bg-base border-border text-text-secondary hover:border-border",
                            )}
                          >
                            {c.short}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div>
                      <label className="text-[10px] text-text-muted uppercase tracking-[0.1em] mb-2 block">
                        Unit Size
                        <span className="normal-case tracking-normal ml-1.5 text-[9px]">1u = ${BASE_UNIT}</span>
                      </label>
                      <div className="grid grid-cols-4 gap-2">
                        {UNIT_SIZES.map((u) => (
                          <button
                            key={u}
                            onClick={() => setForm((f) => ({ ...f, unit_size: u }))}
                            className={cn(
                              "flex flex-col items-center py-3 rounded-sm border transition-all duration-100",
                              form.unit_size === u
                                ? "bg-accent-green/15 border-accent-green"
                                : "bg-bg-base border-border hover:border-border",
                            )}
                          >
                            <span className={cn(
                              "text-[14px] font-mono font-medium",
                              form.unit_size === u ? "text-accent-green" : "text-text-primary",
                            )}>
                              {u}u
                            </span>
                            <span className="text-[9px] text-text-muted font-mono mt-0.5">
                              ${(u * BASE_UNIT).toFixed(0)}
                            </span>
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="bg-bg-elevated border border-border-subtle rounded-sm px-4 py-3 flex items-center justify-between">
                      <div>
                        <div className="text-[10px] text-text-muted uppercase tracking-[0.08em] mb-0.5">Stake</div>
                        <div className="font-mono text-[22px] font-medium text-text-primary">${stake.toFixed(0)}</div>
                      </div>
                      {estProfit !== null && (
                        <div className="text-right">
                          <div className="text-[10px] text-text-muted uppercase tracking-[0.08em] mb-0.5">Est. Profit</div>
                          <div className="font-mono text-[22px] font-medium" style={{ color: "var(--accent-green)" }}>
                            +${estProfit.toFixed(0)}
                          </div>
                        </div>
                      )}
                    </div>

                    {error && <p className="text-xs text-loss-red font-mono">{error}</p>}
                  </>
                )}
              </div>

              {/* Footer */}
              <div className="px-5 py-4 border-t border-border-subtle flex items-center justify-between">
                {step > 1 ? (
                  <button
                    onClick={() => setStep((s) => (s - 1) as 1 | 2 | 3)}
                    className="flex items-center gap-1.5 px-3 py-2 text-sm text-text-secondary hover:text-text-primary transition-colors"
                  >
                    <ChevronLeft size={14} />
                    Back
                  </button>
                ) : (
                  <button onClick={handleClose} className="px-3 py-2 text-sm text-text-secondary hover:text-text-primary transition-colors">
                    Cancel
                  </button>
                )}

                {step < 3 ? (
                  <button
                    onClick={() => setStep((s) => (s + 1) as 2 | 3)}
                    disabled={step === 1 ? !step1Ok : !step2Ok}
                    className="flex items-center gap-1.5 px-5 py-2 rounded-sm text-sm font-mono font-medium bg-accent-green text-bg-base hover:brightness-110 transition-all disabled:opacity-40 disabled:cursor-not-allowed"
                  >
                    Next <ChevronRight size={14} />
                  </button>
                ) : (
                  <button
                    onClick={handleSubmit}
                    disabled={submitting}
                    className="flex items-center gap-2 px-5 py-2 rounded-sm text-sm font-mono font-medium bg-accent-green text-bg-base hover:brightness-110 transition-all disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    {submitting ? (
                      <><Loader2 size={14} className="animate-spin" /> Saving…</>
                    ) : (
                      <><Check size={14} /> Save Bet</>
                    )}
                  </button>
                )}
              </div>
            </motion.aside>
          </>
        )}
      </AnimatePresence>
    </>
  );
}
