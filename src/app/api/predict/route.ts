import { NextRequest, NextResponse } from "next/server";

// Statistical baseline (football/soccer historical averages)
function statisticalFallback(homeTeam: string, awayTeam: string) {
  return {
    match:      `${homeTeam} vs ${awayTeam}`,
    homeWin:    "45.0",
    draw:       "27.0",
    awayWin:    "28.0",
    confidence: "40",
    reasoning:  "Statistical baseline: historical average home/draw/away distribution. No team-specific data available without AI.",
    model:      "statistical",
    usedAi:     false,
  };
}

export async function POST(req: NextRequest) {
  let homeTeam = "Home";
  let awayTeam = "Away";

  try {
    const body = await req.json();
    homeTeam = body.homeTeam ?? "Home";
    awayTeam = body.awayTeam ?? "Away";
    const { league, division, year } = body;

    if (!homeTeam.trim() || !awayTeam.trim()) {
      return NextResponse.json({ error: "homeTeam and awayTeam are required" }, { status: 400 });
    }

    const apiKey = process.env.ANTHROPIC_API_KEY;
    if (!apiKey) {
      return NextResponse.json(statisticalFallback(homeTeam, awayTeam));
    }

    const prompt = `You are a sports betting analyst. Predict outcome probabilities for this match:

Home Team: ${homeTeam}
Away Team: ${awayTeam}
League/Competition: ${league ?? "Unknown"}
Division: ${division ?? 1}
Season Year: ${year ?? new Date().getFullYear()}

Consider: home advantage (~5-8%), recent form, head-to-head record, current season performance.

Return ONLY a JSON object with no markdown or extra text:
{
  "homeWin": <number 0.0-1.0>,
  "draw": <number 0.0-1.0>,
  "awayWin": <number 0.0-1.0>,
  "confidence": <number 0.0-1.0>,
  "reasoning": "<2-3 sentences on key factors>"
}

The three probabilities (homeWin + draw + awayWin) must sum to exactly 1.0.`;

    const response = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "x-api-key": apiKey,
        "anthropic-version": "2023-06-01",
        "content-type": "application/json",
      },
      body: JSON.stringify({
        model: "claude-sonnet-4-6",
        max_tokens: 512,
        messages: [{ role: "user", content: prompt }],
      }),
    });

    if (!response.ok) {
      const errText = await response.text();
      console.error("[/api/predict] Anthropic error:", response.status, errText);
      return NextResponse.json(statisticalFallback(homeTeam, awayTeam));
    }

    const data = await response.json();
    const text: string = data.content?.[0]?.text ?? "";

    // Extract JSON from Claude's response (might include markdown fences)
    const jsonMatch = text.match(/\{[\s\S]*\}/);
    if (!jsonMatch) {
      console.error("[/api/predict] No JSON in response:", text);
      return NextResponse.json(statisticalFallback(homeTeam, awayTeam));
    }

    const raw = JSON.parse(jsonMatch[0]) as {
      homeWin: number;
      draw: number;
      awayWin: number;
      confidence: number;
      reasoning: string;
    };

    // Normalise so probabilities sum to 1
    const total = (raw.homeWin ?? 0) + (raw.draw ?? 0) + (raw.awayWin ?? 0);
    const norm = total > 0 ? total : 1;
    const homeWin = raw.homeWin / norm;
    const draw    = raw.draw    / norm;
    const awayWin = raw.awayWin / norm;

    return NextResponse.json({
      match:      `${homeTeam} vs ${awayTeam}`,
      homeWin:    (homeWin * 100).toFixed(1),
      draw:       (draw    * 100).toFixed(1),
      awayWin:    (awayWin * 100).toFixed(1),
      confidence: ((raw.confidence ?? 0.6) * 100).toFixed(0),
      reasoning:  raw.reasoning ?? "",
      model:      "claude-sonnet-4-6",
      usedAi:     true,
    });
  } catch (err) {
    console.error("[/api/predict]", err);
    return NextResponse.json(statisticalFallback(homeTeam, awayTeam));
  }
}
