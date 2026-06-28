import axios from "axios";
import { cacheAside, cacheFetchedAt } from "@/lib/cache";
import type {
  BookmakerOdds,
  CrossBookEdge,
  GameOddsData,
  GameOddsRow,
} from "@/lib/types/football";

export { lookupOddsRow } from "@/lib/utils/odds-lookup";

// ── Configuration ──────────────────────────────────────────────────────────────

const BASE_URL = "https://api.the-odds-api.com/v4";

// Sharp books — used as reference line for edge detection
const SHARP_BOOKS = ["fanduel", "draftkings", "betmgm", "pinnacle"];

const TTL = {
  wc:  24 * 60 * 60 * 1000, // 24 h — client caches in localStorage; server TTL just prevents duplicate fetches within same process restart
  all:  5 * 60 * 1000,
};

// ── Axios instance ─────────────────────────────────────────────────────────────

const oddsApi = axios.create({ baseURL: BASE_URL, timeout: 10_000 });

// ── Raw types ──────────────────────────────────────────────────────────────────

interface RawOutcome {
  name:   string;
  price:  number;
  point?: number; // totals markets (e.g. 2.5 for Over/Under 2.5)
}

interface RawBookmaker {
  key:    string;
  title:  string;
  markets: Array<{
    key:      string;
    outcomes: RawOutcome[];
  }>;
}

interface RawGame {
  id:            string;
  sport_key:     string;
  commence_time: string;
  home_team:     string;
  away_team:     string;
  bookmakers:    RawBookmaker[];
}

// ── Helpers ────────────────────────────────────────────────────────────────────

function avg(nums: number[]): number | null {
  if (nums.length === 0) return null;
  return parseFloat((nums.reduce((a, b) => a + b, 0) / nums.length).toFixed(3));
}

function normalizeTeam(name: string): string {
  return name.toLowerCase().trim();
}

function oddsKey(home: string, away: string): string {
  return `${normalizeTeam(home)}:${normalizeTeam(away)}`;
}

// ── Row extractor ──────────────────────────────────────────────────────────────

function extractRow(raw: RawGame): GameOddsRow {
  const homeOdds: number[]   = [];
  const drawOdds: number[]   = [];
  const awayOdds: number[]   = [];
  const over25Odds: number[] = [];
  const under25Odds: number[] = [];

  for (const bm of raw.bookmakers) {
    const h2h = bm.markets.find((m) => m.key === "h2h");
    if (h2h) {
      const home = h2h.outcomes.find((o) => o.name === raw.home_team);
      const away = h2h.outcomes.find((o) => o.name === raw.away_team);
      const draw = h2h.outcomes.find((o) => o.name === "Draw");
      if (home) homeOdds.push(home.price);
      if (away) awayOdds.push(away.price);
      if (draw) drawOdds.push(draw.price);
    }

    const totals = bm.markets.find((m) => m.key === "totals");
    if (totals) {
      const over  = totals.outcomes.find((o) => o.name === "Over"  && o.point != null && Math.abs(o.point - 2.5) < 0.01);
      const under = totals.outcomes.find((o) => o.name === "Under" && o.point != null && Math.abs(o.point - 2.5) < 0.01);
      if (over)  over25Odds.push(over.price);
      if (under) under25Odds.push(under.price);
    }
  }

  return {
    home:      avg(homeOdds),
    draw:      avg(drawOdds),
    away:      avg(awayOdds),
    over25:    avg(over25Odds),
    under25:   avg(under25Odds),
    bookCount: raw.bookmakers.length,
  };
}

// ── Full h2h parser (used by getOddsForGame / buildEdges) ─────────────────────

function parseGame(raw: RawGame): GameOddsData {
  const bookmakers: BookmakerOdds[] = [];

  for (const bm of raw.bookmakers) {
    const h2h = bm.markets.find((m) => m.key === "h2h");
    if (!h2h) continue;
    const home = h2h.outcomes.find((o) => o.name === raw.home_team);
    const away = h2h.outcomes.find((o) => o.name === raw.away_team);
    const draw = h2h.outcomes.find((o) => o.name === "Draw");
    if (!home || !away) continue;
    bookmakers.push({
      bookmaker:   bm.title,
      home:        home.price,
      draw:        draw?.price ?? null,
      away:        away.price,
      impliedHome: 1 / home.price,
      impliedDraw: draw ? 1 / draw.price : null,
      impliedAway: 1 / away.price,
    });
  }

  return {
    homeTeam:    raw.home_team,
    awayTeam:    raw.away_team,
    bookmakers,
    edges:       [],
    lastFetched: new Date().toISOString(),
  };
}

// ── Public API ─────────────────────────────────────────────────────────────────

/**
 * Fetches live WC odds (h2h + totals) and returns a map keyed by
 * "hometeam:awayteam" (lowercased). One API call, 10-min cache.
 */
export async function getWCOdds(): Promise<Record<string, GameOddsRow>> {
  return cacheAside("odds:wc:rows", TTL.wc, async () => {
    const key = process.env.ODDS_API_KEY ?? "";
    if (!key) {
      console.warn("[odds] ODDS_API_KEY not set — skipping odds fetch");
      return {};
    }

    try {
      const { data } = await oddsApi.get<RawGame[]>(
        "/sports/soccer_fifa_world_cup/odds",
        {
          params: {
            apiKey:     key,
            regions:    "us",
            markets:    "h2h,totals",
            oddsFormat: "decimal",
            dateFormat: "iso",
          },
        },
      );

      const map: Record<string, GameOddsRow> = {};
      for (const game of data) {
        map[oddsKey(game.home_team, game.away_team)] = extractRow(game);
      }

      console.log(`[odds] WC odds fetched: ${data.length} games`);
      return map;
    } catch (err) {
      console.error("[odds] getWCOdds failed:", err);
      return {};
    }
  });
}

/** Fetch odds for all soccer leagues (used by analysis pipeline). */
export const SOCCER_SPORTS: Record<string, string> = {
  soccer_fifa_world_cup:     "FIFA World Cup 2026",
  soccer_epl:                "English Premier League",
  soccer_usa_mls:            "MLS",
  soccer_uefa_champs_league: "UEFA Champions League",
  soccer_germany_bundesliga: "Bundesliga",
  soccer_spain_la_liga:      "La Liga",
  soccer_italy_serie_a:      "Serie A",
  soccer_france_ligue_one:   "Ligue 1",
};

export async function getAllSoccerOdds(): Promise<GameOddsData[]> {
  return cacheAside("odds:all_soccer", TTL.all, async () => {
    const key = process.env.ODDS_API_KEY ?? "";
    if (!key) return [];

    // Fetch all sport endpoints in parallel instead of sequentially
    const batches = await Promise.all(
      Object.keys(SOCCER_SPORTS).map(async (sport) => {
        try {
          const { data } = await oddsApi.get<RawGame[]>(`/sports/${sport}/odds`, {
            params: {
              apiKey:     key,
              regions:    "us",
              markets:    "h2h",
              oddsFormat: "decimal",
              dateFormat: "iso",
            },
          });
          return data.map(parseGame);
        } catch {
          return [] as GameOddsData[];
        }
      }),
    );
    return batches.flat();
  });
}

export async function getOddsForGame(
  homeTeam: string,
  awayTeam: string,
): Promise<GameOddsData | null> {
  const cacheKey = `odds:game:${homeTeam.toLowerCase()}:${awayTeam.toLowerCase()}`;
  return cacheAside(cacheKey, TTL.all, async () => {
    const all = await getAllSoccerOdds();
    const homeLower = homeTeam.toLowerCase();
    const awayLower = awayTeam.toLowerCase();
    return (
      all.find((g) => {
        const gh = g.homeTeam.toLowerCase();
        const ga = g.awayTeam.toLowerCase();
        const homeWords = homeLower.split(" ");
        const awayWords = awayLower.split(" ");
        return (
          homeWords.some((w) => w.length > 2 && gh.includes(w)) &&
          awayWords.some((w) => w.length > 2 && ga.includes(w))
        );
      }) ?? null
    );
  });
}

export function buildEdges(
  odds: GameOddsData,
  kalshiImpliedHome: number,
  kalshiImpliedAway: number,
  kalshiImpliedDraw: number | null,
): CrossBookEdge[] {
  const edges: CrossBookEdge[] = [];
  if (odds.bookmakers.length === 0) return edges;

  function sharpest(
    outcome: "home" | "draw" | "away",
  ): { prob: number; book: string } | null {
    let best: { prob: number; book: string } | null = null;
    for (const bm of odds.bookmakers) {
      const bookKey = bm.bookmaker.toLowerCase().replace(/\s+/g, "");
      if (!SHARP_BOOKS.some((s) => bookKey.includes(s))) continue;
      const prob =
        outcome === "home"
          ? bm.impliedHome
          : outcome === "away"
          ? bm.impliedAway
          : bm.impliedDraw;
      if (prob == null) continue;
      if (!best || prob < best.prob) best = { prob, book: bm.bookmaker };
    }
    return best;
  }

  const outcomes: Array<{ outcome: "home" | "draw" | "away"; kalshiImplied: number }> = [
    { outcome: "home", kalshiImplied: kalshiImpliedHome },
    { outcome: "away", kalshiImplied: kalshiImpliedAway },
  ];
  if (kalshiImpliedDraw !== null) {
    outcomes.push({ outcome: "draw", kalshiImplied: kalshiImpliedDraw });
  }

  for (const { outcome, kalshiImplied } of outcomes) {
    const sharp = sharpest(outcome);
    if (!sharp) continue;
    const edge = kalshiImplied - sharp.prob;
    edges.push({
      market:           "moneyline",
      outcome,
      kalshiImplied,
      sharpBookImplied: sharp.prob,
      sharpBook:        sharp.book,
      edge:             parseFloat(edge.toFixed(4)),
      isSoft:           edge > 0.02,
    });
  }

  return edges;
}

export const fetchedAt = {
  allSoccer: () => cacheFetchedAt("odds:all_soccer"),
  wc:        () => cacheFetchedAt("odds:wc:rows"),
};
