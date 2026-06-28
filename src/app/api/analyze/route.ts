import { NextRequest, NextResponse } from "next/server";
import type { Bet } from "@/lib/types";

interface AnalyzeRequest {
  bet: Partial<Bet>;
  modelPrediction?: {
    homeWin?: string;
    draw?: string;
    awayWin?: string;
    confidence?: string;
    reasoning?: string;
  };
  edge?: number;
}

export interface BetAnalysis {
  edge_assessment: "sharp" | "fair" | "soft";
  key_risks: string[];
  correlated_bets: string[];
  sizing_verdict: "appropriate" | "overbet" | "underbet";
  one_line_summary: string;
  recommended_action: "bet" | "lean" | "pass";
}

export async function POST(req: NextRequest) {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) {
    return NextResponse.json({ error: "ANTHROPIC_API_KEY not configured" }, { status: 500 });
  }

  try {
    const { bet, modelPrediction, edge }: AnalyzeRequest = await req.json();

    if (!bet) {
      return NextResponse.json({ error: "bet is required" }, { status: 400 });
    }

    const edgeDisplay =
      edge != null ? `${(edge * 100).toFixed(2)}%` : "unknown";

    const prompt = `You are a sports betting analyst. Analyze this bet and return ONLY valid JSON with no markdown or explanation.

Bet: ${JSON.stringify(bet)}
Model prediction: ${JSON.stringify(modelPrediction ?? {})}
Edge vs market: ${edgeDisplay}

Return this exact JSON structure:
{
  "edge_assessment": "sharp | fair | soft",
  "key_risks": ["risk1", "risk2", "risk3"],
  "correlated_bets": ["any bets that would conflict"],
  "sizing_verdict": "appropriate | overbet | underbet",
  "one_line_summary": "one sentence verdict",
  "recommended_action": "bet | lean | pass"
}`;

    const response = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": apiKey,
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify({
        model: "claude-sonnet-4-6",
        max_tokens: 1000,
        messages: [{ role: "user", content: prompt }],
      }),
    });

    if (!response.ok) {
      const err = await response.text();
      console.error("[/api/analyze] Anthropic error:", err);
      return NextResponse.json({ error: "Claude API error", detail: err }, { status: 502 });
    }

    const data = await response.json();
    const rawText: string = data.content?.[0]?.text ?? "";

    let analysis: BetAnalysis;
    try {
      // Strip any accidental markdown fences
      const clean = rawText.replace(/^```json?\s*/i, "").replace(/```\s*$/i, "").trim();
      analysis = JSON.parse(clean);
    } catch {
      console.error("[/api/analyze] JSON parse failed:", rawText);
      return NextResponse.json({ error: "Failed to parse Claude response", raw: rawText }, { status: 502 });
    }

    return NextResponse.json(analysis);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Analysis failed";
    console.error("[/api/analyze]", err);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
