/**
 * ESPN public scoreboard API — no auth required.
 * GET https://site.api.espn.com/apis/site/v2/sports/soccer/fifa.world/scoreboard
 * Supports ?dates=YYYYMMDD for specific dates.
 */

import { cacheAside } from "@/lib/cache";
import type { Fixture } from "@/lib/types/football";

const BASE   = "https://site.api.espn.com/apis/site/v2/sports/soccer/fifa.world";
const TTL_MS = 60 * 1000; // 1 min — live scores update frequently

// ── ESPN raw types ─────────────────────────────────────────────────────────────

interface ESPNStatusType {
  name:        string; // "STATUS_SCHEDULED" | "STATUS_IN_PROGRESS" | "STATUS_HALFTIME" | "STATUS_FINAL" | ...
  state:       string; // "pre" | "in" | "post"
  completed:   boolean;
  description: string;
  detail:      string; // "6'" or "Final" or "7:00 PM ET"
  shortDetail: string;
}

interface ESPNTeam {
  id:               string;
  displayName:      string;
  shortDisplayName: string;
}

interface ESPNCompetitor {
  homeAway: "home" | "away";
  team:     ESPNTeam;
  score:    string; // "0" or "2" — string from ESPN
}

interface ESPNVenue {
  id:       string;
  fullName: string;
  address:  { city: string; country?: string };
}

interface ESPNCompetition {
  competitors: ESPNCompetitor[];
  venue?:      ESPNVenue;
}

interface ESPNEvent {
  id:           string;
  date:         string; // ISO: "2026-06-26T19:00Z"
  status:       { type: ESPNStatusType };
  competitions: ESPNCompetition[];
}

interface ESPNScoreboard {
  events:  ESPNEvent[];
  leagues: Array<{ name: string }>;
}

// ── Status mapping ─────────────────────────────────────────────────────────────

function parseStatus(st: ESPNStatusType): { short: string; long: string; elapsed: number | null } {
  const name   = st.name;
  const detail = st.shortDetail ?? "";

  if (name === "STATUS_FINAL" || name === "STATUS_FULL_TIME")
    return { short: "FT", long: "Match Finished", elapsed: null };

  if (name === "STATUS_HALFTIME")
    return { short: "HT", long: "Half Time", elapsed: 45 };

  if (
    name === "STATUS_IN_PROGRESS" ||
    name === "STATUS_FIRST_HALF"  ||
    name === "STATUS_SECOND_HALF"
  ) {
    const mins    = parseInt(detail.replace(/\D/g, ""), 10);
    const elapsed = isNaN(mins) ? null : mins;
    const short   = name === "STATUS_SECOND_HALF" || (elapsed != null && elapsed > 45) ? "2H" : "1H";
    return { short, long: "In Progress", elapsed };
  }

  if (name === "STATUS_END_OF_PERIOD")
    return { short: "HT", long: "Half Time", elapsed: 45 };

  if (name === "STATUS_CANCELED" || name === "STATUS_CANCELLED")
    return { short: "CANC", long: "Cancelled", elapsed: null };

  if (name === "STATUS_POSTPONED")
    return { short: "PST", long: "Postponed", elapsed: null };

  if (name === "STATUS_EXTRA_TIME")
    return { short: "ET", long: "Extra Time", elapsed: null };

  if (name === "STATUS_PENALTY")
    return { short: "P", long: "Penalties", elapsed: null };

  // Default: not started
  return { short: "NS", long: "Not Started", elapsed: null };
}

// ── Parser ─────────────────────────────────────────────────────────────────────

function parseEvent(ev: ESPNEvent): Fixture {
  const comp = ev.competitions[0];
  const home = comp.competitors.find((c) => c.homeAway === "home");
  const away = comp.competitors.find((c) => c.homeAway === "away");

  const status = parseStatus(ev.status.type);

  const goalsHome = home?.score != null ? parseInt(home.score, 10) : null;
  const goalsAway = away?.score != null ? parseInt(away.score, 10) : null;

  return {
    id:      parseInt(ev.id, 10),
    referee: null,
    date:    ev.date,
    venue: {
      id:   comp.venue ? parseInt(comp.venue.id, 10) : null,
      name: comp.venue?.fullName ?? null,
      city: comp.venue?.address.city ?? null,
    },
    status,
    homeTeam: {
      id:   parseInt(home?.team.id ?? "0", 10),
      name: home?.team.displayName ?? "TBD",
    },
    awayTeam: {
      id:   parseInt(away?.team.id ?? "0", 10),
      name: away?.team.displayName ?? "TBD",
    },
    league: {
      id:      1,
      name:    "FIFA World Cup 2026",
      country: "World",
      season:  2026,
      round:   null,
    },
    goals: {
      home: status.short === "NS" ? null : goalsHome,
      away: status.short === "NS" ? null : goalsAway,
    },
  };
}

// ── Public API ─────────────────────────────────────────────────────────────────

/**
 * Fetches WC fixtures from ESPN.
 * @param date - YYYY-MM-DD (optional; defaults to today)
 */
export async function getESPNFixtures(date?: string): Promise<Fixture[]> {
  const cacheKey = `espn:wc:${date ?? "today"}`;

  return cacheAside(cacheKey, TTL_MS, async () => {
    try {
      // ESPN uses YYYYMMDD with no hyphens
      const dateParam = date ? `?dates=${date.replace(/-/g, "")}` : "";
      const url       = `${BASE}/scoreboard${dateParam}`;

      const res = await fetch(url, {
        headers: { "User-Agent": "BetLedger/1.0" },
        // Bypass Next.js fetch cache — we use our own TTL cache
        cache: "no-store",
      });

      if (!res.ok) {
        console.error(`[espn] scoreboard fetch failed: ${res.status}`);
        return [];
      }

      const data: ESPNScoreboard = await res.json();
      return (data.events ?? []).map(parseEvent);
    } catch (err) {
      console.error("[espn] scoreboard error:", err);
      return [];
    }
  });
}
