// ── Core primitives ────────────────────────────────────────────────────────────

export interface Venue {
  id: number | null;
  name: string | null;
  city: string | null;
}

export interface Team {
  id: number;
  name: string;
  logo?: string | null;
}

export interface League {
  id: number;
  name: string;
  country: string;
  season: number;
  round: string | null;
}

export interface FixtureStatus {
  long: string;
  short: string; // "NS" | "1H" | "HT" | "2H" | "FT" | "AET" | "PEN" | "CANC"
  elapsed: number | null;
}

// ── Fixture ────────────────────────────────────────────────────────────────────

export interface Fixture {
  id: number;
  referee: string | null;
  date: string; // ISO 8601
  venue: Venue;
  status: FixtureStatus;
  homeTeam: Team;
  awayTeam: Team;
  league: League;
  goals: { home: number | null; away: number | null };
}

// ── Lineups ────────────────────────────────────────────────────────────────────

export interface LineupPlayer {
  id: number;
  name: string;
  number: number | null;
  pos: string | null; // "G" | "D" | "M" | "F"
  grid: string | null; // "row:col" — e.g. "1:1"
}

export interface TeamLineup {
  team: Team;
  formation: string | null; // "4-3-3"
  startXI: LineupPlayer[];
  substitutes: LineupPlayer[];
  coach: { id: number; name: string } | null;
}

export interface Lineups {
  home: TeamLineup | null;
  away: TeamLineup | null;
  confirmed: boolean;
}

// ── Team stats (last-N-games) ──────────────────────────────────────────────────

export interface TeamFormStats {
  teamId: number;
  teamName: string;
  matchesAnalyzed: number;
  wins: number;
  draws: number;
  losses: number;
  goalsScored: number;
  goalsConceded: number;
  /** Average xG per game — null when not provided by API plan */
  xG: number | null;
  xGA: number | null;
  shotsPerGame: number | null;
  shotsOnTargetPerGame: number | null;
  cornersPerGame: number | null;
  yellowCardsPerGame: number | null;
  redCardsPerGame: number | null;
  /** Fraction 0–1: both teams scored in X of last N games */
  bttsRate: number | null;
  /** Fraction 0–1: total goals > 2.5 in X of last N games */
  over2_5Rate: number | null;
  /** "WWLDW" — most recent on right */
  form: string;
}

// ── Injuries / suspensions ─────────────────────────────────────────────────────

export interface PlayerInjury {
  player: { id: number; name: string; photo?: string };
  team: Team;
  type: "Injury" | "Suspension";
  reason: string;
}

// ── Head-to-head ───────────────────────────────────────────────────────────────

export interface H2HMatch {
  fixtureId: number;
  date: string;
  league: { id: number; name: string };
  homeTeam: Team;
  awayTeam: Team;
  goalsHome: number;
  goalsAway: number;
  winner: "home" | "away" | "draw";
}

// ── Referee ────────────────────────────────────────────────────────────────────

export interface RefereeStats {
  name: string;
  yellowCardsPerGame: number | null;
  redCardsPerGame: number | null;
  penaltiesPerGame: number | null;
  gamesOfficiated: number;
}

// ── Standings ──────────────────────────────────────────────────────────────────

export type MotivationTag =
  | "must_win"
  | "draw_ok"
  | "already_qualified"
  | "dead_rubber"
  | "unknown";

export interface StandingEntry {
  rank: number;
  team: Team;
  group: string | null;
  points: number;
  played: number;
  won: number;
  drawn: number;
  lost: number;
  goalsFor: number;
  goalsAgainst: number;
  goalDifference: number;
  form: string;
  motivation: MotivationTag;
}

// ── Kalshi markets ─────────────────────────────────────────────────────────────

export type KalshiMarketCategory =
  | "moneyline"
  | "totalGoals"
  | "spread"
  | "btts"
  | "corners"
  | "cards"
  | "htft"
  | "playerProp"
  | "other";

export interface KalshiMarket {
  ticker: string;
  title: string;
  subtitle: string;
  category: KalshiMarketCategory;
  /** Cents 0–100 (Kalshi's native format) */
  yesAsk: number;
  yesBid: number;
  noAsk: number;
  noBid: number;
  /** Mid-price as fraction 0–1 */
  impliedProbYes: number;
  volume24h: number;
  openInterest: number;
  expiresAt: string;
}

export interface KalshiGameMarkets {
  eventTicker: string;
  homeTeam: string;
  awayTeam: string;
  kickoff: string;
  markets: KalshiMarket[];
  lastFetched: string;
}

// ── Polymarket odds ────────────────────────────────────────────────────────────

export type PolymarketCategory = "moneyline" | "goals" | "corners" | "cards" | "other";

export interface PolymarketMarket {
  slug:     string;
  title:    string;
  yesProb:  number; // 0–1 implied probability for YES outcome
  volume:   number;
  category: PolymarketCategory;
}

export interface PolymarketOdds {
  homeTeam: string;
  awayTeam: string;
  // convenience quick-access (moneyline / goals)
  homeWin:  number | null;
  awayWin:  number | null;
  draw:     number | null;
  over25:   number | null;
  over35:   number | null;
  // all verified markets, categorised
  markets:  PolymarketMarket[]; // all
  corners:  PolymarketMarket[]; // category === "corners"
  cards:    PolymarketMarket[]; // category === "cards"
}

// ── Odds row (per-game, pre-aggregated from The Odds API) ─────────────────────

export interface GameOddsRow {
  home:      number | null; // decimal odds for home win
  draw:      number | null;
  away:      number | null; // decimal odds for away win
  over25:    number | null; // decimal odds Over 2.5 goals
  under25:   number | null;
  bookCount: number;        // how many books contributed
}

// ── Odds API ───────────────────────────────────────────────────────────────────

export interface BookmakerOdds {
  bookmaker: string;
  /** Decimal odds */
  home: number;
  draw: number | null;
  away: number;
  /** Implied probabilities (1/decimal, no vig removal) */
  impliedHome: number;
  impliedDraw: number | null;
  impliedAway: number;
}

export interface CrossBookEdge {
  market: string;
  outcome: "home" | "draw" | "away";
  kalshiImplied: number;
  sharpBookImplied: number;
  sharpBook: string;
  edge: number; // fraction — kalshi minus sharp
  isSoft: boolean; // true when Kalshi is priced better than sharp lines
}

export interface GameOddsData {
  homeTeam: string;
  awayTeam: string;
  bookmakers: BookmakerOdds[];
  edges: CrossBookEdge[];
  lastFetched: string;
}

// ── Aggregated game data ───────────────────────────────────────────────────────

export interface AggregatedGameData {
  fixture: Fixture;
  homeStats: TeamFormStats | null;
  awayStats: TeamFormStats | null;
  lineups: Lineups;
  injuries: PlayerInjury[];
  h2h: H2HMatch[];
  referee: RefereeStats | null;
  kalshi: KalshiGameMarkets | null;
  polymarket: PolymarketOdds | null;
  odds: GameOddsData | null;
  standings: {
    home: StandingEntry | null;
    away: StandingEntry | null;
    group: StandingEntry[];
  };
  dataFreshness: Record<string, string | null>; // source → ISO fetchedAt
}

// ── Cache / freshness ──────────────────────────────────────────────────────────

export type FreshnessStatus = "fresh" | "stale" | "old" | "unavailable";

export interface DataSourceStatus {
  source: string;
  lastFetched: string | null; // ISO
  status: FreshnessStatus;
  /** Age in seconds, or null if never fetched */
  ageSeconds: number | null;
}

export interface DataStatusResponse {
  sources: DataSourceStatus[];
  generatedAt: string;
}
