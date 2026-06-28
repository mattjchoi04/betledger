import { NextResponse } from "next/server";
import { allDataSourceStatuses } from "@/lib/cache";
import type { DataStatusResponse } from "@/lib/types/football";

// Map of display name → cache key (must match the keys used in each api module)
const SOURCE_KEYS: Record<string, string> = {
  "API-Football fixtures": `apf:fixtures:${new Date().toISOString().slice(0, 10)}`,
  "Kalshi markets":        "kalshi:soccer_markets",
  "The Odds API":          "odds:all_soccer",
};

export async function GET() {
  const statuses = allDataSourceStatuses(SOURCE_KEYS);

  const response: DataStatusResponse = {
    sources:     statuses,
    generatedAt: new Date().toISOString(),
  };

  return NextResponse.json(response, {
    headers: { "Cache-Control": "no-store" },
  });
}
