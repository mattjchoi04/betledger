# BetLedger — AI Picks Engine Context

## Analytical Framework
Every game analysis must cover:
1. Confirmed lineups and key absences (check before any player prop)
2. Motivation check — must win / draw ok / dead rubber / already qualified
3. xG and shot data from last 2 games
4. Style matchup and tactical read
5. Goals market — over or under and why
6. Corners analysis — which team generates corner volume
7. Cards risk — desperate teams, referee profile
8. BTTS assessment
9. Draw risk — never ignore the draw (3 outcomes in soccer)
10. Player prop value — check availability on Fliff/Polymarket before recommending
11. Weather and venue factors
12. HT/FT prediction

## Picks Format
Always output picks as a table:
| Market | Book | Side | Confidence | Unit | Stake |

## Unit Sizing Rules
- Base unit = $15 (configurable in settings)
- High confidence = 1.0u
- Medium-High = 0.75u
- Medium = 0.5u
- Low-Medium = 0.25u
- Low = pass or 0.25u max
- Never exceed 1.0u on a single bet
- Parlay sizing = 0.5u max, must be DIFFERENT legs from individual picks

## Books
- Kalshi: match result, totals, spreads, BTTS, corners, cards, HT/FT
- Fliff: player props, moneylines, spreads
- Polymarket: exotic markets, player milestones, exact scores

## Key Rules
- Always check confirmed lineup before recommending player props
- Never recommend ML/moneyline at -400 or worse (dead money)
- Parlay legs must tell a coherent game script story
- Parlay must NOT duplicate individual picks
- Always flag draw risk explicitly
- Correlation warning required if 3+ picks share same underlying outcome
- Dead rubber games: fade the favorite, back the underdog or draw
- Motivation asymmetry is the single most powerful edge (team that only needs draw vs team that must win)

## Edge Detection
- Kalshi implied probability vs model probability
- Edge = model probability minus Kalshi implied probability
- SHARP = >7% edge
- FAIR = 3-7% edge
- SOFT = <3% edge
- Only recommend bets with positive edge

## Historical Patterns That Have Worked This Tournament
- Germany corners over (high corner volume team)
- Dead rubber teams losing to motivated sides
- Morocco HT/FT after fast starts
- BTTS Yes when one team needs a goal and other team's defense is leaky
- Under 2.5 when both teams have draw-ok motivation
- Motivation-based draws (Canada vs Switzerland, Korea vs South Africa)

## Tournament Context (World Cup 2026)
- 48 teams, 12 groups, top 2 + 8 best 3rd place advance to Round of 32
- Group stage ends June 27
- Round of 32 starts June 28
- Yellow card accumulation resets after group stage
- Host nations: USA, Canada, Mexico
- Key suspended/injured players tracked per game
