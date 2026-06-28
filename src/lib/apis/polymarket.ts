import type { PolymarketCategory, PolymarketMarket, PolymarketOdds } from "@/lib/types/football";

const BASE       = "https://clob.polymarket.com";
const TIMEOUT_MS = 5_000;

interface RawMarket {
  slug:           string;
  title:          string;
  outcome_prices: string[];
  volume:         number;
  active:         boolean;
}

interface MarketsResponse {
  data:         RawMarket[];
  next_cursor?: string;
}

function norm(s: string): string {
  return s.toLowerCase().trim();
}

// Returns true if any significant word (>2 chars) from teamName appears in title
function matchesTeam(title: string, teamName: string): boolean {
  const t     = norm(title);
  const words = norm(teamName).split(/\s+/).filter((w) => w.length > 2);
  return words.some((w) => t.includes(w));
}

function classifyCategory(title: string): PolymarketCategory {
  const t = norm(title);
  // Most-specific first to avoid misclassification
  if (t.includes("corner"))                                                                    return "corners";
  if (t.includes("card") || t.includes("booking") || t.includes("yellow") || t.includes("red card")) return "cards";
  if (t.includes("goal") || t.includes("btts") || t.includes("both team") || t.includes("score") || t.includes("over ") || t.includes("under ")) return "goals";
  if (t.includes("win") || t.includes("draw") || t.includes("advance") || t.includes("match winner")) return "moneyline";
  return "other";
}

function classifyMoneyline(
  title: string,
  homeTeam: string,
  awayTeam: string,
): "homeWin" | "awayWin" | "draw" | null {
  const t        = norm(title);
  const homeWord = norm(homeTeam).split(/\s+/).find((w) => w.length > 2) ?? "";
  const awayWord = norm(awayTeam).split(/\s+/).find((w) => w.length > 2) ?? "";

  if (t.includes("draw"))                                                                         return "draw";
  if (t.includes("will ") && t.includes(" win") && homeWord && t.includes(homeWord)) return "homeWin";
  if (t.includes("will ") && t.includes(" win") && awayWord && t.includes(awayWord)) return "awayWin";
  return null;
}

function classifyGoals(title: string): "over25" | "over35" | null {
  const t = norm(title);
  if (t.includes("over 2.5") || t.includes("over2.5")) return "over25";
  if (t.includes("over 3.5") || t.includes("over3.5")) return "over35";
  return null;
}

export async function getPolymarketOdds(
  homeTeam: string,
  awayTeam: string,
): Promise<PolymarketOdds | null> {
  const controller = new AbortController();
  const timer      = setTimeout(() => controller.abort(), TIMEOUT_MS);

  try {
    const res = await fetch(
      `${BASE}/markets?active=true&limit=500`,
      {
        signal:  controller.signal,
        headers: { "User-Agent": "BetLedger/1.0" },
        cache:   "no-store",
      },
    );
    clearTimeout(timer);

    if (!res.ok) {
      console.warn(`[polymarket] API error ${res.status}`);
      return null;
    }

    const json: MarketsResponse = await res.json();
    const raw  = json.data ?? [];

    // Keep only active markets that mention either team
    const relevant = raw.filter(
      (m) => m.active && (matchesTeam(m.title, homeTeam) || matchesTeam(m.title, awayTeam)),
    );

    const counts = { moneyline: 0, goals: 0, corners: 0, cards: 0 };
    for (const m of relevant) {
      const cat = classifyCategory(m.title);
      if (cat in counts) counts[cat as keyof typeof counts]++;
    }
    console.log(
      `[polymarket] ${homeTeam} vs ${awayTeam}: ${relevant.length} markets ` +
      `(${counts.moneyline} ML, ${counts.goals} goals, ${counts.corners} corners, ${counts.cards} cards)`,
    );

    if (relevant.length === 0) return null;

    const result: PolymarketOdds = {
      homeTeam,
      awayTeam,
      homeWin: null,
      awayWin: null,
      draw:    null,
      over25:  null,
      over35:  null,
      markets: [],
      corners: [],
      cards:   [],
    };

    for (const m of relevant) {
      const yesProb = parseFloat(m.outcome_prices?.[0] ?? "");
      if (!isFinite(yesProb) || yesProb <= 0 || yesProb > 1) continue;

      const category = classifyCategory(m.title);
      const market: PolymarketMarket = {
        slug:     m.slug,
        title:    m.title,
        yesProb,
        volume:   m.volume ?? 0,
        category,
      };
      result.markets.push(market);

      if (category === "corners") {
        result.corners.push(market);
      } else if (category === "cards") {
        result.cards.push(market);
      } else if (category === "moneyline") {
        const ml = classifyMoneyline(m.title, homeTeam, awayTeam);
        if      (ml === "homeWin") result.homeWin = yesProb;
        else if (ml === "awayWin") result.awayWin = yesProb;
        else if (ml === "draw")    result.draw    = yesProb;
      } else if (category === "goals") {
        const gl = classifyGoals(m.title);
        if      (gl === "over25") result.over25 = yesProb;
        else if (gl === "over35") result.over35 = yesProb;
      }
    }

    // Sort corners/cards by volume desc so highest-liquidity markets lead
    result.corners.sort((a, b) => b.volume - a.volume);
    result.cards.sort(  (a, b) => b.volume - a.volume);

    return result;
  } catch (e) {
    clearTimeout(timer);
    const name = (e as Error).name;
    if (name === "AbortError") {
      console.warn(`[polymarket] timeout after ${TIMEOUT_MS}ms for ${homeTeam} vs ${awayTeam}`);
    } else {
      console.warn(`[polymarket] fetch error: ${(e as Error).message}`);
    }
    return null;
  }
}
