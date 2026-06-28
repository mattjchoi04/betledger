import { NextRequest, NextResponse } from "next/server";

// marketOdds must be decimal (e.g. 1.91, 2.50).
// Use americanToDecimal() on the client before calling this route.
export async function POST(req: NextRequest) {
  try {
    const { modelProbability, marketOdds, bookmaker, edgeThreshold = 0.03 } = await req.json();

    if (modelProbability == null || marketOdds == null) {
      return NextResponse.json(
        { error: "modelProbability (fraction) and marketOdds (decimal) are required" },
        { status: 400 },
      );
    }

    const marketProbability = 1 / marketOdds;
    const edge = modelProbability - marketProbability;
    const isValueBet = modelProbability * marketOdds > 1;

    let recommendation: "bet" | "lean" | "pass";
    if (edge >= edgeThreshold)           recommendation = "bet";
    else if (edge >= edgeThreshold / 2)  recommendation = "lean";
    else                                 recommendation = "pass";

    let sharpness: "sharp" | "fair" | "soft";
    if (edge >= 0.05)       sharpness = "sharp";
    else if (edge >= 0.01)  sharpness = "fair";
    else                    sharpness = "soft";

    return NextResponse.json({
      modelProbability,
      marketProbability,
      edge:         parseFloat(edge.toFixed(4)),
      edgePercent:  parseFloat((edge * 100).toFixed(2)),
      isValueBet,
      recommendation,
      sharpness,
      bookmaker: bookmaker ?? null,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Edge calculation failed";
    console.error("[/api/edge]", err);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
