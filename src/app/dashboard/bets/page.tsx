import { cookies } from "next/headers";
import { createClient } from "@/utils/supabase/server";
import { BetsClient } from "@/components/bets/BetsClient";
import type { Bet } from "@/lib/types";

export const metadata = { title: "BetLedger — All Bets" };

export default async function BetsPage() {
  const cookieStore = await cookies();
  const supabase = createClient(cookieStore);

  let bets: Bet[] = [];
  try {
    const { data } = await supabase
      .from("bets")
      .select("*")
      .order("created_at", { ascending: false });
    bets = (data ?? []) as Bet[];
  } catch {}

  return <BetsClient initialBets={bets} />;
}
