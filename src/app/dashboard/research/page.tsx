import { supabase } from "@/lib/supabase";
import { ResearchClient } from "@/components/research/ResearchClient";
import type { GameResearch } from "@/lib/types";

export default async function ResearchPage() {
  let records: GameResearch[] = [];
  let baseUnit = 15;

  try {
    const [researchRes, settingsRes] = await Promise.all([
      supabase
        .from("game_research")
        .select("*")
        .order("kickoff", { ascending: true }),
      supabase
        .from("settings")
        .select("value")
        .eq("key", "base_unit")
        .single(),
    ]);

    if (researchRes.data) records = researchRes.data as GameResearch[];
    const sd = settingsRes.data as { value: string } | null;
    if (sd) baseUnit = parseFloat(sd.value) || 15;
  } catch {
    // graceful empty state
  }

  return <ResearchClient records={records} baseUnit={baseUnit} />;
}
