import { getStandings } from "@/lib/apis/apifootball";
import type { StandingEntry, MotivationTag } from "@/lib/types/football";

// FIFA World Cup 2026 — league ID in API-Football
const WORLD_CUP_LEAGUE_ID = 1;
const WORLD_CUP_SEASON    = 2026;

// 2026 WC format: 12 groups of 4 teams
// Top 2 advance automatically; best 8 third-place also advance (32 total)
const GAMES_PER_GROUP = 3;

// ── Motivation tagger ─────────────────────────────────────────────────────────

/**
 * Tag each team's situation given the full group standings.
 * Called after standings are fetched so we see everyone's points at once.
 */
function tagMotivation(entry: StandingEntry, groupStandings: StandingEntry[]): MotivationTag {
  const gamesLeft = GAMES_PER_GROUP - entry.played;
  const maxPoints = entry.points + gamesLeft * 3;

  // Sort group by points desc
  const sorted = [...groupStandings].sort((a, b) => {
    if (b.points !== a.points) return b.points - a.points;
    return b.goalDifference - a.goalDifference;
  });

  const myRank       = sorted.findIndex((s) => s.team.id === entry.team.id) + 1;
  const pointsBehind = myRank < 4 ? sorted[myRank].points : -Infinity; // next below

  // Already clinched top 2 with no games remaining
  if (myRank <= 2 && gamesLeft === 0) return "already_qualified";

  // Clinched already (even if they lose all remaining, rank stays ≤ 2)
  // Simplified: if third-place can't catch them at all
  if (myRank <= 2 && gamesLeft > 0) {
    const thirdPoints = sorted[2]?.points ?? 0;
    const thirdMax    = thirdPoints + gamesLeft * 3;
    if (thirdMax < entry.points) return "already_qualified";
  }

  // Eliminated: even winning all games can't reach 3rd place
  if (myRank === 4 && maxPoints < (sorted[2]?.points ?? 0)) return "dead_rubber";

  // Must win: a draw is not enough to stay in contention
  if (myRank >= 3 && maxPoints - 3 < (sorted[1]?.points ?? 0)) return "must_win";

  // Draw is sufficient
  if (myRank <= 2 && gamesLeft === 1 && pointsBehind < entry.points - 2) return "draw_ok";
  if (myRank <= 2) return "draw_ok";

  return "unknown";
}

// ── Public API ─────────────────────────────────────────────────────────────────

export async function getWorldCupStandings(): Promise<StandingEntry[][]> {
  const raw = await getStandings(WORLD_CUP_LEAGUE_ID, WORLD_CUP_SEASON);
  if (raw.length === 0) return [];

  // Tag motivation for each entry now that we have the full group
  return raw.map((group) =>
    group.map((entry) => ({
      ...entry,
      motivation: tagMotivation(entry, group),
    }))
  );
}

/** Find a team's standing across all groups. */
export async function getTeamStanding(teamId: number): Promise<{
  standing: StandingEntry | null;
  group: StandingEntry[];
}> {
  const groups = await getWorldCupStandings();
  for (const group of groups) {
    const found = group.find((e) => e.team.id === teamId);
    if (found) return { standing: found, group };
  }
  return { standing: null, group: [] };
}

export { WORLD_CUP_LEAGUE_ID, WORLD_CUP_SEASON };
