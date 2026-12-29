# Selection Sunday audit • Build 53

**28 December 2026 · Retrospective use only · Historical certification remains open**

Compared with [Build 52](https://github.com/delcampopc-byte/the-madness-index/tree/cb697492e9a48d73d890ea71ce9ce6f9b8dcaaaa), this sweep changes **3,127 of 33,600 statistical cells** across 540 of 960 team-seasons. The 15 official fields cover 2011–19 and 2021–26. Each has the 64 teams that reached the main bracket. Their statistics stop after Sunday’s games, subject to the exceptions below. Identifying the First Four winners is itself hindsight. No First Four box scores enter the calculations.

**The main outstanding problem is schedule strength.** The active 2024 column matches postseason Strength of Record for all 64 teams. Earlier ranks can also contain postseason information. Do not treat this build as a clean pregame validation set or use it to tune volatility.

| Family | Reviewed | Changed | Basis |
|---|---:|---:|---|
| Possessions, extra chances, rebounds, turnovers, steals and assists | 8,640 | 3,087 | Nine rates reconstructed from dated integer totals |
| Shooting, scoring distribution, blocks, close games and wins | 16,320 | 26 | Game logs, two additional box archives and school checks |
| Quadrant wins and losses | 7,680 | 12 | NCAA sheets and dated NET tables |
| ESPN Strength of Schedule | 960 | 2 | Full pregame 2026 snapshot, partial earlier evidence |
| **Total** | **33,600** | **3,127** | **29 of 35 statistics changed** |

A changed cell can reflect a different cutoff, a corrected count, a revised game or rounding. **907 changes are exactly 0.001.** The change count cannot be interpreted as the number of manual errors.

## Review the evidence

- [Changes](changes.tsv) lists all edits and the 75 retained values from the earlier review. Filter Action by changed to isolate the PR. [Season totals](seasons.tsv) includes the Sunday cutoff, coverage and diagnostic comparisons with final ESPN ranks.
- [Calculation inputs](inputs.tsv) has one row per team and season. TeamID identifies the regular-season file, NCAA identifies the team within a season and ESPN is the ESPN team ID. The sheet column is the NCAA PDF page. Names and region keys follow MI, including its 2011 region convention and the legacy 2017 spelling of Saint Mary’s. Historical identifiers, seeds, region labels and row order were preserved.
- [Dated provider checks](provider-check.tsv) records 12 per-game components and nine direct rates. [Adjustments](adjustments.tsv) lists count changes, with inputs and evidence. A count can affect several derived values or leave the rounded output unchanged.
- [Attempt differences](attempt-review.tsv) and [game-level disagreements](box-review.tsv) identify the remaining source conflicts. [Date and score follow-up](game-review.tsv) covers all 86 initial misses. [Source register](sources.tsv) contains URLs, snapshot dates and hashes for the main source files. The audit day is used where a precise retrieval time was unavailable. Dates for game files indicate the analysis cutoff. A later download cannot establish what was available live that Sunday.
- [Changed picks](pick-changes.tsv) shows the actual and locked slots affected. The column w gives the team that advanced. No outcome selected a replacement input.

## What changed in the earlier 1,166 flags

| Earlier finding | Changed | Retained |
|---|---:|---:|
| Wrong or suspect window | 637 | 1 |
| Arithmetic conflict | 257 | 0 |
| Precision | 164 | 16 |
| Reconstruction disagreement | 4 | 54 |
| Previously unresolved | 29 | 4 |
| **Total** | **1,091** | **75** |

Of the 1,091 changed values, 1,007 take the old proposal and 84 take a different value after checking totals. A further 2,036 cells changed outside the original list. The 2018 archive illustrates the cutoff risk. The March 14 page repeated December data. March 12 had the full Sunday game counts. The comparison for 2024 Oakland originally matched a later window, but the corrected possession ratio rounds back to the original value.

The old 58-cell shooting check reused the same underlying game file as PR #7. It established reproducibility only. Additional evidence changed three of those values for 2021 Morehead State and the three-point attempt rate for 2021 Syracuse. The remaining 54 keep their prior values. Retention does not certify a disputed value.

## Reconstruction and limits

### Game logs and box scores

The [regular-season detailed results](https://github.com/sriveerisetti/NCAA_Mens_March_Madness_2025_2026/blob/3cd018e40663210632d3b3a4ce77b8db8c73a20e/Data/MRegularSeasonDetailedResults.csv) have Git blob ID `e9d7e3b1e5e8702d3e8ea943e86db529c7ef91fd`. Restrict to the eligible seasons, games through day 132 and the field IDs. Expand into 30,592 team appearances. Both sides appear when both teams qualified. Verify each final score from made shots. The unadjusted data reproduced all 16,320 existing cells in this family.

NCAA and ESPN team boxes distributed by SportsDataverse matched 30,372 and 30,379 appearances respectively by team, date and both scores. These feeds can share upstream scorekeepers. The three match columns in the ledger describe this strict first pass. Of 86 appearances missed by both, 84 had an ESPN box with the same opponent and scores one day away. Two needed score adjudication. All 86 are recorded separately. The original dates are retained for traceability.

- [South Alabama’s box](https://usajaguars.com/sports/mens-basketball/stats/2013-14/louisiana-lafayette/boxscore/5078) and ESPN support Louisiana’s 102–74 win on March 2, 2014, with South Alabama shooting 21 of 57. The original file implied 102–76 and 22 of 58. The shot correction leaves the displayed rates unchanged at three decimals.
- [Bryant’s home box](https://bryantbulldogs.com/sports/mens-basketball/stats/2024-25/university-of-maine/boxscore/11716), the [America East bracket](https://americaeast.com/tournaments/?id=4312), NCAA and ESPN support 79–59 and 32 of 63 on March 15, 2025. [Maine’s box](https://goblackbears.com/sports/mens-basketball/stats/2024-25/bryant-university/boxscore/16039) and the earlier logs show 77–59 and 31 of 62. Use the host and conference result. The change also adds the missing attempt to the possession total.
- [Wisconsin’s notes](https://uwbadgers.com/documents/download/2015/8/21/release_20130312aaa.pdf#page=40) and [Lipscomb’s box](https://lipscombsports.com/sports/mens-basketball/stats/2013/mercer/boxscore/6065) support retaining the original opposing block counts for 2013 Wisconsin and 2014 Mercer. Lipscomb’s archive also differs on shot attempts. One report alone does not settle every shot.

For the strict matches, check counts when both additional boxes agree against the original. Require corroboration by the dated attempt count or corresponding unrounded rate within 0.000006. Adopt 17 of 54 alternative team totals, keep 37 under review. Use integer team totals, opponent totals prefixed o, wins divided by games and a final margin of five or fewer for close games. Preserve the existing MI true-shooting scale and non-blocked two-point denominator. A block is not guaranteed to be on a two-pointer. This is a limitation of the existing statistic.

### Possessions and related rates

Use TeamRankings opening Monday after Selection Sunday, including Sunday finals. Check games played against the game log for all 960 rows. Multiply each per-game source value by games. Every total is within 0.004 of an integer. Before adjustments, the nine derived rates agree with the direct source within 0.00006 across 8,640 checks. The source register includes two Tuesday pregame comparison pages for 2026 block rate and win percentage. All other direct comparisons use Monday pages.

Estimate possessions as half the combined team and opponent totals for field-goal attempts plus 0.475 times free-throw attempts, minus offensive rebounds, plus turnovers. Use exact integer units of 1/80 possession in the checker. Compute rates before rounding once to three decimals, with ties away from zero.

- Use same-game-count provider revisions before the team played in 2012, 2015, 2021 and 2022. The inputs retain the Sunday game set. Historical revisions can differ from the values displayed live.
- In 2024, the Oakland January 10, Longwood March 9 and South Dakota State December 21 games had zero or partial components despite counting toward games played. Replace only the affected game’s missing or partial quantities. Preserve recorded team turnovers and the player rebound convention. The South Dakota State component change between March 25 and March 30, after elimination, matched its December 21 game exactly. Only that December game enters the rebuild.
- Where the three game files agree on an attempt count for **every game**, use the corroborated total to correct the provider figure. The audit documents 196 such adjustments. The separate shot and possession counts still differ in 209 places across 149 team-seasons. The prefix p denotes the possession inputs. Keep these differences visible pending game-specific evidence. These counts and the 37 pending box decisions overlap.

### Quadrants

Read each of the 576 older NCAA sheet pages and reconcile Division I wins and losses. For 2011–17, use the opponent’s Sunday RPI and game site to apply the later quadrant cutoffs retrospectively. The Q1, Q2 and Q3 upper bounds are 30, 75, 160 at home, 50, 100, 200 on neutral courts and 75, 135, 240 away. These years predate the published quadrant system. Use the printed quadrants in 2018 (RPI) and 2019 (NET).

For 2021–26, use archived NCAA NET tables explicitly marked through that Sunday. These resolve all 11 disputed team records. Keep the five 2021–22 records. In 2026 Iowa, Michigan State, Ohio State and Wisconsin each move one Q2 win to Q1. Northern Iowa moves a Q2 loss to Q3. Prairie View A&M moves a Q1 loss to Q2.

The NCAA sheets classify Nebraska Omaha as non-Division I for 2012 Colorado State and Michigan State. The 2014 Stephen F. Austin sheet does the same for Abilene Christian and Incarnate Word. Those wins appear in the game feed. Preserve the official quadrant counts and document the narrower population.

### ESPN schedule strength

Rank 1 is toughest. Read `resume.sospastrank` by name. The accompanying third-party CSV confused schedule, remaining schedule and record ranks. The eight pinned raw ESPN pages updated March 16, 2026 at 14:46 UTC cover 365 teams. All 64 MI records match the pregame records, and all 45 teams visible in the separate archived ESPN page agree on rank. Miami (FL) moves from 78 to 76 and Troy from 196 to 197.

| Older field | Dated ranks located | Different from Build 52 | Missing |
|---|---:|---:|---:|
| 2017 | 55 | 49 | 9 |
| 2023 | 47 | 44 | 17 |
| 2024 | 41 | 41 | 23 |
| Other 11 fields | 0 | Unknown | 704 |
| **Total** | **143** | **134 known** | **753** |

**All 896 pre-2026 ranks remain in the app as legacy values.** Filter the ledger on SOS_status = held. The dated_SOS column contains recovered values and SOS_ref points to the source. A blank is missing evidence. Replacing only located ranks would collide with six other teams’ legacy ranks and leave mixed dates or mixed metrics within the same field. Field-relative calculations use the full distribution.

Every 2011–19 and 2021 field matches final ESPN SOS, as do 63 of 64 in 2023. Texas and UCLA share a legacy 2023 rank. In 2024 all 64 ranks match final ESPN **Strength of Record** and none match final SOS. Agreement with a final page is a warning about provenance. It cannot identify the original retrieval date. Keep final numbers out of the replacement workflow. To clear a held field, reconcile the full set against a dated ESPN résumé snapshot after the Sunday finals and before the First Four, including team IDs, records, rank direction and the exact statistic. Do not stack draft PR #8 onto this correction.

## Impact on historical selections

| Retrospective measure | Build 52 | Build 53 |
|---|---:|---:|
| Actual opponents | 591 / 944 | 591 / 944 |
| First round | 310 / 479 | 308 / 479 |
| Locked slots | 498 / 944 | 490 / 944 |
| Locked points | 1,098 | 1,030 |
| 2026 actual opponents | 43 / 63 | 43 / 63 |
| 2026 locked slots | 40 / 63 | 38 / 63 |
| 2026 locked points | 93 / 192 | 69 / 192 |

Across all seasons, 16 actual matchup picks and 22 locked picks change. The 2018 projected champion changes from Villanova to Cincinnati. The 2026 locked Elite Eight and semifinal selections change from Michigan to Virginia and Arizona, respectively. These are changes from updated inputs under fixed scoring. Locked credit follows advancement in the slot even if the opponent changes. Omit the unplayed 2021 Oregon–VCU game from scoring. Round weights double from 1 to 32.

The frozen Build 45 control is a separate comparison. Its archive replay matched its reference files byte for byte with 47/63 actual, 41/63 locked and 72/192 points. Its audit CSV and the entire calibration directory are unchanged.

## Repeat the checks

Run from the repository root with Python 3.10+ and Node 24.

```sh
python3 scripts/check-selection-sunday.py
node --test tests/*.test.mjs
python3 scripts/check-selection-sunday.py --require-complete
```

The first command rebuilds the nine provider rates, replays the documented possession adjustments and checks every official value against the ledger. It checks bracket slots, point identities, records and known NCAA exclusions. The second runs the app tests. The final command **intentionally exits nonzero** while evidence remains open. A successful arithmetic check cannot verify the historical availability of a source.

This audit used automated extraction and explicit reconciliation. It does not establish that all inputs can be collected and independently checked within 36 hours in 2027. Preserve the original dated pages or exports, record the retrieval time and game counts, compare a second entry or box total, and resolve any differences before freezing the forecast.
