# Expanded men's tournament

The season selects the format. Publishing a year requires the complete Selection Sunday CSV and the Final Four regional pairings. Until then, the app lists only the available seasons.

| Seasons | CSV rows | Opening Round | Main bracket | Total picks |
| --- | ---: | ---: | ---: | ---: |
| 2011–2019, 2021–2026 | 64 | Excluded | 63 | 63 |
| 2027 onward | 76 | 12 | 63 | 75 |

## Publish a season

1. Add `data/csvs/mi_YYYY_official.csv` with the existing headers, units and Selection Sunday cutoff. Keep one row per school. Enter the **printed regional seed** (1–16) for both schools sharing a slot. Do not use an overall rank or change an earlier CSV.
2. Set the Final Four pairings for that year in `MI_EXPANDED_BRACKETS` in `madness_index.js`. This is the only required configuration. For example, if West plays East and Midwest plays South, use the following entry.

   ```js
   2027: { regions: 'WEMS' }
   ```

   Replace this example with the official pairings. E, M, S and W mean East, Midwest, South and West. The first two letters form one semifinal and the last two form the other. The order of rows in the CSV is independent of this setting.

   MI pairs the two schools that share a region and seed. For example, two rows with South and seed 10 play each other for the South No. 10 spot, even if the rows are far apart. Do not add a matchup column or enter any matchup lists. The validator requires all 64 regional seed positions, with 52 single entries and 12 pairs. Compare the detected schools with the [official bracket](https://www.ncaa.com/brackets/basketball-men/d1) to catch a school assigned to the wrong slot.
3. Rebuild the school finder and the prior-season Seed Fit data. Use the normal build revision process to refresh the offline cache when publishing a new field. Run the checks below and inspect the 12 pairings against the bracket before freezing any picks.

   ```sh
   node scripts/fields-index.cjs --write
   node scripts/seed-history.mjs
   node scripts/opening-round.mjs 2027
   node --test tests/*.test.mjs
   node scripts/fields-index.cjs
   node scripts/check-courtside.cjs
   node scripts/check-startup.cjs
   python3 scripts/check-mobile.py
   ```

## Run only the Opening Round

`node scripts/opening-round.mjs 2027` prints JSON and exits without simulating the Round of 64. It fails clearly if the season is unavailable. The command uses the same `Courtside.openingRound(csv)` function as the test harness. It reads all 76 schools for field-relative statistics and scores only the 12 scheduled games. An exact tie has a null winner and blocks automatic advancement in a full projection.

The report uses zero-based indexes. `slot` is the Opening Round game, `position` is its destination in the 64-team field, and `nextSlot` is the receiving game in the 75-game bracket. The order follows the bracket, independent of CSV row order and tip times.

### Optional bid labels

The report returns `bid: null` for unclassified games. If verified bid information is useful, add `automatic` or `atLarge` to the year entry. Each accepts a list of up to six shared slots, such as `automatic: ['W16']`. Both lists can be omitted or partial. Each entry must match an actual pair in the CSV and may appear only once. Labels never determine opponents, scores, picks or advancement.

## Preserve the original

The full projection starts with 12 games and advances each winner to its assigned position alongside 52 direct entrants. The remaining game counts are 32, 16, 8, 4, 2 and 1. All 76 teams remain in the statistical reference population. Never replace the CSV with a 64-team version when results arrive.

Scenario changes use the same bracket connections. They preserve the original projection and report downstream picks that would become impossible before applying changes. Keep observed results separate from both forecasts and user scenarios. Opening Round scores and any pool-specific grading remain separate from the historical 63-game comparison.

## Rehearse without a published season

Run `node --test tests/expanded-tournament.test.mjs`. It builds a synthetic field in memory using renamed historical stat lines and checks all 4,096 possible sets of Opening Round winners. The fixture is outside the official data directory and never appears in the season picker.

## Bracket impact in Courtside (Build 58)

Before publication the year picker explains the expansion. Only published years are selectable. Expanded fields retain quick comparison and add two lists, Opening Round and Round of 64. Select a game for matchup setup or open its impact link for both possible opponents. The same links appear on matchup results and on later games when a decision reaches them.

The bracket dependency report is available from setup, Bracket and More. It defaults to a 63-pick pool. Change to 75 to include the 12 Opening Round picks. This setting changes the first round shown when opening a fresh bracket, the count in the preview and the CSV export. It stays on this device for the chosen season. Exports use named teams from the working projection. Check how your pool treats unresolved slots, submission deadlines and points separately. MI does not grade a pool or send picks to an organizer.

### Reading the report

- MI tests each Opening Round game individually, forcing each winner in turn. Other branches use the working bracket. MI picks on the tested path are recalculated without overrides until the paths advance the same team, reach the title or encounter a Push. Each round count is the number of Opening Round games that change its projected winner. Several tests can affect the same later game. The counts are neither odds nor a measure of volatility.
- The personal preview keeps any viable pick by default. It marks impossible picks, shows proposed replacements, and flags new disagreements with MI. Review a different winner in any affected game to see the consequences. An exact tie has no MI winner. Choose explicitly if the path cannot continue. Apply changes only to the working copy. Cancel discards the preview, Undo restores the previous state, and Save creates a separate bookmark.
- Enter observed Opening Round winners manually in the report. Pending clears an entry. The device stores results separately by year and pair of school names. Review results on a copy evaluates all recorded outcomes together, including paths that merge. Neither saving results nor exporting the current bracket updates picks. Results are never fetched from a live feed or included as a results record in a shared link.

### Regression checks

Run the Node tests and startup checks above, then run `python3 scripts/check-impact.py` with the same browser prerequisites as `scripts/check-mobile.py`. This serves a temporary mock publication on localhost with a deliberately changed seed matchup. It does not write field data. The browser checks exercise both round lists, the report, exports, manual results, editing, cancellation, saving, restoration, undo and offline reopening. The model checks include all 4,096 outcomes, a Push, paths that merge, a changed champion and a still-valid pick despite a new MI recommendation.
