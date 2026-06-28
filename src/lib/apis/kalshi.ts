import axios from "axios";
import { cacheAside, cacheFetchedAt } from "@/lib/cache";
import type { KalshiMarket, KalshiGameMarkets, KalshiMarketCategory } from "@/lib/types/football";

// ── Configuration ──────────────────────────────────────────────────────────────

const BASE_URL   = "https://api.elections.kalshi.com/trade-api/v2";
const KALSHI_KEY = process.env.KALSHI_API_KEY ?? "";

const TTL = {
  markets:   60 * 1000,         // 60 seconds — live prices
  eventList: 5  * 60 * 1000,    // 5 min — event discovery
};

// Soccer-related keywords used to identify markets
const SOCCER_KEYWORDS = [
  "soccer", "football", "fifa", "mls", "premier league", "champions league",
  "world cup", "bundesliga", "serie a", "la liga", "ligue 1", "epl",
];

// ── Axios instance ─────────────────────────────────────────────────────────────

const kalshi = axios.create({
  baseURL: BASE_URL,
  timeout: 10_000,
  headers: KALSHI_KEY
    ? { "Authorization": `Bearer ${KALSHI_KEY}` }
    : {},
});

// ── Raw Kalshi types (internal) ───────────────────────────────────────────────

interface RawKalshiMarket {
  ticker: string;
  event_ticker: string;
  market_type: string;
  title: string;
  subtitle: string;
  yes_ask: number;
  yes_bid: number;
  no_ask: number;
  no_bid: number;
  volume: number;
  volume_24h: number;
  open_interest: number;
  expiration_time: string;
  status: string;
}

interface KalshiMarketsResponse {
  markets: RawKalshiMarket[];
  cursor?: string;
}

// ── Categorisation ─────────────────────────────────────────────────────────────

function categoriseMarket(title: string, subtitle: string): KalshiMarketCategory {
  const text = `${title} ${subtitle}`.toLowerCase();
  if (/win|draw|moneyline|match result/.test(text) && !/corner|card|goal/.test(text)) return "moneyline";
  if (/total goal|over|under|goals in/.test(text)) return "totalGoals";
  if (/btts|both team.* scor/.test(text)) return "btts";
  if (/corner/.test(text)) return "corners";
  if (/card|yellow|red/.test(text)) return "cards";
  if (/half.time|full.time|ht\/ft|htft/.test(text)) return "htft";
  if (/player|scorer|goal.*by/.test(text)) return "playerProp";
  if (/spread|handicap|asian/.test(text)) return "spread";
  return "other";
}

// ── Parsers ────────────────────────────────────────────────────────────────────

function parseMarket(raw: RawKalshiMarket): KalshiMarket {
  const yesAsk = raw.yes_ask ?? 50;
  const yesBid = raw.yes_bid ?? 50;
  const midCents = (yesAsk + yesBid) / 2;
  return {
    ticker:        raw.ticker,
    title:         raw.title,
    subtitle:      raw.subtitle ?? "",
    category:      categoriseMarket(raw.title, raw.subtitle ?? ""),
    yesAsk,
    yesBid,
    noAsk:         raw.no_ask ?? (100 - yesBid),
    noBid:         raw.no_bid ?? (100 - yesAsk),
    impliedProbYes: midCents / 100,
    volume24h:     raw.volume_24h ?? 0,
    openInterest:  raw.open_interest ?? 0,
    expiresAt:     raw.expiration_time,
  };
}

function isSoccerMarket(ticker: string, title: string): boolean {
  const text = `${ticker} ${title}`.toLowerCase();
  return SOCCER_KEYWORDS.some((kw) => text.includes(kw));
}

// ── Public API ─────────────────────────────────────────────────────────────────

/** Fetch all open soccer markets from Kalshi. */
export async function getSoccerMarkets(): Promise<KalshiMarket[]> {
  return cacheAside("kalshi:soccer_markets", TTL.markets, async () => {
    if (!KALSHI_KEY) return [];

    // Paginate through open markets
    const markets: KalshiMarket[] = [];
    let cursor: string | undefined;

    do {
      const params: Record<string, string | number> = { status: "open", limit: 200 };
      if (cursor) params.cursor = cursor;

      const { data } = await kalshi.get<KalshiMarketsResponse>("/markets", { params });
      const raw = data.markets ?? [];

      for (const m of raw) {
        if (isSoccerMarket(m.ticker, m.title)) {
          markets.push(parseMarket(m));
        }
      }

      cursor = data.cursor;
      // Stop after 5 pages to avoid rate limits
    } while (cursor && markets.length < 1000);

    return markets;
  });
}

/** Group markets by approximate home vs away team match. */
export async function getMarketsForGame(
  homeTeam: string,
  awayTeam: string,
): Promise<KalshiGameMarkets | null> {
  const cacheKey = `kalshi:game:${homeTeam.toLowerCase()}:${awayTeam.toLowerCase()}`;
  return cacheAside(cacheKey, TTL.markets, async () => {
    const all = await getSoccerMarkets();
    if (all.length === 0) return null;

    const homeLower = homeTeam.toLowerCase();
    const awayLower = awayTeam.toLowerCase();

    // Heuristic: find markets whose title/ticker contains both team names
    const matched = all.filter((m) => {
      const text = `${m.ticker} ${m.title} ${m.subtitle}`.toLowerCase();
      const homeWords = homeLower.split(" ");
      const awayWords = awayLower.split(" ");
      const hasHome = homeWords.some((w) => w.length > 2 && text.includes(w));
      const hasAway = awayWords.some((w) => w.length > 2 && text.includes(w));
      return hasHome && hasAway;
    });

    if (matched.length === 0) return null;

    // Guess kickoff from earliest expiration
    const sorted = [...matched].sort(
      (a, b) => new Date(a.expiresAt).getTime() - new Date(b.expiresAt).getTime(),
    );
    const kickoff = sorted[0].expiresAt;

    // Try to derive event ticker from first market
    const eventTicker = matched[0].ticker.split("-").slice(0, -1).join("-") || matched[0].ticker;

    return {
      eventTicker,
      homeTeam,
      awayTeam,
      kickoff,
      markets: matched,
      lastFetched: new Date().toISOString(),
    };
  });
}

export const fetchedAt = {
  soccerMarkets: () => cacheFetchedAt("kalshi:soccer_markets"),
};
