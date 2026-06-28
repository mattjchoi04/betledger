import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/utils/supabase/server";
import { cookies } from "next/headers";
import type { BetResult } from "@/lib/types";

interface SettleRequest {
  id: string;
  result: BetResult;
  payout: number;
}

// PATCH /api/settle — settle a bet and update bankroll
export async function PATCH(req: NextRequest) {
  try {
    const cookieStore = await cookies();
    const supabase = createClient(cookieStore);

    const { id, result, payout }: SettleRequest = await req.json();

    if (!id || !result || payout == null) {
      return NextResponse.json(
        { error: "id, result, and payout are required" },
        { status: 400 }
      );
    }

    if (!["Win", "Loss", "Push"].includes(result)) {
      return NextResponse.json(
        { error: "result must be Win, Loss, or Push" },
        { status: 400 }
      );
    }

    // Fetch the original bet to calculate net P&L
    const { data: original, error: fetchErr } = await supabase
      .from("bets")
      .select("stake, result")
      .eq("id", id)
      .single();

    if (fetchErr || !original) {
      return NextResponse.json({ error: "Bet not found" }, { status: 404 });
    }

    if (original.result !== "Pending") {
      return NextResponse.json({ error: "Bet already settled" }, { status: 409 });
    }

    const netPl = result === "Push" ? 0 : payout - original.stake;

    // Update bet
    const { data: updatedBet, error: updateErr } = await supabase
      .from("bets")
      .update({ result, payout, net_pl: netPl })
      .eq("id", id)
      .select()
      .single();

    if (updateErr) throw updateErr;

    // Read current bankroll
    const { data: setting, error: settingErr } = await supabase
      .from("settings")
      .select("value")
      .eq("key", "current_bankroll")
      .single();

    if (settingErr || !setting) throw new Error("Could not read current_bankroll setting");

    const currentBankroll = parseFloat(setting.value);
    const newBankroll = parseFloat((currentBankroll + netPl).toFixed(2));

    // Update bankroll
    const { error: bankrollErr } = await supabase
      .from("settings")
      .update({ value: String(newBankroll), updated_at: new Date().toISOString() })
      .eq("key", "current_bankroll");

    if (bankrollErr) throw bankrollErr;

    return NextResponse.json({
      bet: updatedBet,
      netPl,
      newBankroll,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to settle bet";
    console.error("[PATCH /api/settle]", err);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
