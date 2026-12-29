# Expanded men's tournament

The season selects the format. Publishing a year requires the complete Selection Sunday field and its official bracket. Until then, the app lists only the available seasons.

| Seasons | CSV rows | Opening Round | Main bracket | Total picks |
| --- | ---: | ---: | ---: | ---: |
| 2011–2019, 2021–2026 | 64 | Excluded | 63 | 63 |
| 2027 onward | 76 | 12 | 63 | 75 |

## Publish a season

1. Add `data/csvs/mi_YYYY_official.csv` with the existing headers, units and Selection Sunday cutoff. Keep one row per school. Enter the **printed regional seed** (1–16) for both schools sharing a slot. Do not use an overall rank or change an earlier CSV.
2. Register the year in `MI_EXPANDED_BRACKETS` in `madness_index.js`. Supply the official semifinal region order and two lists of six shared slots. The registration below is **illustrative only**. Replace all assignments with the published bracket.

   ```js
   2027: {
     regions: 'WEMS',
     automatic: ['E16','M16','S16','W16','E15','W15'],
     atLarge: ['E11','M11','W11','S11','S10','M10']
   }
   ```

   E, M, S and W mean East, Midwest, South and West. Each adjacent pair of regions shares a semifinal. Each listed slot must have two distinct schools in the CSV. The other 52 must have one each. Verify bid type and school names against the [official bracket](https://www.ncaa.com/brackets/basketball-men/d1). The statistics file has no bid-type column.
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

## Preserve the original

The full projection starts with 12 games and advances each winner to its assigned position alongside 52 direct entrants. The remaining game counts are 32, 16, 8, 4, 2 and 1. All 76 teams remain in the statistical reference population. Never replace the CSV with a 64-team version when results arrive.

Scenario changes use the same bracket connections. They preserve the original projection and report downstream picks that would become impossible before applying changes. Keep observed results separate from both forecasts and user scenarios. Opening Round scores and any pool-specific grading remain separate from the historical 63-game comparison.

## Rehearse without a published season

Run `node --test tests/expanded-tournament.test.mjs`. It builds a synthetic field in memory using renamed historical stat lines and checks all 4,096 possible sets of Opening Round winners. The fixture is outside the official data directory and never appears in the season picker.
