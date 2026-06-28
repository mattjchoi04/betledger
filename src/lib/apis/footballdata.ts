const BASE       = "https://api.football-data.org/v4";
const TIMEOUT_MS = 8_000;

interface FDReferee  { id?: number; name: string; type?: string; nationality?: string; }
interface FDTeam     { id: number;  name: string; }
interface FDMatch    { id: number;  homeTeam: FDTeam; awayTeam: FDTeam; referees: FDReferee[]; }
interface FDResponse { matches: FDMatch[]; }

function matchesTeam(apiName: string, teamName: string): boolean {
  const words = teamName.toLowerCase().split(/\s+/).filter((w) => w.length > 2);
  const n     = apiName.toLowerCase();
  return words.some((w) => n.includes(w));
}

/**
 * Returns the main referee name for a WC fixture today, or null if not found.
 * football-data.org basic tier works with an empty X-Auth-Token header.
 */
export async function getRefereeForFixture(
  homeTeam: string,
  awayTeam: string,
): Promise<string | null> {
  const today      = new Date().toISOString().slice(0, 10);
  const controller = new AbortController();
  const timer      = setTimeout(() => controller.abort(), TIMEOUT_MS);

  try {
    const res = await fetch(
      `${BASE}/competitions/WC/matches?dateFrom=${today}&dateTo=${today}`,
      {
        signal:  controller.signal,
        headers: { "X-Auth-Token": "", "User-Agent": "BetLedger/1.0" },
        cache:   "no-store",
      },
    );
    clearTimeout(timer);

    if (!res.ok) {
      console.warn(`[footballdata] API ${res.status} for referee lookup`);
      return null;
    }

    const json: FDResponse = await res.json();
    const match = (json.matches ?? []).find(
      (m) =>
        (matchesTeam(m.homeTeam.name, homeTeam) && matchesTeam(m.awayTeam.name, awayTeam)) ||
        (matchesTeam(m.homeTeam.name, awayTeam) && matchesTeam(m.awayTeam.name, homeTeam)),
    );

    // Prefer role=REFEREE over linesmen/video
    const mainRef =
      match?.referees?.find((r) => !r.type || r.type === "REFEREE") ??
      match?.referees?.[0];

    if (!mainRef?.name) return null;

    console.log(`[footballdata] referee: ${mainRef.name} (${homeTeam} vs ${awayTeam})`);
    return mainRef.name;
  } catch (e) {
    clearTimeout(timer);
    if ((e as Error).name === "AbortError") {
      console.warn(`[footballdata] timeout for ${homeTeam} vs ${awayTeam}`);
    } else {
      console.warn(`[footballdata] error: ${(e as Error).message}`);
    }
    return null;
  }
}
