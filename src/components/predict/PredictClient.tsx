"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Brain, Zap, RefreshCw } from "lucide-react";
import { GameCard } from "@/components/predict/GameCard";
import { AnalysisView } from "@/components/predict/AnalysisView";
import type { FixtureCard, AnalysisResult } from "@/lib/types/analysis";
import type { MotivationTag, StandingEntry, Fixture, GameOddsRow } from "@/lib/types/football";
import { lookupOddsRow } from "@/lib/utils/odds-lookup";
import { loadAllCachedAnalyses, saveAnalysisToCache } from "@/lib/analysisCache";
import { loadCachedOdds, saveCachedOdds } from "@/lib/oddsCache";

// ── Interest scoring ──────────────────────────────────────────────────────────

function interestScore(
  fixture: Fixture,
  homeMotivation: MotivationTag | null,
  awayMotivation: MotivationTag | null,
): number {
  const { status } = fixture;
  let score = 0;

  // Live games first
  if (!["NS", "FT", "AET", "PEN", "CANC", "PST"].includes(status.short)) score += 10;

  // Motivation asymmetry
  const h = homeMotivation;
  const a = awayMotivation;
  if ((h === "must_win" && a === "dead_rubber") || (h === "dead_rubber" && a === "must_win")) score += 6;
  if ((h === "must_win" && a === "draw_ok")     || (h === "draw_ok"     && a === "must_win")) score += 5;
  if (h === "must_win" || a === "must_win")   score += 3;
  if (h === "already_qualified" && a === "must_win") score += 4;
  if (h === "must_win" && a === "already_qualified") score += 4;
  if (h === "draw_ok" || a === "draw_ok")   score += 1;

  return score;
}

function findStanding(teamId: number, standings: StandingEntry[][]): StandingEntry | null {
  for (const group of standings) {
    const entry = group.find((e) => e.team.id === teamId);
    if (entry) return entry;
  }
  return null;
}

// ── State machine ─────────────────────────────────────────────────────────────

type Phase =
  | { type: "games" }
  | { type: "analyzing"; fixtureId: number }
  | { type: "results"; result: AnalysisResult };

// ── Component ─────────────────────────────────────────────────────────────────

interface PredictClientProps {
  initialFixtures: Fixture[];
  initialStandings: StandingEntry[][];
}

export function PredictClient({ initialFixtures, initialStandings }: PredictClientProps) {
  const [phase, setPhase]                   = useState<Phase>({ type: "games" });
  const [error, setError]                   = useState<string | null>(null);
  const [cachedAnalyses, setCachedAnalyses] = useState<Record<number, AnalysisResult>>({});
  const [oddsMap, setOddsMap]               = useState<Record<string, GameOddsRow>>({});
  const [oddsLoading, setOddsLoading]       = useState(false);
  const activeCardRef                       = useRef<FixtureCard | null>(null);

  // On mount: load analysis cache + odds (localStorage first, then API if stale)
  useEffect(() => {
    const ids = initialFixtures.map((f) => f.id);
    setCachedAnalyses(loadAllCachedAnalyses(ids));

    const cached = loadCachedOdds();
    if (cached) {
      setOddsMap(cached);
    } else {
      fetchAndCacheOdds();
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const fetchAndCacheOdds = async () => {
    setOddsLoading(true);
    try {
      const res = await fetch("/api/odds", { cache: "no-store" });
      if (!res.ok) return;
      const map: Record<string, GameOddsRow> = await res.json();
      setOddsMap(map);
      saveCachedOdds(map);
    } catch { /* non-critical */ } finally {
      setOddsLoading(false);
    }
  };

  // Build enriched fixture cards with motivation tags + interest scores + odds
  const cards = useMemo<FixtureCard[]>(() => {
    return initialFixtures
      .filter((f) => f.status.short !== "CANC" && f.status.short !== "PST")
      .map((fixture) => {
        const homeStanding   = findStanding(fixture.homeTeam.id, initialStandings);
        const awayStanding   = findStanding(fixture.awayTeam.id, initialStandings);
        const homeMotivation = homeStanding?.motivation ?? null;
        const awayMotivation = awayStanding?.motivation ?? null;
        const odds           = lookupOddsRow(oddsMap, fixture.homeTeam.name, fixture.awayTeam.name);
        return {
          fixture,
          homeMotivation,
          awayMotivation,
          homeStanding,
          awayStanding,
          interestScore: interestScore(fixture, homeMotivation, awayMotivation),
          odds,
        };
      })
      .sort((a, b) => {
        // Sort: interest score desc, then kickoff time asc
        if (b.interestScore !== a.interestScore) return b.interestScore - a.interestScore;
        return new Date(a.fixture.date).getTime() - new Date(b.fixture.date).getTime();
      });
  }, [initialFixtures, initialStandings, oddsMap]);

  // Kick off analysis — if force=false and a cached result exists, show it immediately
  const handleAnalyze = async (card: FixtureCard, force = false) => {
    activeCardRef.current = card;
    setError(null);

    if (!force) {
      const cached = cachedAnalyses[card.fixture.id];
      if (cached) {
        setPhase({ type: "results", result: cached });
        return;
      }
    }

    setPhase({ type: "analyzing", fixtureId: card.fixture.id });

    try {
      const res = await fetch(`/api/analyze-game/${card.fixture.id}`, { cache: "no-store" });
      if (!res.ok) {
        const j = await res.json().catch(() => ({}));
        throw new Error((j as { error?: string }).error ?? `Analysis failed (${res.status})`);
      }
      const result: AnalysisResult = await res.json();
      saveAnalysisToCache(card.fixture.id, result);
      setCachedAnalyses((prev) => ({ ...prev, [card.fixture.id]: result }));
      setPhase({ type: "results", result });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Analysis failed");
      setPhase({ type: "games" });
    }
  };

  const handleReanalyze = () => {
    if (activeCardRef.current) handleAnalyze(activeCardRef.current, true);
  };

  const handleBack = () => {
    setPhase({ type: "games" });
    setError(null);
  };

  // ── No fixtures ─────────────────────────────────────────────────────────────
  if (cards.length === 0) {
    return (
      <div className="px-6 py-5 flex flex-col gap-4">
        <Header />
        <div className="flex flex-col items-center justify-center py-16 gap-3 border border-border-subtle rounded-sm bg-bg-surface text-center">
          <Brain size={28} className="text-text-muted" strokeWidth={1.2} />
          <p className="text-[13px] text-text-secondary">No fixtures available today</p>
          <p className="text-[11px] text-text-muted max-w-[320px] leading-relaxed">
            Add your <code className="font-mono bg-bg-elevated px-1 rounded-sm">RAPIDAPI_KEY</code> to{" "}
            <code className="font-mono bg-bg-elevated px-1 rounded-sm">.env.local</code> to fetch today&apos;s matches from API-Football.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="px-6 py-5 max-w-[1200px] mx-auto">
      <AnimatePresence mode="wait">
        {phase.type === "games" || phase.type === "analyzing" ? (
          <motion.div
            key="games"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.15 }}
            className="flex flex-col gap-4"
          >
            <Header />

            {error && (
              <div className="flex items-center gap-2 p-3 border rounded-sm text-[11px] font-mono" style={{ borderColor: "rgba(255,68,85,0.3)", color: "var(--loss-red)", backgroundColor: "rgba(255,68,85,0.08)" }}>
                {error}
              </div>
            )}

            {/* Stats row */}
            <div className="flex items-center justify-between gap-4">
              <div className="flex items-center gap-4 text-[10px] text-text-muted font-mono">
                <span>{cards.length} matches today</span>
                <span>·</span>
                <span className="flex items-center gap-1">
                  <Zap size={9} style={{ color: "var(--accent-purple)" }} />
                  {cards.filter((c) => c.interestScore >= 4).length} high-interest
                </span>
              </div>
              <button
                onClick={fetchAndCacheOdds}
                disabled={oddsLoading}
                className="flex items-center gap-1.5 text-[9px] font-mono text-text-muted hover:text-text-primary border border-border-subtle hover:border-border px-2.5 py-1 rounded-sm transition-colors duration-100 disabled:opacity-50"
              >
                <RefreshCw size={9} className={oddsLoading ? "animate-spin" : ""} />
                {oddsLoading ? "Fetching…" : "Refresh Odds"}
              </button>
            </div>

            {/* Grid of game cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {cards.map((card) => (
                <GameCard
                  key={card.fixture.id}
                  card={card}
                  onAnalyze={() => handleAnalyze(card)}
                  analyzing={phase.type === "analyzing" && phase.fixtureId === card.fixture.id}
                  hasCachedAnalysis={!!cachedAnalyses[card.fixture.id]}
                />
              ))}
            </div>
          </motion.div>
        ) : (
          <motion.div
            key="results"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
          >
            <AnalysisView result={phase.result} onBack={handleBack} onReanalyze={handleReanalyze} />
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function Header() {
  return (
    <div>
      <div className="flex items-center gap-2 mb-1">
        <Brain size={14} className="text-text-muted" strokeWidth={1.5} />
        <p className="text-[10px] text-text-muted uppercase tracking-[0.18em] font-medium">AI Picks Engine</p>
      </div>
      <p className="text-[13px] text-text-secondary leading-relaxed max-w-[520px]">
        Select a match to run the full automated analysis — lineups, injuries, Kalshi prices, cross-book edges, motivation tags, and a Claude reasoning layer on top.
      </p>
    </div>
  );
}
