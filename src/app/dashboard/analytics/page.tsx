import { supabase } from "@/lib/supabase";
import { AnalyticsClient } from "@/components/analytics/AnalyticsClient";
import type { Bet } from "@/lib/types";

export default async function AnalyticsPage() {
  let bets: Bet[] = [];

  try {
    const { data, error } = await supabase
      .from("bets")
      .select("*")
      .order("kickoff", { ascending: false });

    if (!error && data) {
      bets = data as Bet[];
    }
  } catch {
    // graceful empty state on fetch failure
  }

  return <AnalyticsClient bets={bets} />;
}
