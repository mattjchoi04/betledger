import { getTodayFixtures } from "@/lib/apis/apifootball";
import { getWorldCupStandings } from "@/lib/apis/standings";
import { PredictClient } from "@/components/predict/PredictClient";
import type { Fixture, StandingEntry } from "@/lib/types/football";

export const metadata = { title: "BetLedger — AI Picks Engine" };

export default async function PredictPage() {
  const [fixturesResult, standingsResult] = await Promise.allSettled([
    getTodayFixtures(),
    getWorldCupStandings(),
  ]);

  const fixtures: Fixture[]    = fixturesResult.status  === "fulfilled" ? fixturesResult.value  : [];
  const standings: StandingEntry[][] = standingsResult.status === "fulfilled" ? standingsResult.value : [];

  return <PredictClient initialFixtures={fixtures} initialStandings={standings} />;
}
