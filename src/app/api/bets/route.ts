import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/utils/supabase/server";
import { cookies } from "next/headers";
import type { BetInsert } from "@/lib/types";

// GET /api/bets — fetch bets with optional filters
export async function GET(req: NextRequest) {
  try {
    const cookieStore = await cookies();
    const supabase = createClient(cookieStore);
    const { searchParams } = new URL(req.url);

    let query = supabase
      .from("bets")
      .select("*")
      .order("created_at", { ascending: false });

    const result   = searchParams.get("result");
    const book     = searchParams.get("book");
    const source   = searchParams.get("source");
    const dateFrom = searchParams.get("from");
    const dateTo   = searchParams.get("to");
    const limit    = searchParams.get("limit");

    if (result)   query = query.eq("result", result);
    if (book)     query = query.eq("book", book);
    if (source)   query = query.eq("source", source);
    if (dateFrom) query = query.gte("kickoff", dateFrom);
    if (dateTo)   query = query.lte("kickoff", dateTo);
    if (limit)    query = query.limit(parseInt(limit, 10));

    const { data, error } = await query;
    if (error) throw error;

    return NextResponse.json(data);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to fetch bets";
    console.error("[GET /api/bets]", err);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

// POST /api/bets — save bet, trigger analysis, return with analysis
export async function POST(req: NextRequest) {
  try {
    const cookieStore = await cookies();
    const supabase = createClient(cookieStore);

    const body = await req.json();
    const { bet, modelPrediction, edge }: { bet: BetInsert; modelPrediction?: object; edge?: number } = body;

    if (!bet) {
      return NextResponse.json({ error: "bet is required" }, { status: 400 });
    }

    // Run analysis in parallel with the insert
    const analyzePromise = fetch(new URL("/api/analyze", req.url).href, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ bet, modelPrediction, edge }),
    })
      .then((r) => (r.ok ? r.json() : null))
      .catch(() => null);

    const [analysis] = await Promise.all([analyzePromise]);

    const betToInsert: BetInsert = {
      ...bet,
      analysis: analysis ?? bet.analysis ?? null,
    };

    console.log("[POST /api/bets] inserting:", JSON.stringify(betToInsert, null, 2));

    const { data, error } = await supabase
      .from("bets")
      .insert(betToInsert)
      .select()
      .single();

    if (error) {
      console.error("[POST /api/bets] Supabase error:", {
        message: error.message,
        code:    (error as { code?: string }).code,
        details: (error as { details?: string }).details,
        hint:    (error as { hint?: string }).hint,
      });
      throw new Error(`${error.message}${(error as { details?: string }).details ? ` — ${(error as { details?: string }).details}` : ""}${(error as { hint?: string }).hint ? ` (hint: ${(error as { hint?: string }).hint})` : ""}`);
    }

    return NextResponse.json(data, { status: 201 });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to save bet";
    console.error("[POST /api/bets] caught:", message);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
