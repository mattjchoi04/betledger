import type { Bet, BetInsert, BetResult } from "./types";
import type { BetAnalysis } from "@/app/api/analyze/route";

// ── Helpers ───────────────────────────────────────────────────────────────────

async function fetchApi<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(path, {
    headers: { "Content-Type": "application/json" },
    ...init,
  });
  const json = await res.json();
  if (!res.ok) throw new Error(json?.error ?? `API error ${res.status}`);
  return json as T;
}

// ── Predict ───────────────────────────────────────────────────────────────────

export interface PredictRequest {
  homeTeam: string;
  awayTeam: string;
  league?: string;
  division?: number;
  year?: number;
}

export interface PredictResult {
  match: string;
  homeWin: string;
  draw: string;
  awayWin: string;
  confidence: string;
  model: string;
  reasoning?: string;
  aiModel?: string;
}

export async function predictMatch(params: PredictRequest): Promise<PredictResult> {
  return fetchApi<PredictResult>("/api/predict", {
    method: "POST",
    body: JSON.stringify(params),
  });
}

// ── Edge ─────────────────────────────────────────────────────────────────────

export interface EdgeRequest {
  modelProbability: number;
  marketOdds: number;
  bookmaker?: string;
  edgeThreshold?: number;
}

export interface EdgeResult {
  modelProbability: number;
  marketProbability: number;
  edge: number;
  edgePercent: number;
  isValueBet: boolean;
  recommendation: "bet" | "lean" | "pass";
  bookmaker: string | null;
}

export async function calculateEdge(params: EdgeRequest): Promise<EdgeResult> {
  return fetchApi<EdgeResult>("/api/edge", {
    method: "POST",
    body: JSON.stringify(params),
  });
}

// ── Analyze ───────────────────────────────────────────────────────────────────

export interface AnalyzeRequest {
  bet: Partial<Bet>;
  modelPrediction?: Partial<PredictResult>;
  edge?: number;
}

export async function analyzeBet(params: AnalyzeRequest): Promise<BetAnalysis> {
  return fetchApi<BetAnalysis>("/api/analyze", {
    method: "POST",
    body: JSON.stringify(params),
  });
}

// ── Bets ──────────────────────────────────────────────────────────────────────

export interface BetFilters {
  result?: BetResult;
  book?: string;
  source?: string;
  from?: string;
  to?: string;
  limit?: number;
}

export async function getBets(filters?: BetFilters): Promise<Bet[]> {
  const params = new URLSearchParams();
  if (filters?.result)  params.set("result", filters.result);
  if (filters?.book)    params.set("book", filters.book);
  if (filters?.source)  params.set("source", filters.source);
  if (filters?.from)    params.set("from", filters.from);
  if (filters?.to)      params.set("to", filters.to);
  if (filters?.limit)   params.set("limit", String(filters.limit));
  const qs = params.toString();
  return fetchApi<Bet[]>(`/api/bets${qs ? `?${qs}` : ""}`);
}

export interface SaveBetRequest {
  bet: BetInsert;
  modelPrediction?: Partial<PredictResult>;
  edge?: number;
}

export async function saveBet(params: SaveBetRequest): Promise<Bet> {
  return fetchApi<Bet>("/api/bets", {
    method: "POST",
    body: JSON.stringify(params),
  });
}

// ── Settle ────────────────────────────────────────────────────────────────────

export interface SettleRequest {
  id: string;
  result: Exclude<BetResult, "Pending">;
  payout: number;
}

export interface SettleResult {
  bet: Bet;
  netPl: number;
  newBankroll: number;
}

export async function settleBet(params: SettleRequest): Promise<SettleResult> {
  return fetchApi<SettleResult>("/api/settle", {
    method: "PATCH",
    body: JSON.stringify(params),
  });
}
