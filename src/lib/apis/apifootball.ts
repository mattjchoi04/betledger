import axios from "axios";
import { cacheAside, cacheFetchedAt } from "@/lib/cache";
import { getESPNFixtures } from "@/lib/apis/espn";
import type {
  Fixture,
  TeamFormStats,
  Lineups,
  LineupPlayer,
  TeamLineup,
  PlayerInjury,
  H2HMatch,
  StandingEntry,
} from "@/lib/types/football";

// ── Configuration ──────────────────────────────────────────────────────────────

const BASE_URL = "https://sofascore.p.rapidapi.com";

const TTL = {
  fixtures:  1  * 60 * 1000,  // 1 min — ESPN updates live scores every minute
  lineups:   2  * 60 * 1000,
  teamStats: 30 * 60 * 1000,
  injuries:  10 * 60 * 1000,
  h2h:       60 * 60 * 1000,
  standings: 10 * 60 * 1000,
};

// ── Axios instance ─────────────────────────────────────────────────────────────

const client = axios.create({
  baseURL: BASE_URL,
  timeout: 12_000,
});

// Read the key per-request so it is always resolved from the live env,
// not frozen at module-initialization time.
async function get<T>(path: string): Promise<T> {
  const key = process.env.RAPIDAPI_KEY ?? "";
  const { data } = await client.get<T>(path, {
    headers: {
      "x-rapidapi-host": "sofascore.p.rapidapi.com",
      "x-rapidapi-key":  key,
    },
  });
  return data;
}

// ── Sofascore raw types ────────────────────────────────────────────────────────

interface SofaTeam {
  id: number;
  name: string;
  slug?: string;
  shortName?: string;
}

interface SofaTournament {
  name: string;
  slug?: string;
  category?: { name: string; slug?: string; id?: number };
  uniqueTournament?: { name: string; slug?: string; id?: number };
}

interface SofaScore {
  current: number | null;
  display?: number | null;
  period1?: number | null;
  period2?: number | null;
  normaltime?: number | null;
}

interface SofaStatus {
  code: number;
  description: string;
  type: string;
}

interface SofaVenue {
  id?: number;
  name: string;
  city?: { name: string };
}

interface SofaReferee {
  id?: number;
  name: string;
}

interface SofaEvent {
  id: number;
  slug?: string;
  tournament: SofaTournament;
  season?: { id: number; name: string };
  roundInfo?: { round?: number; name?: string };
  status: SofaStatus;
  homeTeam: SofaTeam;
  awayTeam: SofaTeam;
  homeScore: SofaScore;
  awayScore: SofaScore;
  time?: {
    played?: number | null;
    currentPeriodStartTimestamp?: number | null;
    periodLength?: number;
  };
  startTimestamp: number;
  venue?: SofaVenue;
  referee?: SofaReferee;
  winnerCode?: number | null;
}

interface SofaLineupPlayer {
  player: { id: number; name: string; slug?: string };
  position?: string;
  jerseyNumber?: string;
  substitute: boolean;
  statistics?: Record<string, unknown>;
}

interface SofaLineupTeam {
  players: SofaLineupPlayer[];
  formation?: string | null;
  team?: SofaTeam;
  supportStaff?: Array<{ type: string; staff: { id: number; name: string } }>;
}

// ── Status / position helpers ──────────────────────────────────────────────────

function sofaStatusToShort(status: SofaStatus, elapsed: number | null): { short: string; long: string } {
  switch (status.code) {
    case 0:   return { short: "NS",   long: "Not Started" };
    case 6:   return { short: "1H",   long: "First Half" };
    case 7:   return { short: "HT",   long: "Half Time" };
    case 8:   return { short: "2H",   long: "Second Half" };
    case 9:   return { short: "ET",   long: "Extra Time" };
    case 10:  return { short: "P",    long: "Penalties" };
    case 100: return { short: "FT",   long: "Match Finished" };
    case 110: return { short: "AET",  long: "After Extra Time" };
    case 120: return { short: "PEN",  long: "After Penalties" };
    case 31:
    case 60:  return { short: "CANC", long: "Cancelled" };
    case 32:
    case 70:  return { short: "PST",  long: "Postponed" };
    default:
      if (status.type === "inprogress") return { short: elapsed != null && elapsed <= 45 ? "1H" : "2H", long: "In Progress" };
      if (status.type === "halftime")   return { short: "HT",   long: "Half Time" };
      if (status.type === "finished")   return { short: "FT",   long: "Match Finished" };
      if (status.type === "cancelled")  return { short: "CANC", long: "Cancelled" };
      if (status.type === "postponed")  return { short: "PST",  long: "Postponed" };
      return { short: "NS", long: status.description };
  }
}

function sofaElapsed(event: SofaEvent): number | null {
  const played = event.time?.played ?? null;
  if (played == null) return null;
  if (event.status.code === 8) return played + 45;
  return played;
}

function mapPosition(pos: string): "G" | "D" | "M" | "F" | null {
  const p = pos.toUpperCase();
  if (p === "G" || p === "GK" || p.startsWith("GOAL")) return "G";
  if (p === "D" || p.startsWith("DEF"))                 return "D";
  if (p === "M" || p.startsWith("MID"))                 return "M";
  if (p === "F" || p.startsWith("FOR") || p === "ATT")  return "F";
  return null;
}

// ── World Cup filter ───────────────────────────────────────────────────────────

// Sofascore FIFA World Cup tournament IDs (any of these is a match)
const WC_TOURNAMENT_IDS = new Set([16, 17, 36765, 36766, 1]);

function isWorldCup(event: SofaEvent): boolean {
  const utId    = event.tournament?.uniqueTournament?.id;
  const utName  = (event.tournament?.uniqueTournament?.name ?? "").toLowerCase();
  const tName   = (event.tournament?.name ?? "").toLowerCase();
  const catName = (event.tournament?.category?.name ?? "").toLowerCase();

  if (utId != null && WC_TOURNAMENT_IDS.has(utId)) return true;
  if (utName.includes("world cup") || tName.includes("world cup")) return true;
  if (utName.includes("coupe du monde") || tName.includes("coupe du monde")) return true;
  if (catName.includes("world")) return true;
  return false;
}

// ── Parse helpers ──────────────────────────────────────────────────────────────

function parseEvent(e: SofaEvent): Fixture {
  const elapsed  = sofaElapsed(e);
  const statuses = sofaStatusToShort(e.status, elapsed);
  const date     = new Date(e.startTimestamp * 1000).toISOString();
  const round    = e.roundInfo?.name ?? (e.roundInfo?.round ? `Round ${e.roundInfo.round}` : null);

  return {
    id:      e.id,
    referee: e.referee?.name ?? null,
    date,
    venue: {
      id:   e.venue?.id ?? null,
      name: e.venue?.name ?? null,
      city: e.venue?.city?.name ?? null,
    },
    status: {
      long:    statuses.long,
      short:   statuses.short,
      elapsed,
    },
    homeTeam: { id: e.homeTeam.id, name: String(e.homeTeam.name ?? "") },
    awayTeam: { id: e.awayTeam.id, name: String(e.awayTeam.name ?? "") },
    league: {
      id:      e.tournament?.uniqueTournament?.id ?? 1,
      name:    e.tournament?.uniqueTournament?.name ?? e.tournament?.name ?? "FIFA World Cup 2026",
      country: e.tournament?.category?.name ?? "World",
      season:  parseInt(e.season?.name?.slice(0, 4) ?? "2026", 10) || 2026,
      round,
    },
    goals: {
      home: e.homeScore.current,
      away: e.awayScore.current,
    },
  };
}

function parseSofaLineupTeam(data: SofaLineupTeam): TeamLineup {
  const starters = data.players.filter((p) => !p.substitute);
  const subs     = data.players.filter((p) => p.substitute);

  const mapPlayer = (p: SofaLineupPlayer): LineupPlayer => ({
    id:     p.player.id,
    name:   p.player.name,
    number: p.jerseyNumber ? parseInt(p.jerseyNumber, 10) || null : null,
    pos:    mapPosition(p.position ?? ""),
    grid:   null,
  });

  const manager = data.supportStaff?.find((s) => s.type === "manager");

  return {
    team:        { id: data.team?.id ?? 0, name: data.team?.name ?? "" },
    formation:   data.formation ?? null,
    startXI:     starters.map(mapPlayer),
    substitutes: subs.map(mapPlayer),
    coach:       manager ? { id: manager.staff.id, name: manager.staff.name } : null,
  };
}

// ── Static fallback fixtures ───────────────────────────────────────────────────

async function getStaticFixtures(): Promise<Fixture[]> {
  try {
    const mod = await import("@/data/worldcup-fixtures.json");
    return (mod.default ?? mod) as unknown as Fixture[];
  } catch {
    return [];
  }
}

// ── Public API ─────────────────────────────────────────────────────────────────

export async function getTodayFixtures(date?: string): Promise<Fixture[]> {
  const d = date ?? new Date().toISOString().slice(0, 10);

  // ESPN is the primary source — free, no key required, real-time WC data.
  // Sofascore is attempted first only if the key is available and ESPN returns nothing.
  // Static JSON is the final fallback.
  return cacheAside(`fixtures:${d}`, TTL.fixtures, async () => {
    // 1. Try Sofascore (only when RapidAPI key is present)
    const rapidKey = process.env.RAPIDAPI_KEY ?? "";
    if (rapidKey) {
      try {
        const data = await get<{ events?: SofaEvent[] }>(
          `/sport/football/scheduled-events/${d}`,
        );
        const events   = data.events ?? [];
        const wcEvents = events.filter(isWorldCup).map(parseEvent);
        if (wcEvents.length > 0) {
          console.log(`[apifootball] Sofascore: ${wcEvents.length} WC fixtures for ${d}`);
          return wcEvents;
        }
        if (events.length > 0) {
          console.warn(`[apifootball] Sofascore returned ${events.length} events but none matched WC filter. Falling through to ESPN.`);
        }
      } catch (err) {
        console.warn("[apifootball] Sofascore failed, falling through to ESPN:", (err as Error).message);
      }
    }

    // 2. ESPN public scoreboard (no auth)
    try {
      const espnFixtures = await getESPNFixtures(d);
      if (espnFixtures.length > 0) {
        console.log(`[apifootball] ESPN: ${espnFixtures.length} WC fixtures for ${d}`);
        return espnFixtures;
      }
    } catch (err) {
      console.warn("[apifootball] ESPN failed:", (err as Error).message);
    }

    // 3. Static JSON fallback
    console.warn(`[apifootball] All live sources failed for ${d} — using static fallback`);
    const all = await getStaticFixtures();
    return all.filter((f) => f.date.startsWith(d));
  });
}

export async function getFixtureById(fixtureId: number): Promise<Fixture | null> {
  return cacheAside(`fixture:by:id:${fixtureId}`, TTL.fixtures, async () => {
    // 1. Try Sofascore (only when key is present)
    const rapidKey = process.env.RAPIDAPI_KEY ?? "";
    if (rapidKey) {
      try {
        const data = await get<{ event: SofaEvent }>(`/event/${fixtureId}`);
        if (data.event) return parseEvent(data.event);
      } catch { /* fall through */ }
    }

    // 2. Search ESPN cached fixtures for today, yesterday, and tomorrow — in parallel
    const dates = [-1, 0, 1].map((offset) => {
      const d = new Date(Date.now() + offset * 86_400_000);
      return d.toISOString().slice(0, 10);
    });
    const espnResults = await Promise.all(dates.map((d) => getESPNFixtures(d)));
    for (const fixtures of espnResults) {
      const match = fixtures.find((f) => f.id === fixtureId);
      if (match) return match;
    }

    // 3. Static JSON fallback
    const all = await getStaticFixtures();
    return all.find((f) => f.id === fixtureId) ?? null;
  });
}

export async function getLineups(fixtureId: number): Promise<Lineups> {
  return cacheAside(`sofa:lineups:${fixtureId}`, TTL.lineups, async () => {
    const key = process.env.RAPIDAPI_KEY ?? "";
    if (!key) return { home: null, away: null, confirmed: false };

    try {
      const data = await get<{
        home: SofaLineupTeam & { team?: SofaTeam };
        away: SofaLineupTeam & { team?: SofaTeam };
        confirmed?: boolean;
      }>(`/event/${fixtureId}/lineups`);

      return {
        home:      data.home ? parseSofaLineupTeam(data.home) : null,
        away:      data.away ? parseSofaLineupTeam(data.away) : null,
        confirmed: data.confirmed ?? (!!data.home?.players?.length && !!data.away?.players?.length),
      };
    } catch {
      return { home: null, away: null, confirmed: false };
    }
  });
}

export async function getTeamLastNStats(_teamId: number, _n = 5): Promise<TeamFormStats | null> {
  return null;
}

export async function getInjuries(_fixtureId: number): Promise<PlayerInjury[]> {
  return [];
}

export async function getH2H(team1Id: number, team2Id: number, fixtureId?: number): Promise<H2HMatch[]> {
  if (!fixtureId) return [];

  const key = [team1Id, team2Id].sort().join("-");
  return cacheAside(`sofa:h2h:${key}`, TTL.h2h, async () => {
    const apiKey = process.env.RAPIDAPI_KEY ?? "";
    if (!apiKey) return [];

    try {
      const data = await get<{ events?: SofaEvent[] }>(`/event/${fixtureId}/h2h`);
      return (data.events ?? []).map((e) => {
        const gh = e.homeScore.current ?? 0;
        const ga = e.awayScore.current ?? 0;
        const winner: "home" | "away" | "draw" = gh > ga ? "home" : gh < ga ? "away" : "draw";
        return {
          fixtureId: e.id,
          date:      new Date(e.startTimestamp * 1000).toISOString(),
          league:    { id: e.tournament?.uniqueTournament?.id ?? 0, name: e.tournament?.name ?? "" },
          homeTeam:  { id: e.homeTeam.id, name: e.homeTeam.name },
          awayTeam:  { id: e.awayTeam.id, name: e.awayTeam.name },
          goalsHome: gh,
          goalsAway: ga,
          winner,
        };
      });
    } catch {
      return [];
    }
  });
}

export async function getStandings(_leagueId: number, _season: number): Promise<StandingEntry[][]> {
  return [];
}

export const fetchedAt = {
  fixtures: (date: string) => cacheFetchedAt(`sofa:fixtures:${date}`),
  lineups:  (id: number)   => cacheFetchedAt(`sofa:lineups:${id}`),
  injuries: (_id: number)  => null,
  h2h:      (a: number, b: number) => cacheFetchedAt(`sofa:h2h:${[a, b].sort().join("-")}`),
};
