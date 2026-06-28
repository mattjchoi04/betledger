import type { Confidence } from "@/lib/types";
import type { Fixture, StandingEntry, MotivationTag, GameOddsRow } from "@/lib/types/football";

export type EdgeBadge = "SHARP" | "FAIR" | "SOFT";
export type DrawRisk  = "Very Low" | "Low" | "Medium" | "High" | "Very High";

// ── Individual pick ────────────────────────────────────────────────────────────

export interface Pick {
  market: string;        // e.g. "Total Goals"
  kalshiTicker: string;  // "" if no Kalshi market
  side: string;          // e.g. "Over 2.5"
  trueProb: number;      // model probability 0-1
  kalshiImpliedProb: number; // Kalshi yes-price implied prob 0-1
  edge: number;          // trueProb - kalshiImpliedProb (fraction)
  edgeBadge: EdgeBadge;
  confidence: Confidence;
  unitSize: number;
  stake: number;         // unitSize × baseUnit ($15 default)
  reasoning: string;
  dataSupport: string[];
}

// ── Parlay ────────────────────────────────────────────────────────────────────

export interface ParlayLeg {
  market: string;
  side: string;
  reasoning: string;
}

export interface Parlay {
  legs: ParlayLeg[];
  whyThisParlay: string;
  unitSize: number;
  stake: number;
  estimatedPayout: number;
  correlationWarning: string;
}

// ── Skip picks ────────────────────────────────────────────────────────────────

export interface SkipPick {
  market: string;
  reason: string;
}

// ── Game-level analysis ───────────────────────────────────────────────────────

export interface GameAnalysis {
  motivationA: string;   // homeTeam motivation description
  motivationB: string;   // awayTeam motivation description
  drawRisk: DrawRisk;
  drawRiskReasoning: string;
  keyEdgeFactors: string[];
  predictedScore: string; // e.g. "2-1"
  confidence: string;     // e.g. "Medium-High"
}

// ── Full analysis output from Claude ─────────────────────────────────────────

export interface PicksAnalysis {
  picks: Pick[];
  parlay: Parlay | null;
  skipPicks: SkipPick[];
  gameAnalysis: GameAnalysis;
}

// ── API response ──────────────────────────────────────────────────────────────

export interface AnalysisResult {
  analysisId: string;
  analysis: PicksAnalysis;
  fixture: Fixture;
  analyzedAt: string;
}

// ── Fixture enriched with motivation data ─────────────────────────────────────

export interface FixtureCard {
  fixture: Fixture;
  homeMotivation: MotivationTag | null;
  awayMotivation: MotivationTag | null;
  homeStanding: StandingEntry | null;
  awayStanding: StandingEntry | null;
  interestScore: number;
  odds: GameOddsRow | null;
}

// ── Price movement state (runtime, not from API) ──────────────────────────────

export interface PickWithPriceState extends Pick {
  priceMoved: boolean;
  priceMovedBy: number; // fraction delta since analysis
}
