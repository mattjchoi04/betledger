import { NextRequest, NextResponse } from "next/server";
import { getFixtureById, getTeamLastNStats, getLineups, getInjuries, getH2H, fetchedAt as apfFetchedAt } from "@/lib/apis/apifootball";
import { getMarketsForGame, fetchedAt as kalshiFetchedAt } from "@/lib/apis/kalshi";
import { getOddsForGame, buildEdges, fetchedAt as oddsFetchedAt } from "@/lib/apis/odds";
import { getTeamStanding } from "@/lib/apis/standings";
import type { AggregatedGameData, RefereeStats } from "@/lib/types/football";

// ── Referee stats ─────────────────────────────────────────────────────────────
// API-Football doesn't expose a dedicated referee endpoint on the free plan.
// We derive a stub from the fixture's referee field.

function stubRefereeStats(name: string | null): RefereeStats | null {
  if (!name) return null;
  return {
    name,
    yellowCardsPerGame: null,
    redCardsPerGame:    null,
    penaltiesPerGame:   null,
    gamesOfficiated:    0,
  };
}

// ── Route handler ─────────────────────────────────────────────────────────────

export async function GET(
  _req: NextRequest,
  { params }: { params: { gameId: string } },
) {
  const fixtureId = parseInt(params.gameId, 10);
  if (isNaN(fixtureId)) {
    return NextResponse.json({ error: "gameId must be a numeric fixture ID" }, { status: 400 });
  }

  // Step 1: fixture — everything else depends on it
  const fixture = await getFixtureById(fixtureId);
  if (!fixture) {
    return NextResponse.json(
      { error: `Fixture ${fixtureId} not found. Check that RAPIDAPI_KEY is set and the fixture exists.` },
      { status: 404 },
    );
  }

  const homeId = fixture.homeTeam.id;
  const awayId = fixture.awayTeam.id;

  // Step 2: fetch everything in parallel
  const [
    homeStats,
    awayStats,
    lineups,
    injuries,
    h2h,
    kalshi,
    rawOdds,
    homeStanding,
    awayStanding,
  ] = await Promise.allSettled([
    getTeamLastNStats(homeId, 5),
    getTeamLastNStats(awayId, 5),
    getLineups(fixtureId),
    getInjuries(fixtureId),
    getH2H(homeId, awayId, fixtureId),
    getMarketsForGame(fixture.homeTeam.name, fixture.awayTeam.name),
    getOddsForGame(fixture.homeTeam.name, fixture.awayTeam.name),
    getTeamStanding(homeId),
    getTeamStanding(awayId),
  ]);

  function settled<T>(result: PromiseSettledResult<T>, fallback: T): T {
    return result.status === "fulfilled" ? result.value : fallback;
  }

  const kalshiData = settled(kalshi, null);
  let oddsData     = settled(rawOdds, null);

  // Build Kalshi–book edges when both sources are available
  if (oddsData && kalshiData) {
    const moneylines = kalshiData.markets.filter((m) => m.category === "moneyline");
    if (moneylines.length >= 2) {
      const homeMarket = moneylines.find((m) =>
        m.title.toLowerCase().includes(fixture.homeTeam.name.toLowerCase().split(" ")[0])
      );
      const awayMarket = moneylines.find((m) =>
        m.title.toLowerCase().includes(fixture.awayTeam.name.toLowerCase().split(" ")[0])
      );
      const drawMarket = moneylines.find((m) => m.title.toLowerCase().includes("draw"));

      if (homeMarket && awayMarket) {
        oddsData = {
          ...oddsData,
          edges: buildEdges(
            oddsData,
            homeMarket.impliedProbYes,
            awayMarket.impliedProbYes,
            drawMarket?.impliedProbYes ?? null,
          ),
        };
      }
    }
  }

  const homeStandingData = settled(homeStanding, { standing: null, group: [] });
  const awayStandingData = settled(awayStanding, { standing: null, group: [] });

  const today = new Date().toISOString().slice(0, 10);

  const result: AggregatedGameData = {
    fixture,
    homeStats:  settled(homeStats, null),
    awayStats:  settled(awayStats, null),
    lineups:    settled(lineups, { home: null, away: null, confirmed: false }),
    injuries:   settled(injuries, []),
    h2h:        settled(h2h, []),
    referee:    stubRefereeStats(fixture.referee),
    kalshi:     kalshiData,
    polymarket: null,
    odds:       oddsData,
    standings: {
      home:  homeStandingData.standing,
      away:  awayStandingData.standing,
      group: homeStandingData.group.length > 0 ? homeStandingData.group : awayStandingData.group,
    },
    dataFreshness: {
      fixtures: apfFetchedAt.fixtures(today),
      lineups:  apfFetchedAt.lineups(fixtureId),
      injuries: apfFetchedAt.injuries(fixtureId),
      h2h:      apfFetchedAt.h2h(homeId, awayId),
      kalshi:   kalshiFetchedAt.soccerMarkets(),
      odds:     oddsFetchedAt.allSoccer(),
    },
  };

  return NextResponse.json(result, {
    headers: {
      "Cache-Control": "no-store",
      "X-Data-Source": "betledger-aggregator",
    },
  });
}
