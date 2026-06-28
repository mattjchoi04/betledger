import { NextRequest, NextResponse } from "next/server";
import { getTodayFixtures } from "@/lib/apis/apifootball";
import type { Fixture } from "@/lib/types/football";

/**
 * GET /api/gamedata
 * Returns today's fixtures from API-Football.
 * Pass ?date=YYYY-MM-DD to fetch a specific date.
 */
export async function GET(req: NextRequest) {
  const date = req.nextUrl.searchParams.get("date") ?? undefined;

  try {
    const fixtures: Fixture[] = await getTodayFixtures(date);

    const summary = fixtures.map((f) => ({
      id:          f.id,
      kickoff:     f.date,
      status:      f.status.short,
      elapsed:     f.status.elapsed,
      competition: f.league.name,
      homeTeam:    f.homeTeam.name,
      awayTeam:    f.awayTeam.name,
      goalsHome:   f.goals.home,
      goalsAway:   f.goals.away,
      venue:       f.venue.name,
      detailsUrl:  `/api/gamedata/${f.id}`,
    }));

    return NextResponse.json({
      date:     date ?? new Date().toISOString().slice(0, 10),
      count:    summary.length,
      fixtures: summary,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Failed to fetch fixtures";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
