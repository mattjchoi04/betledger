import { NextRequest, NextResponse } from "next/server";
import {
  getFixtureById,
  getTeamLastNStats,
  getLineups,
  getInjuries,
  getH2H,
} from "@/lib/apis/apifootball";
import { getPolymarketOdds } from "@/lib/apis/polymarket";
import { getRefereeForFixture } from "@/lib/apis/footballdata";
import { getOddsForGame, buildEdges, getWCOdds } from "@/lib/apis/odds";
import { lookupOddsRow } from "@/lib/utils/odds-lookup";
import { getTeamStanding } from "@/lib/apis/standings";
import { buildAnalysisPrompt, parseAnalysisResponse } from "@/lib/prompt";
import { createClient } from "@/utils/supabase/server";
import { cookies } from "next/headers";
import type { AggregatedGameData } from "@/lib/types/football";
import type { AnalysisResult, PicksAnalysis } from "@/lib/types/analysis";
import type { Confidence, MotivationTag as DbMotivationTag } from "@/lib/types";

// ── Motivation conversion ──────────────────────────────────────────────────────

function toDbMotivation(m: string | undefined | null): DbMotivationTag | null {
  switch (m) {
    case "must_win":          return "Must Win";
    case "draw_ok":           return "Draw OK";
    case "dead_rubber":       return "Dead Rubber";
    case "already_qualified": return "Draw OK";
    default:                  return null;
  }
}

// ── Claude call ───────────────────────────────────────────────────────────────

async function callClaude(prompt: string): Promise<PicksAnalysis> {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) throw new Error("ANTHROPIC_API_KEY is not set");

  const controller = new AbortController();
  const safetyTimeout = setTimeout(() => controller.abort(), 90_000);

  let res: Response;
  try {
    res = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      signal: controller.signal,
      headers: {
        "anthropic-version": "2023-06-01",
        "content-type":      "application/json",
        "x-api-key":         apiKey,
      },
      body: JSON.stringify({
        model:      "claude-sonnet-4-6",
        max_tokens: 4096,
        messages: [{ role: "user", content: prompt }],
      }),
    });
  } finally {
    clearTimeout(safetyTimeout);
  }

  if (!res.ok) {
    const err = await res.text();
    throw new Error(`Anthropic API error ${res.status}: ${err}`);
  }

  const json = await res.json();
  const text: string = json.content?.[0]?.text ?? "";

  // Extract JSON from markdown code block if present
  const jsonMatch = text.match(/```json\s*([\s\S]*?)```/) ?? text.match(/(\{[\s\S]*\})/);
  const rawJson = jsonMatch ? jsonMatch[1] : text;

  try {
    return parseAnalysisResponse(JSON.parse(rawJson.trim()));
  } catch {
    throw new Error(`Failed to parse Claude response as JSON: ${text.slice(0, 300)}`);
  }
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

  const t0 = Date.now();
  const ms = () => `+${Date.now() - t0}ms`;
  console.log(`[analyze] START fixture=${fixtureId}`);

  // Step 1: Fixture (required)
  const fixture = await getFixtureById(fixtureId);
  console.log(`[analyze] fixture lookup done ${ms()} — ${fixture ? `${fixture.homeTeam.name} vs ${fixture.awayTeam.name}` : "NOT FOUND"}`);

  if (!fixture) {
    return NextResponse.json(
      { error: `Fixture ${fixtureId} not found. RAPIDAPI_KEY may not be set.` },
      { status: 404 },
    );
  }

  const homeId = fixture.homeTeam.id;
  const awayId = fixture.awayTeam.id;

  // ── Per-fetch timeout wrapper ──────────────────────────────────────────────
  // Each external call gets its own 10 s race so one hung HTTP connection
  // cannot block the entire analysis. Resolves to null on timeout/error so
  // Claude always proceeds with whatever data is available.
  const FETCH_MS = 10_000;

  function timed<T>(promise: Promise<T>, label: string): Promise<T | null> {
    let timer: ReturnType<typeof setTimeout>;
    const deadline = new Promise<null>((resolve) => {
      timer = setTimeout(() => {
        console.warn(`[analyze] TIMEOUT ${label} after ${FETCH_MS}ms`);
        resolve(null);
      }, FETCH_MS);
    });
    return Promise.race([
      promise
        .then((v) => { clearTimeout(timer); console.log(`[analyze] ✓ ${label} ${ms()}`); return v; })
        .catch((e: unknown) => {
          clearTimeout(timer);
          console.warn(`[analyze] ✗ ${label}: ${e instanceof Error ? e.message : String(e)}`);
          return null as T | null;
        }),
      deadline,
    ]);
  }

  // Step 2: Fetch all supporting data in parallel — each independently timeout-guarded
  console.log(`[analyze] parallel fetches START ${ms()}`);
  const [
    homeStatsR, awayStatsR, lineupsR, injuriesR, h2hR,
    polyR, rawOddsR, homeStandingR, awayStandingR, wcOddsR, refereeNameR,
  ] = await Promise.all([
    timed(getTeamLastNStats(homeId, 5),                                                        "homeStats"),
    timed(getTeamLastNStats(awayId, 5),                                                        "awayStats"),
    timed(getLineups(fixtureId),                                                               "lineups"),
    timed(getInjuries(fixtureId),                                                              "injuries"),
    timed(getH2H(homeId, awayId, fixtureId),                                                   "h2h"),
    timed(getPolymarketOdds(fixture.homeTeam.name, fixture.awayTeam.name),                     "polymarket"),
    timed(getOddsForGame(fixture.homeTeam.name, fixture.awayTeam.name),                        "oddsGame"),
    timed(getTeamStanding(homeId),                                                             "homeStanding"),
    timed(getTeamStanding(awayId),                                                             "awayStanding"),
    timed(getWCOdds(),                                                                          "wcOdds"),
    timed(getRefereeForFixture(fixture.homeTeam.name, fixture.awayTeam.name),                  "referee"),
  ]);
  console.log(`[analyze] parallel fetches DONE ${ms()}`);

  // settled: treats both null (timeout/error) as a cache miss → fallback
  function settled<T>(r: T | null | undefined, fb: T): T {
    return r != null ? r : fb;
  }

  // If football-data.org returned a referee name and fixture has none, apply it
  const resolvedFixture = refereeNameR && !fixture.referee
    ? { ...fixture, referee: refereeNameR }
    : fixture;

  const polyData    = settled(polyR, null);
  let   oddsData    = settled(rawOddsR, null);
  const wcOddsMap   = settled(wcOddsR, {} as Record<string, import("@/lib/types/football").GameOddsRow>);
  const oddsRow     = lookupOddsRow(wcOddsMap, fixture.homeTeam.name, fixture.awayTeam.name);

  // Build cross-book edges using Polymarket implied probabilities when available
  if (oddsData && polyData) {
    const { homeWin, awayWin, draw } = polyData;
    if (homeWin != null && awayWin != null) {
      oddsData = {
        ...oddsData,
        edges: buildEdges(oddsData, homeWin, awayWin, draw),
      };
    }
  }

  const homeStandingData = settled(homeStandingR, { standing: null, group: [] });
  const awayStandingData = settled(awayStandingR, { standing: null, group: [] });

  const gameData: AggregatedGameData = {
    fixture: resolvedFixture,
    homeStats:  settled(homeStatsR, null),
    awayStats:  settled(awayStatsR, null),
    lineups:    settled(lineupsR, { home: null, away: null, confirmed: false }),
    injuries:   settled(injuriesR, []),
    h2h:        settled(h2hR, []),
    referee:    null,
    kalshi:     null,
    polymarket: polyData,
    odds:       oddsData,
    standings: {
      home:  homeStandingData.standing,
      away:  awayStandingData.standing,
      group: homeStandingData.group.length > 0 ? homeStandingData.group : awayStandingData.group,
    },
    dataFreshness: {},
  };

  // Step 3: Build prompt and call Claude
  const prompt = buildAnalysisPrompt(gameData, oddsRow);
  console.log(`[analyze] Claude START ${ms()} — prompt length=${prompt.length} chars`);
  const analysis = await callClaude(prompt);
  console.log(`[analyze] Claude DONE ${ms()}`);

  // Step 4: Save to game_research in Supabase
  let analysisId = crypto.randomUUID();
  try {
    const cookieStore = await cookies();
    const supabase = createClient(cookieStore);

    const injurySummary = gameData.injuries.length > 0
      ? gameData.injuries.map((i) => `${i.player.name} (${i.team.name}, ${i.type}: ${i.reason})`).join("; ")
      : "None confirmed";

    const { data: saved } = await supabase
      .from("game_research")
      .insert({
        game:               `${resolvedFixture.homeTeam.name} vs ${resolvedFixture.awayTeam.name}`,
        kickoff:            resolvedFixture.date,
        tournament:         resolvedFixture.league.name,
        venue:              resolvedFixture.venue.name ?? null,
        team_a:             resolvedFixture.homeTeam.name,
        team_b:             resolvedFixture.awayTeam.name,
        team_a_motivation:  toDbMotivation(gameData.standings.home?.motivation),
        team_b_motivation:  toDbMotivation(gameData.standings.away?.motivation),
        injury_notes:       injurySummary,
        key_stats:          JSON.stringify({ homeStats: gameData.homeStats, awayStats: gameData.awayStats }),
        model_output:       analysis as unknown as Record<string, unknown>,
        claude_analysis:    analysis.gameAnalysis.drawRiskReasoning,
        overall_confidence: (analysis.gameAnalysis.confidence ?? "Medium") as Confidence,
      })
      .select("id")
      .single();

    if (saved?.id) analysisId = saved.id;
  } catch (err) {
    console.warn("[analyze-game] Supabase save failed:", err instanceof Error ? err.message : err);
  }
  console.log(`[analyze] Supabase done ${ms()}`);

  const result: AnalysisResult = {
    analysisId,
    analysis,
    fixture: resolvedFixture,
    analyzedAt: new Date().toISOString(),
  };

  console.log(`[analyze] TOTAL ${ms()}`);
  return NextResponse.json(result);
}
