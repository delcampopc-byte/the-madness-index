# Selection Sunday review • Build 50

This draft targets games completed through Selection Sunday in Eastern time, including Sunday conference finals and excluding every First Four game. Retain the application's original 64 entrants, team names, seeds, order, regions and padding. The research inventory also contains the other four entrants per season. Those records cannot enter the current scoring fields. Do not use participation in the round of 64 as a model input.

## How to review

Compare against 351a04971fe9bf01abcf13da395e003e6fd6dd9d. The comparison covers 960 rows and 35 statistics each. The 4,269 numeric differences in decisions.csv have one decision apiece. Compare the original and proposed values, then join source to sources.csv for the reference snapshot. Raw page hashes refer to the original retrieval and dynamic pages may since have changed.

- Apply 3,036 non-schedule changes. For the 17 metrics calculated independently from regular-season boxes through 2025, accept a changed candidate only when the source check passed and the provider value supports the candidate at three decimals. For other metrics use the dated table value rounded to three decimals. The 2026 box file was incomplete. TeamRankings TO% means turnovers per possession and FTR means FTA/FGA.
- Use the TeamRankings schedule-strength rank for all fields, with 1 toughest. This changes 866 numbers. Treat this as a proposed provider change across the entire window. Never interpret those 866 differences as confirmed leakage. Keep this research series separate from any future ESPN series.
- Hold 190 source conflicts, 153 rounding or precision disagreements and 24 quadrant cells from 11 teams at original values. For source or rounding review the candidate can come from box.csv and the source column names the reference provider. For quadrant review the candidate is the archived Selection Sunday card. Confirm against official NCAA reports before accepting. The 797 source comparisons flagged in the 68-team study are in cross-checks.csv, including rows where the original matched the box value and teams outside the scoring field.
- Never treat a date query alone as evidence of completeness. The reference uses Monday opening snapshots because Sunday pages omitted Sunday results. For 2026 block percentage the reference uses Tuesday opening. Independently verify game coverage, including late updates, before certifying these fields. Historical source disagreements may also reflect the definition of eligible opponents. Three 2024 provider scoring breakdowns failed the sum check for Oakland, South Dakota State and Longwood. Their original shares are retained.
- The 2011–17 quadrant counts are retrospective RPI reconstructions. Later counts use published RPI or NET records. Matching win totals alone cannot certify quadrant placement.

## ESPN evidence

schedule.csv compares each original with the ESPN season table and the proposed uniform fallback. The season table at https://www.espn.com/mens-college-basketball/bpi/_/view/resume/season/2024 accepts a year but can show postseason results. The original 2024 column matches all 64 final SOR ranks. SOS and SOR are different statistics. Only SOS measures opponent schedule difficulty.

espn-partial.csv preserves exact name matches to the archived first page in three seasons. The March 2024 table lists UConn at SOS 28 with a 31–3 record. The March 2026 table agrees with 44 of 45 original SOS ranks, with Miami the exception. Later pages sometimes redirect to unrelated seasons. Do not fill missing ranks from season-end results or mix providers within the field. Full ESPN recovery and approval of the fallback are open.

## Reproduction

Source archive MI-Selection-Sunday-v0.1.zip has SHA-256 8ab6825ba90e271626ec3b057adbe4ddd44faf9257118f32569e9384457208d7. MI-ESPN-Schedule-Audit.csv has SHA-256 ddcd1bfb1b6f2f755018d81236e8c16bab71e00229a140dcb1f0e2f124af99d2. The original archive includes the game totals and its own formula checks. The repository decision register records all proposed edits without depending on private files for validation.

Run from the repository root.

```sh
python3 scripts/check-selection-sunday.py
node scripts/seed-history.mjs
node --test tests/*.test.mjs
```

The check verifies this snapshot and held decisions. It cannot independently establish the cutoff. Revalidate source dates and field hashes for every revision. Recompute prior-season Seed Fit after any change. Keep Build 45 immutable. No retrospective hit rates from earlier inputs transfer to this draft.
