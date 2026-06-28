import type { GameOddsRow } from "@/lib/types/football";

function normalizeTeam(name: string): string {
  return name.toLowerCase().trim();
}

function oddsKey(home: string, away: string): string {
  return `${normalizeTeam(home)}:${normalizeTeam(away)}`;
}

/**
 * Look up pre-fetched odds for a specific fixture.
 * Handles home/away ordering mismatches between ESPN and The Odds API.
 */
export function lookupOddsRow(
  oddsMap: Record<string, GameOddsRow>,
  homeTeam: string,
  awayTeam: string,
): GameOddsRow | null {
  // Direct match
  const k1 = oddsKey(homeTeam, awayTeam);
  if (oddsMap[k1]) return oddsMap[k1];

  // Reversed ordering — swap home/away moneyline but keep totals
  const k2 = oddsKey(awayTeam, homeTeam);
  if (oddsMap[k2]) {
    const r = oddsMap[k2];
    return { ...r, home: r.away, away: r.home };
  }

  // Fuzzy: first word of each team name
  const homeWord = normalizeTeam(homeTeam).split(" ")[0];
  const awayWord = normalizeTeam(awayTeam).split(" ")[0];
  for (const [k, row] of Object.entries(oddsMap)) {
    const [kHome = "", kAway = ""] = k.split(":");
    if (kHome.startsWith(homeWord) && kAway.startsWith(awayWord)) return row;
    if (kHome.startsWith(awayWord) && kAway.startsWith(homeWord)) {
      return { ...row, home: row.away, away: row.home };
    }
  }

  return null;
}
