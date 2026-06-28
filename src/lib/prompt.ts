import type { AggregatedGameData, GameOddsRow, PolymarketOdds } from "@/lib/types/football";
import type { PicksAnalysis } from "@/lib/types/analysis";

// ── Formatters ────────────────────────────────────────────────────────────────

function n(v: number | null | undefined, dp = 2): string {
  return v != null ? v.toFixed(dp) : "N/A";
}

function pct(v: number | null | undefined): string {
  return v != null ? `${(v * 100).toFixed(0)}%` : "N/A";
}

function fmtDate(iso: string): string {
  return new Date(iso).toLocaleDateString("en-US", {
    weekday: "short", month: "short", day: "numeric",
    hour: "2-digit", minute: "2-digit", timeZone: "UTC",
  });
}

const MOTIVATION_LABEL: Record<string, string> = {
  must_win:          "MUST WIN",
  draw_ok:           "DRAW OK",
  already_qualified: "ALREADY QUALIFIED",
  dead_rubber:       "DEAD RUBBER",
  unknown:           "unknown",
};

// ── Prompt builder ────────────────────────────────────────────────────────────

// Keyword check for knockout rounds
function isKnockoutRound(round: string | null): boolean {
  if (!round) return false;
  const r = round.toLowerCase();
  return (
    r.includes("round of") || r.includes("quarter") ||
    r.includes("semi") || r.includes("final") ||
    r.includes("knockout") || r.includes("elimination") ||
    r.includes("last 16") || r.includes("last 8") || r.includes("last 4")
  );
}

export function buildAnalysisPrompt(data: AggregatedGameData, oddsRow?: GameOddsRow | null): string {
  const { fixture, homeStats, awayStats, lineups, injuries, h2h, referee, polymarket, odds, standings } = data;
  const home = fixture.homeTeam.name;
  const away = fixture.awayTeam.name;

  const hasLiveStats    = !!(homeStats || awayStats);
  const hasLineups      = lineups.confirmed;
  const needsResearch   = !hasLiveStats && !hasLineups;

  const lines: string[] = [];
  const add = (...s: string[]) => lines.push(...s);

  const knockout = isKnockoutRound(fixture.league.round);

  add(
    needsResearch
      ? "You are an elite sports betting analyst. Live stats and lineups are NOT available from the API for this match."
      : "You are an elite sports betting analyst with access to verified live data for the following match.",
    "Analyze every available market objectively. Flag HIGH CONFIDENCE when stats AND motivation BOTH support a direction.",
    "",
    `MATCH: ${home} vs ${away}`,
    `COMPETITION: ${fixture.league.name} (${fixture.league.country})`,
    fixture.league.round ? `ROUND: ${fixture.league.round}` : "",
    `KICKOFF: ${fmtDate(fixture.date)} UTC`,
    `VENUE: ${fixture.venue.name ?? "Unknown"}, ${fixture.venue.city ?? ""}`,
    `REFEREE: ${fixture.referee ?? "Unknown"}`,
    referee ? `  - Yellow cards/game: ${n(referee.yellowCardsPerGame)}  |  Red cards/game: ${n(referee.redCardsPerGame)}  |  Penalties/game: ${n(referee.penaltiesPerGame)}` : "",
    "",
  );

  // ── Knockout round warning ────────────────────────────────────────────────
  if (knockout) {
    add(
      "=== ⚠️ KNOCKOUT ROUND — CRITICAL BETTING CONTEXT ===",
      "ALL standard markets (moneyline, BTTS, totals) settle on REGULATION TIME ONLY (90 min).",
      "A draw after 90 min sends the game to EXTRA TIME (30 min) then PENALTIES if still level.",
      "Do NOT recommend 'Home Win' or 'Away Win' markets without flagging that they exclude ET/pens.",
      "For tournament advancement, only recommend 'To Advance' / 'Match Winner incl. ET&Pens' markets.",
      "Yellow card accumulation resets — previous suspension carry-overs do NOT apply here.",
      "",
    );
  }

  // ── Research instruction (when API data is absent) ────────────────────────
  if (needsResearch) {
    add(
      "=== RESEARCH INSTRUCTION ===",
      "Live API data is unavailable. You MUST use your training knowledge to:",
      `1. Recall both teams' form across FIFA World Cup 2026 group stage (results, goals scored/conceded)`,
      `2. Identify the most likely starting XI for each team based on known squad depth and fitness`,
      `3. Flag any key players known to be injured, suspended (yellow card accumulation), or rested`,
      `4. Assess group stage standings and what each team needs from this match`,
      `5. Apply the WC 2026 context: 48 teams, 12 groups, top 2 + 8 best 3rd-place qualify`,
      "Treat your recalled data as the primary source. Be specific — name players, cite results.",
      "",
    );
  }

  // ── Team A stats ──────────────────────────────────────────────────────────
  add(`=== ${home.toUpperCase()} — LAST 5 GAMES ===`);
  if (homeStats) {
    const hs = homeStats;
    add(
      `W/D/L: ${hs.wins}/${hs.draws}/${hs.losses}`,
      `Goals scored: ${hs.goalsScored} (${n(hs.goalsScored / hs.matchesAnalyzed)} per game)`,
      `Goals conceded: ${hs.goalsConceded} (${n(hs.goalsConceded / hs.matchesAnalyzed)} per game)`,
      `xG/game: ${n(hs.xG)}  |  xGA/game: ${n(hs.xGA)}`,
      `Shots/game: ${n(hs.shotsPerGame)}  |  Shots on target/game: ${n(hs.shotsOnTargetPerGame)}`,
      `Corners/game: ${n(hs.cornersPerGame)}`,
      `Yellow cards/game: ${n(hs.yellowCardsPerGame)}  |  Red cards/game: ${n(hs.redCardsPerGame)}`,
      `BTTS rate: ${pct(hs.bttsRate)}`,
      `Over 2.5 goals rate: ${pct(hs.over2_5Rate)}`,
      `Form: ${hs.form}`,
    );
  } else {
    add("Stats: not available (API key required)");
  }

  // Motivation for home team
  if (standings.home) {
    const s = standings.home;
    add(
      `Motivation: ${MOTIVATION_LABEL[s.motivation ?? "unknown"]}`,
      `Standings: Rank ${s.rank}${s.group ? ` (Group ${s.group})` : ""} — ${s.points}pts, ${s.won}W ${s.drawn}D ${s.lost}L, GD ${s.goalDifference > 0 ? "+" : ""}${s.goalDifference}`,
    );
  }
  add("");

  // ── Team B stats ──────────────────────────────────────────────────────────
  add(`=== ${away.toUpperCase()} — LAST 5 GAMES ===`);
  if (awayStats) {
    const as = awayStats;
    add(
      `W/D/L: ${as.wins}/${as.draws}/${as.losses}`,
      `Goals scored: ${as.goalsScored} (${n(as.goalsScored / as.matchesAnalyzed)} per game)`,
      `Goals conceded: ${as.goalsConceded} (${n(as.goalsConceded / as.matchesAnalyzed)} per game)`,
      `xG/game: ${n(as.xG)}  |  xGA/game: ${n(as.xGA)}`,
      `Shots/game: ${n(as.shotsPerGame)}  |  Shots on target/game: ${n(as.shotsOnTargetPerGame)}`,
      `Corners/game: ${n(as.cornersPerGame)}`,
      `Yellow cards/game: ${n(as.yellowCardsPerGame)}  |  Red cards/game: ${n(as.redCardsPerGame)}`,
      `BTTS rate: ${pct(as.bttsRate)}`,
      `Over 2.5 goals rate: ${pct(as.over2_5Rate)}`,
      `Form: ${as.form}`,
    );
  } else {
    add("Stats: not available");
  }

  if (standings.away) {
    const s = standings.away;
    add(
      `Motivation: ${MOTIVATION_LABEL[s.motivation ?? "unknown"]}`,
      `Standings: Rank ${s.rank}${s.group ? ` (Group ${s.group})` : ""} — ${s.points}pts, ${s.won}W ${s.drawn}D ${s.lost}L, GD ${s.goalDifference > 0 ? "+" : ""}${s.goalDifference}`,
    );
  }
  add("");

  // ── Head-to-head ──────────────────────────────────────────────────────────
  if (h2h.length > 0) {
    add("=== HEAD-TO-HEAD (last matches) ===");
    let hw = 0, aw = 0, dr = 0;
    for (const m of h2h.slice(0, 8)) {
      const dateStr = m.date.slice(0, 10);
      const w = m.winner === "home" ? `→ ${m.homeTeam.name} win` : m.winner === "away" ? `→ ${m.awayTeam.name} win` : "→ draw";
      add(`  ${dateStr}  ${m.homeTeam.name} ${m.goalsHome}–${m.goalsAway} ${m.awayTeam.name}  ${w}`);
      if (m.homeTeam.id === fixture.homeTeam.id) {
        if (m.winner === "home") hw++;
        else if (m.winner === "away") aw++;
        else dr++;
      } else {
        if (m.winner === "home") aw++;
        else if (m.winner === "away") hw++;
        else dr++;
      }
    }
    add(`H2H summary: ${home} ${hw}W  ${dr}D  ${aw}W ${away}`);
    add("");
  }

  // ── Group standings ───────────────────────────────────────────────────────
  if (standings.group.length > 0) {
    add("=== GROUP STANDINGS ===");
    for (const e of standings.group) {
      const motTag = e.motivation !== "unknown" ? ` [${MOTIVATION_LABEL[e.motivation]}]` : "";
      add(`  ${e.rank}. ${e.team.name.padEnd(20)} ${e.points}pts  ${e.played}GP  GD${e.goalDifference >= 0 ? "+" : ""}${e.goalDifference}${motTag}`);
    }
    add("");
  }

  // ── Injuries & suspensions ────────────────────────────────────────────────
  add("=== INJURIES & SUSPENSIONS ===");
  const homeInjuries = injuries.filter((i) => i.team.id === fixture.homeTeam.id);
  const awayInjuries = injuries.filter((i) => i.team.id === fixture.awayTeam.id);

  if (homeInjuries.length > 0) {
    add(`${home}:`);
    homeInjuries.forEach((i) => add(`  - ${i.player.name} (${i.type}: ${i.reason})`));
  } else {
    add(`${home}: No confirmed absences`);
  }

  if (awayInjuries.length > 0) {
    add(`${away}:`);
    awayInjuries.forEach((i) => add(`  - ${i.player.name} (${i.type}: ${i.reason})`));
  } else {
    add(`${away}: No confirmed absences`);
  }
  add("");

  // ── Lineups ───────────────────────────────────────────────────────────────
  add("=== LINEUPS ===");
  if (lineups.confirmed) {
    if (lineups.home) {
      const starters = lineups.home.startXI.map((p) => p.name).join(", ");
      add(`${home} [${lineups.home.formation ?? "unknown"}]: ${starters}`);
    }
    if (lineups.away) {
      const starters = lineups.away.startXI.map((p) => p.name).join(", ");
      add(`${away} [${lineups.away.formation ?? "unknown"}]: ${starters}`);
    }
  } else {
    add("Not yet confirmed — assess injury-based absences above");
  }
  add("");

  // ── Polymarket odds (grouped by category) ────────────────────────────────
  add("=== POLYMARKET PREDICTION MARKET ODDS ===");
  add("** VERIFIED MARKET DATA — Claude must ONLY generate picks for market types shown below. **");
  if (polymarket && polymarket.markets.length > 0) {
    const fmt = (v: number | null) => v != null ? `${pct(v)} implied` : null;

    // Moneyline summary
    const mlLines = [
      polymarket.homeWin != null ? `  Home Win (${home}):  ${fmt(polymarket.homeWin)}` : null,
      polymarket.awayWin != null ? `  Away Win (${away}): ${fmt(polymarket.awayWin)}` : null,
      polymarket.draw    != null ? `  Draw:                 ${fmt(polymarket.draw)}` : null,
    ].filter(Boolean) as string[];
    if (mlLines.length > 0) { add("MONEYLINE:"); mlLines.forEach((l) => add(l)); }

    // Goals summary
    const glLines = [
      polymarket.over25 != null ? `  Over 2.5 goals: ${fmt(polymarket.over25)}` : null,
      polymarket.over35 != null ? `  Over 3.5 goals: ${fmt(polymarket.over35)}` : null,
    ].filter(Boolean) as string[];
    if (glLines.length > 0) { add("GOALS:"); glLines.forEach((l) => add(l)); }
    // All goals markets with detail
    const goalsMarkets = polymarket.markets.filter((m) => m.category === "goals");
    if (goalsMarkets.length > 0) {
      goalsMarkets.forEach((m) =>
        add(`  [${m.slug}] ${m.title} — ${pct(m.yesProb)} YES  (vol $${Math.round(m.volume).toLocaleString()})`),
      );
    }

    // Corners markets (only show if any exist)
    if (polymarket.corners.length > 0) {
      add("CORNERS:");
      polymarket.corners.forEach((m) =>
        add(`  [${m.slug}] ${m.title} — ${pct(m.yesProb)} YES  (vol $${Math.round(m.volume).toLocaleString()})`),
      );
    } else {
      add("CORNERS: no Polymarket market found — skip corners picks");
    }

    // Cards markets
    if (polymarket.cards.length > 0) {
      add("CARDS / BOOKINGS:");
      polymarket.cards.forEach((m) =>
        add(`  [${m.slug}] ${m.title} — ${pct(m.yesProb)} YES  (vol $${Math.round(m.volume).toLocaleString()})`),
      );
    } else {
      add("CARDS: no Polymarket market found — skip cards picks");
    }

    add(`(${polymarket.markets.length} total verified Polymarket markets)`);
  } else {
    add("No active Polymarket markets found. Use bookmaker odds only. Skip corners and cards picks entirely.");
  }
  add("");

  // ── Cross-book odds ───────────────────────────────────────────────────────
  if (odds && odds.bookmakers.length > 0) {
    add("=== CROSS-BOOK ODDS (MONEYLINE) ===");
    for (const bm of odds.bookmakers.slice(0, 6)) {
      const homeStr = `${bm.home.toFixed(2)} (${pct(bm.impliedHome)})`;
      const drawStr = bm.draw ? `${bm.draw.toFixed(2)} (${pct(bm.impliedDraw ?? 0)})` : "N/A";
      const awayStr = `${bm.away.toFixed(2)} (${pct(bm.impliedAway)})`;
      add(`  ${bm.bookmaker.padEnd(15)} Home ${homeStr}  Draw ${drawStr}  Away ${awayStr}`);
    }

    if (odds.edges.length > 0) {
      add("");
      add("NOTABLE POLYMARKET vs SHARP BOOK EDGES (>3%):");
      for (const e of odds.edges) {
        if (Math.abs(e.edge) >= 0.03) {
          const dir = e.edge > 0 ? "Polymarket OVER-VALUED" : "Polymarket UNDER-VALUED";
          add(`  ${e.outcome.toUpperCase()} — Poly ${pct(e.kalshiImplied)} vs ${e.sharpBook} ${pct(e.sharpBookImplied)} = ${(e.edge * 100).toFixed(1)}% edge [${dir}]`);
        }
      }
    }
  } else {
    add("=== CROSS-BOOK ODDS ===");
    add("Odds data not available. Use Polymarket implied probabilities as primary benchmark.");
  }
  add("");

  // ── Totals odds (Over/Under 2.5) ─────────────────────────────────────────
  if (oddsRow && (oddsRow.over25 != null || oddsRow.under25 != null)) {
    add("=== TOTALS ODDS (avg across books) ===");
    if (oddsRow.over25 != null)  add(`  Over 2.5 goals:  ${oddsRow.over25.toFixed(2)} (implied ${pct(1 / oddsRow.over25)})`);
    if (oddsRow.under25 != null) add(`  Under 2.5 goals: ${oddsRow.under25.toFixed(2)} (implied ${pct(1 / oddsRow.under25)})`);
    add(`  Source: ${oddsRow.bookCount} bookmaker(s) averaged`);
    add("");
  }

  // ── Pre-filter signals ────────────────────────────────────────────────────
  add("=== PRE-FILTER SIGNALS (auto-detected strong angles) ===");
  const signals: string[] = [];

  if (homeStats?.cornersPerGame && homeStats.cornersPerGame > 7) {
    signals.push(`${home} averages ${homeStats.cornersPerGame.toFixed(1)} corners/game → corners over supported`);
  }
  if (awayStats?.cornersPerGame && awayStats.cornersPerGame > 7) {
    signals.push(`${away} averages ${awayStats.cornersPerGame.toFixed(1)} corners/game → corners over supported`);
  }
  if (homeStats?.bttsRate && awayStats?.bttsRate) {
    const avgBtts = (homeStats.bttsRate + awayStats.bttsRate) / 2;
    if (avgBtts > 0.6) signals.push(`Both teams average ${pct(homeStats.bttsRate)} / ${pct(awayStats.bttsRate)} BTTS rate → BTTS Yes supported`);
    if (avgBtts < 0.3) signals.push(`Low combined BTTS rate (${pct(avgBtts)}) → BTTS No / Under supported`);
  }
  if (standings.home?.motivation === "must_win" && (standings.away?.motivation === "dead_rubber" || standings.away?.motivation === "already_qualified")) {
    signals.push(`Motivation ASYMMETRY: ${home} MUST WIN vs ${away} ${MOTIVATION_LABEL[standings.away.motivation]} → ${home} win / aggressive play supported`);
  }
  if (standings.away?.motivation === "must_win" && (standings.home?.motivation === "dead_rubber" || standings.home?.motivation === "already_qualified")) {
    signals.push(`Motivation ASYMMETRY: ${away} MUST WIN vs ${home} ${MOTIVATION_LABEL[standings.home.motivation]} → ${away} win / aggressive play supported`);
  }
  if (standings.home?.motivation === "must_win" && standings.away?.motivation === "must_win") {
    signals.push(`Both teams MUST WIN → attacking game expected, high goals, high cards, fewer draws`);
  }
  if (standings.home?.motivation === "draw_ok" && standings.away?.motivation === "draw_ok") {
    signals.push(`Both teams DRAW OK → tactical game, low goals, high draw probability`);
  }

  if (signals.length > 0) {
    signals.forEach((s) => add(`  ★ ${s}`));
  } else {
    add("  No strong pre-filter signals detected");
  }
  add("");

  // ── Instructions ─────────────────────────────────────────────────────────
  add(
    "=== ANALYSIS INSTRUCTIONS ===",
    "1. VERIFIED ODDS RULE — CRITICAL: Only generate picks[] entries for markets where the POLYMARKET section above shows verified odds.",
    "   - Moneyline picks: ONLY if homeWin/awayWin/draw Polymarket data OR bookmaker h2h odds exist above.",
    "   - Goals picks: ONLY if over25/over35 Polymarket data OR bookmaker totals exist above.",
    "   - Corners picks: ONLY if a corners Polymarket market is listed above. If section says 'no market found', omit corners entirely.",
    "   - Cards picks: ONLY if a cards Polymarket market is listed above. If section says 'no market found', omit cards entirely.",
    "   - BTTS picks: ONLY if a BTTS Polymarket market is listed above.",
    "   - Player props: NEVER — no verified odds source. Do not generate any player prop picks.",
    "   - Do NOT estimate, fabricate, or guess implied probabilities for missing markets.",
    "2. Use Polymarket crowd probabilities as your primary implied probability benchmark.",
    "3. Set kalshiImpliedProb = Polymarket YES probability if available, otherwise best bookmaker implied probability.",
    "4. Edge = trueProb - kalshiImpliedProb. Only recommend picks with positive edge.",
    "5. edgeBadge: SHARP = edge > 7%, FAIR = 3-7%, SOFT = 0-3%.",
    "6. unitSize: 1.0 for High confidence SHARP, 0.75 for Medium-High, 0.5 for Medium, 0.25 for Low.",
    "7. stake = unitSize × 15 (base unit $15).",
    "8. Never ignore the draw as an outcome. Always explicitly assess draw probability.",
    "9. If research AND motivation BOTH point the same direction → HIGH CONFIDENCE.",
    "10. Include all analyzed markets — recommended ones in picks[], rejected ones in skipPicks[].",
    knockout ? "11. KNOCKOUT ROUND: flag every moneyline pick with '(90 MIN ONLY)' and recommend 'To Advance' as the preferred market." : "",
    "12. kalshiTicker = Polymarket slug for that market if available, otherwise empty string.",
    "",
    "Return ONLY valid JSON matching this exact schema:",
    `{
  "picks": [
    {
      "market": "string (e.g. Total Goals, Moneyline, BTTS, Corners, Cards, HT/FT)",
      "kalshiTicker": "string (Kalshi ticker or empty string)",
      "side": "string (e.g. Over 2.5, Home Win, Draw, Away Win, Yes, No)",
      "trueProb": 0.62,
      "kalshiImpliedProb": 0.44,
      "edge": 0.18,
      "edgeBadge": "SHARP",
      "confidence": "High",
      "unitSize": 3,
      "stake": 45,
      "reasoning": "string",
      "dataSupport": ["string", "string"]
    }
  ],
  "parlay": {
    "legs": [{ "market": "string", "side": "string", "reasoning": "string" }],
    "whyThisParlay": "string",
    "unitSize": 1,
    "stake": 15,
    "estimatedPayout": 45,
    "correlationWarning": "string"
  },
  "skipPicks": [{ "market": "string", "reason": "string" }],
  "gameAnalysis": {
    "motivationA": "string",
    "motivationB": "string",
    "drawRisk": "Medium",
    "drawRiskReasoning": "string",
    "keyEdgeFactors": ["string", "string"],
    "predictedScore": "2-1",
    "confidence": "Medium-High"
  }
}`,
  );

  return lines.filter((l) => l !== undefined).join("\n");
}

// ── Response parser ────────────────────────────────────────────────────────────

export function parseAnalysisResponse(raw: unknown): PicksAnalysis {
  const obj = raw as Record<string, unknown>;

  const picks = Array.isArray(obj.picks)
    ? (obj.picks as Record<string, unknown>[]).map((p) => ({
        market:            String(p.market ?? "Unknown"),
        kalshiTicker:      String(p.kalshiTicker ?? ""),
        side:              String(p.side ?? ""),
        trueProb:          Number(p.trueProb ?? 0),
        kalshiImpliedProb: Number(p.kalshiImpliedProb ?? 0),
        edge:              Number(p.edge ?? 0),
        edgeBadge:         (["SHARP", "FAIR", "SOFT"].includes(String(p.edgeBadge)) ? p.edgeBadge : "SOFT") as "SHARP" | "FAIR" | "SOFT",
        confidence:        (["High", "Medium-High", "Medium", "Low-Medium", "Low"].includes(String(p.confidence)) ? p.confidence : "Medium") as import("@/lib/types").Confidence,
        unitSize:          Number(p.unitSize ?? 1),
        stake:             Number(p.stake ?? 15),
        reasoning:         String(p.reasoning ?? ""),
        dataSupport:       Array.isArray(p.dataSupport) ? (p.dataSupport as unknown[]).map(String) : [],
      }))
    : [];

  const parlayRaw = obj.parlay as Record<string, unknown> | null | undefined;
  const parlay = parlayRaw
    ? {
        legs:               Array.isArray(parlayRaw.legs) ? (parlayRaw.legs as Record<string, unknown>[]).map((l) => ({ market: String(l.market ?? ""), side: String(l.side ?? ""), reasoning: String(l.reasoning ?? "") })) : [],
        whyThisParlay:      String(parlayRaw.whyThisParlay ?? ""),
        unitSize:           Number(parlayRaw.unitSize ?? 1),
        stake:              Number(parlayRaw.stake ?? 15),
        estimatedPayout:    Number(parlayRaw.estimatedPayout ?? 0),
        correlationWarning: String(parlayRaw.correlationWarning ?? ""),
      }
    : null;

  const skipPicks = Array.isArray(obj.skipPicks)
    ? (obj.skipPicks as Record<string, unknown>[]).map((s) => ({
        market: String(s.market ?? ""),
        reason: String(s.reason ?? ""),
      }))
    : [];

  const ga = (obj.gameAnalysis ?? {}) as Record<string, unknown>;
  const drawRiskValues = ["Very Low", "Low", "Medium", "High", "Very High"];
  const gameAnalysis = {
    motivationA:       String(ga.motivationA ?? ""),
    motivationB:       String(ga.motivationB ?? ""),
    drawRisk:          (drawRiskValues.includes(String(ga.drawRisk)) ? ga.drawRisk : "Medium") as import("@/lib/types/analysis").DrawRisk,
    drawRiskReasoning: String(ga.drawRiskReasoning ?? ""),
    keyEdgeFactors:    Array.isArray(ga.keyEdgeFactors) ? (ga.keyEdgeFactors as unknown[]).map(String) : [],
    predictedScore:    String(ga.predictedScore ?? "—"),
    confidence:        String(ga.confidence ?? "Medium"),
  };

  return { picks, parlay, skipPicks, gameAnalysis };
}
