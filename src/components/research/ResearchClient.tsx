"use client";

import { useState, useMemo } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Brain, Plus, X, ChevronDown, Loader2, BookOpen, Calendar } from "lucide-react";
import { createClient } from "@/utils/supabase/client";
import { BetEntryForm, type BetEntryPreFill } from "@/components/BetEntryForm";
import { ConfidenceBadge } from "@/components/ui/ConfidenceBadge";
import { cn } from "@/lib/cn";
import type { GameResearch, GameResearchInsert, Confidence, MotivationTag } from "@/lib/types";

// ── Types ─────────────────────────────────────────────────────────────────────

export interface ResearchClientProps {
  records: GameResearch[];
  baseUnit: number;
}

interface ResearchForm {
  game: string;
  kickoff: string;
  tournament: string;
  venue: string;
  teamA: string;
  teamB: string;
  teamAMotivation: string;
  teamBMotivation: string;
  injuryNotes: string;
  keyStats: string;
  claudeAnalysis: string;
  venueConditions: string;
  overallConfidence: string;
}

interface PredictorOutput {
  homeWin: string;
  draw: string;
  awayWin: string;
  confidence: string;
  reasoning?: string;
  usedAi?: boolean;
}

type PredictorStatus = "idle" | "loading" | "result" | "error";

// ── Constants ─────────────────────────────────────────────────────────────────

const FORM_DEFAULTS: ResearchForm = {
  game: "", kickoff: "", tournament: "", venue: "",
  teamA: "", teamB: "", teamAMotivation: "", teamBMotivation: "",
  injuryNotes: "", keyStats: "", claudeAnalysis: "",
  venueConditions: "", overallConfidence: "",
};

const MOTIVATION_TAGS = ["Must Win", "Draw OK", "Dead Rubber", "Neutral"];
const CONFIDENCE_LEVELS = ["High", "Medium-High", "Medium", "Low-Medium", "Low"];

// ── Helpers ───────────────────────────────────────────────────────────────────

function pct(s: string): number {
  const n = parseFloat(s);
  if (isNaN(n)) return 0;
  return n > 1 ? parseFloat(n.toFixed(1)) : parseFloat((n * 100).toFixed(1));
}

function fmtDate(iso: string | null): string {
  if (!iso) return "—";
  return new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

// ── Shared UI atoms ───────────────────────────────────────────────────────────

const INPUT = "w-full bg-bg-elevated border border-border rounded-sm px-3 py-2 text-[13px] text-text-primary font-mono focus:outline-none focus:border-accent-purple transition-colors placeholder:text-text-muted placeholder:font-sans";
const TEXTAREA = cn(INPUT, "resize-none leading-relaxed");
const SELECT_CLS = cn(INPUT, "appearance-none cursor-pointer font-sans pr-8");

function Field({ label, children, className }: { label: string; children: React.ReactNode; className?: string }) {
  return (
    <div className={cn("flex flex-col gap-1.5", className)}>
      <label className="text-[10px] text-text-muted uppercase tracking-[0.12em]">{label}</label>
      {children}
    </div>
  );
}

function SectionLabel({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex items-center gap-3 mt-1">
      <span className="text-[9px] text-text-muted uppercase tracking-[0.18em] shrink-0">{children}</span>
      <div className="flex-1 h-px bg-border-subtle" />
    </div>
  );
}

function Sel({ value, onChange, children }: { value: string; onChange: (v: string) => void; children: React.ReactNode }) {
  return (
    <div className="relative">
      <select value={value} onChange={(e) => onChange(e.target.value)} className={SELECT_CLS}>
        {children}
      </select>
      <ChevronDown size={12} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-text-muted pointer-events-none" />
    </div>
  );
}

// ── Probability bar ────────────────────────────────────────────────────────────

function ProbBar({ label: teamLabel, value, color }: { label: string; value: number; color: string }) {
  return (
    <div className="flex items-center gap-3">
      <span className="w-24 text-[11px] text-text-secondary truncate">{teamLabel}</span>
      <div className="flex-1 h-3 bg-bg-base rounded-full overflow-hidden">
        <motion.div
          initial={{ width: 0 }}
          animate={{ width: `${value}%` }}
          transition={{ duration: 0.7, delay: 0.1, ease: "easeOut" }}
          className="h-full rounded-full"
          style={{ backgroundColor: color }}
        />
      </div>
      <span className="w-12 font-mono text-[12px] text-text-primary tabular-nums text-right">{value.toFixed(1)}%</span>
    </div>
  );
}

// ── Predictor panel ────────────────────────────────────────────────────────────

function PredictorPanel({ result, teamA, teamB }: { result: PredictorOutput; teamA: string; teamB: string }) {
  const homeWin = pct(result.homeWin);
  const draw = pct(result.draw);
  const awayWin = pct(result.awayWin);

  return (
    <motion.div
      initial={{ opacity: 0, y: -8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2 }}
      className="border border-accent-purple/30 rounded-sm bg-accent-purple/5 p-4 flex flex-col gap-3"
    >
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Brain size={13} className="text-accent-purple" />
          <span className="text-[10px] text-accent-purple uppercase tracking-[0.15em]">Model Output</span>
        </div>
        <div className="flex items-center gap-2">
          {result.usedAi !== undefined && (
            <span className="text-[10px] text-text-muted font-mono">
              {result.usedAi ? "AI model" : "Statistical model"}
            </span>
          )}
          <span
            className="text-[9px] font-mono px-1.5 py-0.5 rounded-sm border uppercase tracking-wider"
            style={{
              color: "var(--text-secondary)",
              borderColor: "var(--border)",
              background: "var(--bg-elevated)",
            }}
          >
            {result.confidence}
          </span>
        </div>
      </div>

      <div className="flex flex-col gap-2">
        <ProbBar label={teamA || "Home"} value={homeWin} color="var(--accent-green)" />
        <ProbBar label="Draw" value={draw} color="var(--text-muted)" />
        <ProbBar label={teamB || "Away"} value={awayWin} color="var(--accent-orange)" />
      </div>

      {result.reasoning && (
        <p className="text-[11px] text-text-secondary leading-relaxed border-t border-border-subtle pt-3">
          {result.reasoning}
        </p>
      )}
    </motion.div>
  );
}

// ── Research detail panel ─────────────────────────────────────────────────────

function ResearchDetail({
  research,
  onClose,
  onAddBet,
}: {
  research: GameResearch | null;
  onClose: () => void;
  onAddBet: (preFill: BetEntryPreFill) => void;
}) {
  const r = research;

  return (
    <AnimatePresence>
      {r && (
        <>
          <motion.div
            key="research-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.15 }}
            className="fixed inset-0 z-40 bg-black/60"
            onClick={onClose}
          />
          <motion.div
            key="research-panel"
            initial={{ x: "100%" }}
            animate={{ x: 0 }}
            exit={{ x: "100%" }}
            transition={{ type: "spring", damping: 30, stiffness: 280 }}
            className="fixed right-0 top-0 h-full w-[480px] z-50 flex flex-col bg-bg-surface border-l border-border shadow-2xl"
          >
            {/* Header */}
            <div className="flex items-start justify-between px-5 py-4 border-b border-border shrink-0">
              <div className="flex-1 mr-4">
                <h2 className="text-sm font-medium text-text-primary leading-snug">{r.game}</h2>
                <div className="flex items-center gap-3 mt-1 flex-wrap">
                  {r.kickoff && (
                    <span className="text-[11px] font-mono text-text-muted">{fmtDate(r.kickoff)}</span>
                  )}
                  {r.tournament && (
                    <span className="text-[11px] text-text-muted">{r.tournament}</span>
                  )}
                  {r.venue && (
                    <span className="text-[11px] text-text-muted">{r.venue}</span>
                  )}
                </div>
              </div>
              <button
                onClick={onClose}
                className="p-1.5 text-text-muted hover:text-text-primary rounded-sm hover:bg-bg-elevated transition-colors shrink-0"
              >
                <X size={14} />
              </button>
            </div>

            {/* Body */}
            <div className="flex-1 overflow-y-auto px-5 py-4 flex flex-col gap-4">
              {/* Teams */}
              {(r.team_a || r.team_b) && (
                <div className="flex flex-col gap-2">
                  <span className="text-[9px] text-text-muted uppercase tracking-[0.15em]">Teams</span>
                  <div className="grid grid-cols-2 gap-2">
                    {[
                      { name: r.team_a, mot: r.team_a_motivation, label: "Home" },
                      { name: r.team_b, mot: r.team_b_motivation, label: "Away" },
                    ].map(({ name, mot, label }) => name && (
                      <div key={label} className="flex flex-col gap-0.5 px-3 py-2.5 bg-bg-elevated rounded-sm border border-border-subtle">
                        <span className="text-[9px] text-text-muted uppercase tracking-wider">{label}</span>
                        <span className="text-[13px] text-text-primary font-medium">{name}</span>
                        {mot && (
                          <span className="text-[10px] font-mono text-text-muted">{mot}</span>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Model Output */}
              {r.model_output && (() => {
                const out = r.model_output as unknown as PredictorOutput;
                return (
                  <div>
                    <span className="text-[9px] text-text-muted uppercase tracking-[0.15em] block mb-2">Model Output</span>
                    <PredictorPanel result={out} teamA={r.team_a ?? ""} teamB={r.team_b ?? ""} />
                  </div>
                );
              })()}

              {/* Text sections */}
              {[
                { label: "Injury Notes", value: r.injury_notes },
                { label: "Key Stats", value: r.key_stats },
                { label: "Claude Analysis", value: r.claude_analysis },
                { label: "Venue Conditions", value: r.venue_conditions },
              ].map(({ label, value }) =>
                value ? (
                  <div key={label}>
                    <span className="text-[9px] text-text-muted uppercase tracking-[0.15em] block mb-1.5">{label}</span>
                    <p className="text-[12px] text-text-secondary leading-relaxed whitespace-pre-wrap bg-bg-base rounded-sm p-3 border border-border-subtle">
                      {value}
                    </p>
                  </div>
                ) : null
              )}

              {/* Confidence */}
              {r.overall_confidence && (
                <div className="flex items-center gap-2">
                  <span className="text-[9px] text-text-muted uppercase tracking-[0.15em]">Overall Confidence</span>
                  <ConfidenceBadge value={r.overall_confidence} />
                </div>
              )}
            </div>

            {/* Footer */}
            <div className="border-t border-border px-5 py-4 shrink-0">
              <button
                onClick={() =>
                  onAddBet({
                    game: r.game,
                    homeTeam: r.team_a ?? undefined,
                    awayTeam: r.team_b ?? undefined,
                    confidence: r.overall_confidence ?? undefined,
                  })
                }
                className="w-full py-2.5 flex items-center justify-center gap-2 bg-accent-purple text-white text-[12px] font-medium rounded-sm hover:bg-accent-purple/90 transition-colors"
              >
                <Plus size={13} />
                Add Bet from Research
              </button>
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}

// ── Research table ─────────────────────────────────────────────────────────────

function ResearchTable({
  records,
  onSelect,
}: {
  records: GameResearch[];
  onSelect: (r: GameResearch) => void;
}) {
  if (records.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-14 gap-2">
        <BookOpen size={24} className="text-text-muted" />
        <p className="text-[12px] text-text-muted">No research saved yet</p>
        <p className="text-[11px] text-text-muted">Fill the form above to log your first match analysis</p>
      </div>
    );
  }

  const sorted = [...records].sort((a, b) => {
    if (!a.kickoff && !b.kickoff) return 0;
    if (!a.kickoff) return 1;
    if (!b.kickoff) return -1;
    return new Date(a.kickoff).getTime() - new Date(b.kickoff).getTime();
  });

  return (
    <table className="w-full text-left border-collapse">
      <thead>
        <tr className="border-b border-border">
          <th className="py-2 pl-4 pr-3 text-[10px] text-text-muted uppercase tracking-[0.1em] font-medium">Game</th>
          <th className="py-2 px-3 text-[10px] text-text-muted uppercase tracking-[0.1em] font-medium">Kickoff</th>
          <th className="py-2 px-3 text-[10px] text-text-muted uppercase tracking-[0.1em] font-medium">Tournament</th>
          <th className="py-2 px-3 text-[10px] text-text-muted uppercase tracking-[0.1em] font-medium">Motivation</th>
          <th className="py-2 px-3 text-[10px] text-text-muted uppercase tracking-[0.1em] font-medium">Confidence</th>
          <th className="py-2 px-3 text-[10px] text-text-muted uppercase tracking-[0.1em] font-medium">Model</th>
          <th className="py-2 px-3" />
        </tr>
      </thead>
      <tbody>
        {sorted.map((r, i) => {
          const out = r.model_output as unknown as PredictorOutput | null;
          return (
            <motion.tr
              key={r.id}
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.15, delay: i * 0.03 }}
              className="border-b border-border-subtle hover:bg-bg-elevated transition-colors duration-100 cursor-pointer"
              onClick={() => onSelect(r)}
            >
              <td className="py-2.5 pl-4 pr-3">
                <div className="text-[13px] text-text-primary">{r.game}</div>
                {(r.team_a || r.team_b) && (
                  <div className="text-[11px] text-text-muted font-mono mt-0.5">
                    {[r.team_a, r.team_b].filter(Boolean).join(" vs ")}
                  </div>
                )}
              </td>
              <td className="py-2.5 px-3 font-mono text-[11px] text-text-secondary whitespace-nowrap">
                {fmtDate(r.kickoff)}
              </td>
              <td className="py-2.5 px-3 text-[12px] text-text-secondary">
                {r.tournament ?? <span className="text-text-muted">—</span>}
              </td>
              <td className="py-2.5 px-3">
                {(r.team_a_motivation || r.team_b_motivation) ? (
                  <div className="flex flex-col gap-0.5">
                    {r.team_a_motivation && (
                      <span className="text-[10px] font-mono text-text-muted">{r.team_a_motivation}</span>
                    )}
                    {r.team_b_motivation && (
                      <span className="text-[10px] font-mono text-text-muted">{r.team_b_motivation}</span>
                    )}
                  </div>
                ) : (
                  <span className="text-text-muted text-xs">—</span>
                )}
              </td>
              <td className="py-2.5 px-3">
                {r.overall_confidence ? (
                  <ConfidenceBadge value={r.overall_confidence} />
                ) : (
                  <span className="text-text-muted text-xs">—</span>
                )}
              </td>
              <td className="py-2.5 px-3">
                {out ? (
                  <span className="font-mono text-[11px]" style={{ color: "var(--accent-purple)" }}>
                    {pct(out.homeWin)}% HW
                  </span>
                ) : (
                  <span className="text-[10px] text-text-muted">—</span>
                )}
              </td>
              <td className="py-2.5 px-3 text-right">
                <button
                  onClick={(e) => { e.stopPropagation(); onSelect(r); }}
                  className="text-[11px] text-accent-purple hover:text-accent-purple/80 font-mono transition-colors"
                >
                  View →
                </button>
              </td>
            </motion.tr>
          );
        })}
      </tbody>
    </table>
  );
}

// ── Main export ────────────────────────────────────────────────────────────────

export function ResearchClient({ records: initialRecords, baseUnit }: ResearchClientProps) {
  const supabase = useMemo(() => createClient(), []);

  const [form, setForm] = useState<ResearchForm>({ ...FORM_DEFAULTS });
  const set = <K extends keyof ResearchForm>(k: K, v: ResearchForm[K]) =>
    setForm((f) => ({ ...f, [k]: v }));

  const [predictorStatus, setPredictorStatus] = useState<PredictorStatus>("idle");
  const [predictorResult, setPredictorResult] = useState<PredictorOutput | null>(null);
  const [predictorError, setPredictorError] = useState<string | null>(null);

  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  const [records, setRecords] = useState<GameResearch[]>(initialRecords);
  const [selectedRecord, setSelectedRecord] = useState<GameResearch | null>(null);

  const [betEntryOpen, setBetEntryOpen] = useState(false);
  const [betPreFill, setBetPreFill] = useState<BetEntryPreFill | undefined>();

  async function handleRunPredictor() {
    if (!form.teamA.trim() || !form.teamB.trim()) {
      setPredictorStatus("error");
      setPredictorError("Fill in Team A and Team B to run the predictor");
      return;
    }

    setPredictorStatus("loading");
    setPredictorError(null);

    try {
      const res = await fetch("/api/predict", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ homeTeam: form.teamA.trim(), awayTeam: form.teamB.trim() }),
      });

      if (!res.ok) {
        const d = await res.json();
        throw new Error(d.error ?? "Predictor failed");
      }

      const data = await res.json();
      setPredictorResult(data);
      setPredictorStatus("result");
    } catch (err) {
      setPredictorStatus("error");
      setPredictorError(err instanceof Error ? err.message : "Predictor failed");
    }
  }

  async function handleSave() {
    if (!form.game.trim()) { setSaveError("Game name is required"); return; }

    setSaving(true);
    setSaveError(null);

    try {
      const insert: GameResearchInsert = {
        game: form.game.trim(),
        kickoff: form.kickoff || null,
        tournament: form.tournament.trim() || null,
        venue: form.venue.trim() || null,
        team_a: form.teamA.trim() || null,
        team_b: form.teamB.trim() || null,
        team_a_motivation: (form.teamAMotivation as MotivationTag) || null,
        team_b_motivation: (form.teamBMotivation as MotivationTag) || null,
        injury_notes: form.injuryNotes.trim() || null,
        key_stats: form.keyStats.trim() || null,
        model_output: predictorResult ? { ...predictorResult } : null,
        claude_analysis: form.claudeAnalysis.trim() || null,
        venue_conditions: form.venueConditions.trim() || null,
        overall_confidence: (form.overallConfidence as Confidence) || null,
      };

      const { data, error } = await supabase
        .from("game_research")
        .insert(insert)
        .select()
        .single();

      if (error) throw error;

      setRecords((prev) => [data as GameResearch, ...prev]);
      setForm({ ...FORM_DEFAULTS });
      setPredictorResult(null);
      setPredictorStatus("idle");
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : "Failed to save research");
    } finally {
      setSaving(false);
    }
  }

  function handleAddBetFromResearch(preFill: BetEntryPreFill) {
    setBetPreFill(preFill);
    setSelectedRecord(null);
    setBetEntryOpen(true);
  }

  return (
    <div className="px-6 py-5 flex flex-col gap-5">
      {/* Header */}
      <div className="flex items-center justify-between">
        <p className="text-[10px] text-text-muted uppercase tracking-[0.18em] font-medium">Research</p>
        <span className="text-[11px] font-mono text-text-muted">{records.length} saved</span>
      </div>

      {/* ── Research Form ── */}
      <div className="bg-bg-surface border border-border-subtle rounded-sm">
        <div className="flex items-center gap-2 px-4 py-3 border-b border-border-subtle">
          <BookOpen size={12} className="text-text-muted" />
          <h2 className="text-[10px] text-text-muted uppercase tracking-[0.15em] font-medium">New Research Note</h2>
        </div>

        <div className="px-5 py-4 flex flex-col gap-4">
          <Field label="Game *">
            <input
              value={form.game}
              onChange={(e) => set("game", e.target.value)}
              placeholder="e.g. Arsenal vs Man United"
              className={INPUT}
            />
          </Field>

          <div className="grid grid-cols-2 gap-3">
            <Field label="Kickoff">
              <input
                type="datetime-local"
                value={form.kickoff}
                onChange={(e) => set("kickoff", e.target.value)}
                className={INPUT}
              />
            </Field>
            <Field label="Tournament / Competition">
              <input
                value={form.tournament}
                onChange={(e) => set("tournament", e.target.value)}
                placeholder="Premier League, UCL…"
                className={INPUT}
              />
            </Field>
          </div>

          <SectionLabel>Teams</SectionLabel>

          <div className="grid grid-cols-2 gap-3">
            <div className="flex flex-col gap-2">
              <Field label="Team A (Home)">
                <input
                  value={form.teamA}
                  onChange={(e) => set("teamA", e.target.value)}
                  placeholder="Arsenal"
                  className={INPUT}
                />
              </Field>
              <Field label="Team A Motivation">
                <Sel value={form.teamAMotivation} onChange={(v) => set("teamAMotivation", v)}>
                  <option value="">Select…</option>
                  {MOTIVATION_TAGS.map((t) => <option key={t} value={t}>{t}</option>)}
                </Sel>
              </Field>
            </div>
            <div className="flex flex-col gap-2">
              <Field label="Team B (Away)">
                <input
                  value={form.teamB}
                  onChange={(e) => set("teamB", e.target.value)}
                  placeholder="Man United"
                  className={INPUT}
                />
              </Field>
              <Field label="Team B Motivation">
                <Sel value={form.teamBMotivation} onChange={(v) => set("teamBMotivation", v)}>
                  <option value="">Select…</option>
                  {MOTIVATION_TAGS.map((t) => <option key={t} value={t}>{t}</option>)}
                </Sel>
              </Field>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <Field label="Venue">
              <input
                value={form.venue}
                onChange={(e) => set("venue", e.target.value)}
                placeholder="Emirates Stadium"
                className={INPUT}
              />
            </Field>
            <Field label="Venue Conditions">
              <input
                value={form.venueConditions}
                onChange={(e) => set("venueConditions", e.target.value)}
                placeholder="Wet pitch, noisy crowd…"
                className={INPUT}
              />
            </Field>
          </div>

          <SectionLabel>Notes</SectionLabel>

          <Field label="Injury Notes">
            <textarea
              value={form.injuryNotes}
              onChange={(e) => set("injuryNotes", e.target.value)}
              placeholder="Key absences, return from injury…"
              rows={3}
              className={TEXTAREA}
            />
          </Field>

          <Field label="Key Stats">
            <textarea
              value={form.keyStats}
              onChange={(e) => set("keyStats", e.target.value)}
              placeholder="H2H record, xG, PPDA, recent form…"
              rows={3}
              className={TEXTAREA}
            />
          </Field>

          <SectionLabel>Predictor</SectionLabel>

          {/* RUN PREDICTOR */}
          <div className="flex flex-col gap-3">
            <button
              type="button"
              onClick={handleRunPredictor}
              disabled={predictorStatus === "loading"}
              className={cn(
                "flex items-center justify-center gap-2.5 py-3 rounded-sm text-[12px] font-medium border transition-all duration-150",
                predictorStatus === "loading"
                  ? "bg-accent-purple/20 border-accent-purple/30 text-accent-purple cursor-not-allowed"
                  : "bg-accent-purple/10 border-accent-purple/40 text-accent-purple hover:bg-accent-purple/20"
              )}
            >
              {predictorStatus === "loading" ? (
                <Loader2 size={14} className="animate-spin" />
              ) : (
                <Brain size={14} />
              )}
              {predictorStatus === "loading" ? "Running model…" : "Run Predictor"}
            </button>

            {predictorStatus === "error" && predictorError && (
              <p className="text-[11px] text-loss-red font-mono px-1">{predictorError}</p>
            )}

            <AnimatePresence>
              {predictorStatus === "result" && predictorResult && (
                <PredictorPanel result={predictorResult} teamA={form.teamA} teamB={form.teamB} />
              )}
            </AnimatePresence>
          </div>

          <SectionLabel>Analysis</SectionLabel>

          <Field label="Claude Analysis Summary">
            <textarea
              value={form.claudeAnalysis}
              onChange={(e) => set("claudeAnalysis", e.target.value)}
              placeholder="Paste your analysis from conversation, key conclusions, edge rationale…"
              rows={5}
              className={TEXTAREA}
            />
          </Field>

          <div className="flex items-center justify-between gap-3">
            <Field label="Overall Confidence" className="w-48">
              <Sel value={form.overallConfidence} onChange={(v) => set("overallConfidence", v)}>
                <option value="">Select…</option>
                {CONFIDENCE_LEVELS.map((c) => <option key={c} value={c}>{c}</option>)}
              </Sel>
            </Field>

            <div className="flex flex-col gap-1.5 items-end flex-1">
              {saveError && (
                <p className="text-[11px] text-loss-red font-mono">{saveError}</p>
              )}
              <button
                type="button"
                onClick={handleSave}
                disabled={saving}
                className={cn(
                  "px-6 py-2.5 text-[12px] font-medium rounded-sm transition-colors",
                  saving
                    ? "bg-accent-green/30 text-text-muted cursor-not-allowed"
                    : "bg-accent-green text-bg-base hover:bg-accent-green/90"
                )}
              >
                {saving ? "Saving…" : "Save Research"}
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* ── Saved Records ── */}
      <div className="bg-bg-surface border border-border-subtle rounded-sm">
        <div className="flex items-center gap-2 px-4 py-3 border-b border-border-subtle">
          <Calendar size={12} className="text-text-muted" />
          <h2 className="text-[10px] text-text-muted uppercase tracking-[0.15em] font-medium">Saved Research</h2>
          <span className="ml-auto text-[10px] font-mono text-text-muted">{records.length}</span>
        </div>
        <ResearchTable records={records} onSelect={setSelectedRecord} />
      </div>

      {/* Research detail panel */}
      <ResearchDetail
        research={selectedRecord}
        onClose={() => setSelectedRecord(null)}
        onAddBet={handleAddBetFromResearch}
      />

      {/* Bet entry form */}
      <BetEntryForm
        open={betEntryOpen}
        onClose={() => setBetEntryOpen(false)}
        preFill={betPreFill}
        baseUnit={baseUnit}
      />
    </div>
  );
}
