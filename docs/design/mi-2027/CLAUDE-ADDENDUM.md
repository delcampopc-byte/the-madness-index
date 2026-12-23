# The Madness Index 2027 · Claude design addendum

**Read after** START-HERE.md and VISUAL-SPEC.md from the December 22 design handoff. This addendum extends that package. It does not replace it. Where the two differ, the conflict and the reason are listed in section 2.

**What this adds**
- The full Compare page below the verdict: matchup factors, where the baseline comes from, volatility, and team profiles.
- One type scale, grid and row component shared by every section.
- One app shell (masthead and bottom nav) for both Compare and Bracket.
- A full regional bracket, Round of 64 through Elite Eight.
- Data mapping for every number shown, team-color fallback rules, and extra review checks.

**Reference images** are in `references/`, at 2× scale, 1440 and 390 logical px wide. Like the earlier PNGs, they show layout and emphasis. They are not a source of team assets, and the numbers in them are fixtures.

| File | Shows |
| --- | --- |
| MI-Claude-Compare-Desktop.png | Compare, desktop, baseline drivers collapsed (default) |
| MI-Claude-Compare-Desktop-Drivers-Open.png | Same, after "Show the 10 drivers" |
| MI-Claude-Compare-Mobile.png | Compare, phone |
| MI-Claude-Bracket-Desktop.png | Midwest bracket, desktop |
| MI-Claude-Bracket-Mobile.png | Midwest bracket, phone |
| MI-Claude-Type-And-Grid.png | Type scales, tokens, grid |

Put this file and `references/` beside the other handoff files under `docs/design/mi-2027/`. Keep them out of the app bundle and the service-worker cache.

## 1 · The fixture: Build 49, not Build 45

The images use the live Build 49 engine on the 2026 field, Michigan (A) vs Virginia (B), with the round set to E8. Build 49 picks **Michigan**. The earlier studies pick Virginia because they used Build 45. Per START-HERE, the screen follows the current model. Never hardcode any number below.

| Value | Build 49 | Engine source |
| --- | --- | --- |
| Baseline gap | Michigan +0.644 | `base_diff` |
| Matchup adjustment | Virginia +0.438 | `int_diff` (−0.43784) |
| Final Delta | Michigan +0.206 | `final_delta` (0.20621) |
| Perimeter / Rim / Foul / Rebounding / Turnovers | UVA 1.300 · MICH 0.596 · MICH 0.380 · UVA 0.082 · UVA 0.031 | applied channel effects, see §5 |
| Defense / Offense / Résumé pull | MICH 0.458 · 0.167 · 0.019 | see §5 |
| Volatility | 63, Moderate; higher than 71% of 2,016 pairings; chaos line 45, Virginia | `volatility` |
| Locked bracket | Michigan beats Howard, Georgia, Alabama, Virginia and Arizona; Florida wins the title by 0.057 | bracket replay |

## 2 · Decisions that differ from the earlier studies

| Topic | Earlier study | This addendum | Why |
| --- | --- | --- | --- |
| Sign convention | Signed values relative to the featured team | Unsigned magnitude plus the favored team's code: `+0.596 MICH`. The bar points toward that team's side. | Correct whichever side the pick is on, and color is never the only cue. With the pick on the left, signed values would have negative numbers pointing right. |
| Masthead | Bracket had its own centered Fraunces masthead | Both screens use the dark Courtside masthead and bottom nav. The bracket keeps paper and Fraunces below the masthead. | Bracket and Compare read as one product. The handoff left this open. |
| Depth of Compare | Verdict, five factors, ledger | Adds Baseline, Volatility and Team profiles sections in the same anatomy | The handoff requires volatility, identity, seed fit, marks and deeper evidence to have a home. |
| Bracket depth | Round of 32 to Elite Eight | Round of 64 to Elite Eight, plus projected finish and projected upsets in the panel | Uses the full region and fills the panel with real consequences. |
| Actions | "Try Michigan on a copy" | "Edit matchup", "Open matchup log", "Open the Elite Eight in Compare" | No action ships before its feature works. |

This also supersedes sections 4–5 of Claude's earlier CLAUDE_HANDOFF.md (the Build 46 mirrored scorecard and bracket). Those predate Build 49 and its gain/penalty channel weights.

## 3 · Shared shell

- **Desktop masthead:** height 72, background `#090F18`, 1 px rule `#324050`, 50 px side padding. From left to right:
  - `assets/img/logos/madness-index-home-logo.png` at 207 × 41.
  - Nav: Bracket, Compare, Field leaders, Matchup log. 18 px, 56 px gaps. Active item white bold with a 3 px white underline; others `#B9C6D4`.
  - Dataset and mode control: "2026 / Original MI ▾", 18 px bold, at least 44 px tall.
- **Phone header:** height 64; the logo at 156 × 31; "Original MI" (16 px bold) and a 44 px menu button.
- **Phone bottom nav:** Bracket, Compare, Leaders, Log. 24 px stroke icons with 14 px labels. Active item has a 3 px white top bar. Reserve the safe area at the bottom.
- **Context bar** (both screens): 72 px tall. The breadcrumb sits at the left in 18 px bold, e.g. "Midwest / Projected Elite Eight" or "2026 / Men's tournament". The right side holds 15 px meta.
  - Compare adds on-page links: Pick · Baseline · Volatility · Profiles.
  - The bracket shows "Results hidden" there.

## 4 · Type, grid and tokens

**Compare (Courtside):** five sizes.

| Role | Face | Desktop | Phone |
| --- | --- | --- | --- |
| Team name | Barlow Condensed Bold Italic | 80 | 30 |
| Verdict | Barlow Condensed Bold | 64 | 38 |
| Section heading | Space Grotesk Bold | 30 | 22 |
| Body, row labels, values | Inter Regular/Bold | 18 | 16 |
| Meta (column heads, notes) | Inter Regular | 15 | 14 |

Phone summary figures (Baseline / Matchup / Final Delta) use Barlow Condensed 30, the team-name size. Numbers are always tabular lining figures, at the size of their row. No other sizes.

**Bracket (Sports Page):** Fraunces Bold for display; Inter for everything else.

| Role | Desktop | Phone |
| --- | --- | --- |
| Region and pick name | 56 | 38 |
| Panel section heading | 28 | 22 |
| Round heading | 20 | 16 |
| Body, team rows | 18 | 16 |
| Meta | 15 | 14 |

**Tokens:**
- **Courtside:** canvas `#090F18`, surface `#101B2A`, rule `#324050`, secondary text `#B9C6D4`, inner row rule `#1C2838`, empty track `#16243A`.
- **Paper:** `#FAF8F1`, ink `#172630`, rule `#BDBDB2`, muted `#536068`, action `#9E361A`.

**Compare grid (desktop):** every section below the verdict repeats one layout.
- 50 px margins.
- An evidence column (`minmax(0,1fr)`), a 1 px rule, and a 400 px summary column, with 48 px column gaps.
- Sections are separated by a 1 px top rule, with 48 px top and 56 px bottom padding.
- The heading sits at the top of each column.

**Phone:** a single column with 16 px padding; sections are separated by rules. Nothing widens a 320 px screen.

## 5 · Components and data mapping

### Delta row (the core component)

- **Desktop:** grid `224px | minmax(0,1fr) | 120px`, minimum height 48 px.
  - The label is 18 px. Totals are bold white; child rows are regular `#B9C6D4` with a 20 px indent.
  - The track has a 1 px center axis in `#324050`.
  - The bar is 14 px tall and grows from the axis toward the favored team's side, in that team's bar color (§6).
  - The value is right-aligned 18 px, `+0.596`, followed by the team code in `#B9C6D4` 600 in a fixed 48 px slot so codes align.
- **Phone:** the label and value share one line (16 px), and a 10 px bar sits under them on a full-width track with the center axis.
- **Column head:** factor label, `◀ Michigan` in A's color, `Virginia ▶` in B's color, and "Edge". 15 px, with a 1 px rule below.
- **Scale:** one scale per page for every Delta bar, so the same value is the same length in every section.
  - Half the track = S MI units, where S is the largest absolute value shown on the page, rounded up to the next 0.05. The fixture uses 1.35.
  - Clamp at the half-track. Never rescale per section.
- **Rounding:** display 3 decimals. Each row is rounded on its own; totals use full precision. Say so once under the matchup factors.
- **Exact tie:** a value of exactly 0 has no bar and reads `0.000 even`, with no team code. A Push verdict reads "MI calls it even" and nothing gets winner styling.

### Section 1 · What moved the pick

- **Rows:** the five channels, sorted by absolute applied effect. The top two are bold.
- **Applied effect** for channel k, from A's side:
  `c = interactions.channels[k]`
  `effect = c.aAdj * a.resumeIntTrust - c.bAdj * b.resumeIntTrust`
  A positive effect favors A. The sum over all channels must equal `int_diff` within 1e-9. Compute this in presentation code from the existing outputs; do not re-implement scoring.
- **Labels:** turnover_pressure → Turnovers; rebounding_pressure → Rebounding; foul_pressure → Foul pressure; rim_access_pressure → Rim access; perimeter_variance_pressure → Perimeter play.
- **Total row:** "Net adjustment" = `int_diff`.
- **Summary ledger** ("{Winner}'s edge"): Baseline gap, Matchup adjustment, and `[Δ] Final Delta` (bold), each as magnitude plus team code. Then:
  - one sentence;
  - a primary button "Edit matchup" (white, 56 px, wired to `#editMatchupBtn` behavior);
  - a text button "Open matchup log" (`#miLogShelfToggle`).

### Section 2 · Where the baseline comes from

- **Default rows:** Defense, Offense, Résumé pull, then the total Baseline gap.
  - Defense = `a.mi_def_eff - b.mi_def_eff`.
  - Offense = `a.mi_off_eff - b.mi_off_eff`.
  - Résumé pull = `(a.mi_base - a.raw_base) - (b.mi_base - b.raw_base)`.
  - Baseline gap = `base_diff`.
- **Toggle:** a "Show the 10 drivers" button with `aria-expanded`. The count comes from the data.
- **Driver rows** under each subtotal, from `coreDetails[].points` differences:
  - Offense: orb, efg, to_inv, ftr, plus `offBreadth`.
  - Defense: def_efg, drb, opp_to, opp_ftr, plus `defBreadth`.
  - Sort within each group by absolute value.
  - Drivers must sum to their subtotal, and subtotals to `base_diff`, within 1e-9.
- **Labels:**
  - Offense: Offensive rebounding, Effective FG%, Turnover avoidance, Free throw rate, Offensive breadth.
  - Defense: Defensive rebounding, Opponent eFG%, Forcing turnovers, Free throw prevention, Defensive breadth.
- **Ledger:** each team's `mi_base` (3 decimals) and the Baseline gap. Then a sentence naming the larger subtotal's share of the gap, plus one meta line stating the bar scale.

### Section 3 · How much the game could swing

This is not a Delta, so it uses the same row geometry with a different track.

- **Rows:**
  - Tempo (`quarters.tempo`)
  - Effective possessions (`epr`)
  - 3-point dependence (`threePoint`)
  - Extra scoring chances (`scpg`)
- **Score:** `round(norm × 100)`. The bar fills from the left edge of an empty `#16243A` track, with a 1 px tick at 50. Its color is the bar color of the team in `ownership.side`, and the value shows the score plus that team's code.
- **Column head:** Swing factor · Calmer … Wilder · Score · owner.
- **Ledger:**
  - Volatility: `score100 · tier`.
  - Among {season} pairings: "Higher than N%", where N = the share of all unordered pairs in the loaded field with a lower `score100`. Compute once per dataset load.
  - Chaos line: `chaos.thresholdScore · {beneficiary team}`, or "balanced" when there is no beneficiary.
- **Range strip** under the ledger:
  - 14 px track from the season minimum to maximum, with a band for p10–p90 labeled "Middle 80% of {season} games: p10–p90".
  - Dashed 2 px chaos line in the beneficiary's color; 4 px white marker for this game.
- **Fixed sentence:** "Volatility describes range, not odds, and never changes the pick."

### Section 4 · Who these teams are

A table with columns Trait | Team A (A's color) | Team B (B's color), 18 px rows with `#1C2838` rules.

| Trait | Shows | Source |
| --- | --- | --- |
| Résumé | Tier and trust | `resumeTier`, `baseTrustApplied` / `resumeIntTrust` |
| Seed fit | Tier and z | `seedDisplacementA/B.tier`, `displacement_z` |
| Tournament identity | Role and score | `resolveIdentityContext(a, b, round)`: role plus value, using copy.json labels ("authenticity" for LFI, "credibility" for LCI) |
| Profile mark | Name and severity | The team's profile marks |

The ledger states that only the résumé enters the Delta, and links to each team's details (identity, seed fit and marks tiles). Phone shows short values. The trust detail moves into the closing sentence.

### Hero and verdict

- **Team fields:** two equal fields, 200 px tall.
  - Background: the team's field color (§6), with a 6 px primary lower edge.
  - A 250 px white end panel with a 52 px slanted inner edge and a primary stripe behind it.
  - The native logo is contained in the panel. If the image fails, hide it and show `shortName` in the panel; never recolor the mark.
  - "No. N seed" 18, the name at 80 in uppercase italic, the nickname 18.
  - A 68 px "VS" disc on the center line.
- **Phone:** the logo in a 76 px white tile above "N NAME" (30) and the nickname (14).
- **Verdict:** "MI picks {Winner}" (64 / 38), then one 18 / 16 sentence. Build it from data:
  - **Both parts favor the winner:** "{W} leads at the baseline and the matchup adds to it."
  - **Winner holds the baseline against the matchup:** "{W}'s {largest baseline subtotal} builds the lead. {L}'s {largest opposing factor} cuts it to {Δ} MI units, and {W} holds on."
  - **The matchup flips the pick:** "{L} starts ahead, but {W}'s {largest factor} flips the pick."
- **Footer band** (surface color, 15 px): "Delta measures the edge in MI units, not points. MICH and UVA name the team each value favors." Show the codes in use, plus "Matchup glossary" (`#glossaryDrawer`).

### Bracket

- **Desktop tree:** four columns of 210 px with 24 px gaps. Rows are 48 px, games are 16 px apart, and each later round is centered on its two predecessors.
- **Team row:** seed (15, muted, 22 px slot), logo (26 px contained), name (18), and a check for the projected winner.
  - Winner: bold, with a 2 px ink bottom rule.
  - Other team: muted, with a 1 px rule.
- **Connectors:** 2 px elbows in the winner's line color (§6), meeting at the column gap's midpoint.
- **Elite Eight pick:** labeled "MI pick". Background is the team's field color with a 4 px primary lower edge, white text, and the logo on a white tile. Below it: "Next opponent · Final Four" and that team.
- **Panel** (to the right of a 1 px rule):
  - "MI's {round} pick", the name (56), and the logo.
  - One sentence and the link "Compare the two teams →".
  - **Projected finish:** the picked team's remaining games in the locked bracket, ending with the game it loses or the title.
  - **Projected upsets:** in this region, games where the projected winner has the worse seed number.
  - Primary button "Open the Elite Eight in Compare", returning to the same slot and scroll position.
- **Result rows:** a meta line ("Final Four" … "by 0.782"), then the winner's logo, seed and name in bold, followed by "over {seed} {team}" in muted text.
- **Phone:** two adjacent rounds with previous and next round buttons, then the panel. No miniature full bracket.

## 6 · Team color rules (bind to the registry, never hand-pick)

Apply these in order. The thresholds are WCAG: 3:1 for graphics, 4.5:1 for text. Counts are across all 281 registry entries.

| Use | Rule | Registry result |
| --- | --- | --- |
| Bar color on `#090F18` | First of primary, secondary, tertiary with ≥ 3:1 against the canvas; else `#B9C6D4` | primary 146 · secondary 103 · tertiary 25 · neutral 7 |
| Connector line on paper | First of primary, secondary, tertiary with ≥ 3:1 against `#FAF8F1`; else ink | primary 202 · secondary 64 · tertiary 8 · neutral 7 |
| Field and pick surface (white text) | First of secondary, primary, tertiary with ≥ 4.5:1 against white; else `#101B2A` on dark or ink on paper | secondary 152 · primary 107 · tertiary 12 · neutral 10 |
| Lower edge, stripe | Always primary (decorative) | — |
| Two similar bar colors | If the two teams' bar colors are within ΔE2000 15, team B moves to its next eligible color | — |

Fixture checks:
- Michigan's gold primary is 12.6:1 on the dark canvas, so it is the bar color. On paper it is only 1.4:1, so the line uses navy.
- Virginia's orange works in both places.
- Kentucky's secondary is white, so its field uses the primary.


## 7 · Accessibility and behavior

- **Real controls:** buttons and links only, with visible focus and targets of at least 44 px.
  - The driver toggle uses `aria-expanded` and keeps focus in place.
  - The "On this page" links move focus to the section heading.
- **Announcements:** keep the live-region verdict announcement from `#verdictShell`.
- **Swapping teams** swaps the fields, the column heads, each bar's side and the codes together. No row may keep a stale side.
- **Phone layout** stacks every section in the desktop order. Extra data lives behind the same toggle, not in hidden tooltips.
- **Long names** (Tennessee St., Miami (OH)) use `shortName` in bracket rows and never truncate in Compare. Test at 320 px.

## 8 · Add to the PR checklist

- [ ] Channel effects sum to `int_diff`; subtotals sum to `base_diff`; drivers sum to their subtotal (all within 1e-9). Run this for every 2026 pair, in both orders.
- [ ] Every displayed row keeps its team code after a swap, and its magnitude does not change.
- [ ] Push renders without a winner; a zero row renders "0.000 even".
- [ ] The color rules run over the full registry, the counts are compared with the historical §6 snapshot, and the registry remains unchanged.
- [ ] The volatility percentile and p10–p90 are recomputed when the dataset changes.
- [ ] Browser captures at 1440 × 960 and 390 × 844 sit next to the matching `references/` image, each marked matched, adapted (with reason) or unresolved.

## 9 · Suggested order inside the handoff's plan

1. **PR 1 (Courtside result):** shell, hero, verdict, Section 1 and its ledger. This matches the earlier pages 3–4 with the sign and shell changes above.
2. **PR 2 (rest of Compare):** Sections 2–4, the driver toggle and the phone layout.
3. **PR 3 (Sports Page bracket):** the regional tree and panel. Keep scenario copies for PR 4, as already planned.
