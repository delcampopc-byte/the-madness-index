# Phase 2 · Historical input and baseline audit

**Decision** — Keep the 2026 control frozen. Recover dated inputs before picking a challenger or tuning interaction weights. All scenarios run in memory. No historical CSV, production scoring rule or forecast has changed.

## Reproduce

Use Node 24 from the repository root on the research branch. Choose new output paths on each run. No network access or npm packages are required.

```sh
node --test research/lab.test.mjs research/phase2/audit.test.mjs
node research/run.mjs ../phase2-reference
node research/phase2/audit.mjs ../phase2-audit
node research/phase2/sensitivity.mjs ../phase2-reference ../phase2-audit
node research/phase2/build.mjs ../phase2-audit
```

Open MI-Phase-2-Audit.html offline in a current browser supporting DecompressionStream. Choose a test, inspect its changed picks and use the team table to trace the original baseline. The year selection controls the experiment. The team table has a separate season selector. The eight-season comparison always uses the original model runs.

## Scope and interpretation

Build 45 control commit 7b1f14512bec20ac4aafe49bdebbb74c7581d7ad reproduces 47 of 63 actual matchups, 41 of 63 locked picks and 72 of 192 points in 2026. The mirrored scoring experiment is called Build 46. Neither version has been calibrated in this audit.

The audit checks 15 fields of 64 teams from 2011 through 2026, excluding 2020. It reconstructs the eight drivers, field standardization, résumé trust and combined baseline from the inputs received by the engine. All 960 baselines matched within 1e-9. A match can coexist with a faulty source value, missing column or wrong date. The independent calculation checks arithmetic while sharing the control's parsed inputs.

Only 2014–2019 and 2021–2026 are graded. The 755 graded slots exclude the First Four and the 2021 Oregon–VCU no-contest. Actual mode uses the observed teams. Locked mode advances each model's picks independently and credits the correct team in a slot even when the opponent differs. Points double by round from 1 through 32. Higher seed skips equal seeds in actual mode and takes the top slot in locked ties. A changed downstream pick can reflect a different opponent. The trial totals overlap and should never be added together.

## Six isolated tests

| Test | What changes | What remains uncertain |
| --- | --- | --- |
| 2023 rebounding | Test .755 for Tennessee's imported 755. This changes 17 Build 45 locked picks and increases that season's points from 50 to 87. Build 46 drops from 56 to 51. | The source rate is unverified. The 12-season Build 46 points lead over Build 45 falls from 60 to 18 under this assumption. |
| 2024 headers | Map four rate columns, derive win rate from wins and losses and interpret TCU's malformed .515. as .515. Five inputs are missing on every row under the original parser. | Confirm the original export, TCU value and record discrepancies. Mapping and the TCU assumption are evaluated together. |
| 2018 entry | Compare regional seeds with the NCAA bracket before the First Four. Substitute only the record-based win rate. A difference above .00101 flags 63 teams. | These records cannot date the other statistics. A mismatch alone does not prove leakage. |
| 2025 steals | Test .082 for Omaha and Wofford in place of .82. | The earlier workbook also shows .82. Confirm the provider, units and actual values. |
| Schedule rank | Reverse only the modern rank component for 2021–2026. This changes 57 of 384 tiers and one locked Build 45 pick. | Check provider direction by season before adopting a convention. |
| Turnover lookup | Use otpp on both sides of the matchup instead of the absent opp_to field. Keep the forcing coefficient at .55. | Build 45 changes 56 locked picks, with 18 corrections and 18 new misses. A functional repair and a predictive gain are separate questions. |

A separate exploratory comparison sets aside 2018, 2023, 2024 and 2025 after inspection. On the other eight seasons Build 46 scores 517 points, Build 45 scores 473, baseline MI scores 522 and higher seed scores 679 out of 1,535. No cutoffs have been authenticated. This subset cannot serve as an independent validation sample. Results use the inherited outcome ledger.

## Evidence files

- audit.json contains the run ID, source hashes, assumptions, reference links, field checks, reconstructed scores, findings and changed picks. The run ID covers the audit computation and its pinned inputs. The timestamp records the replay date.
- team-checks.csv lists the original loaded inputs, trust tiers, flags and reconstructed baseline per team. Missing cells and neutral standardized values are distinct.
- trials.csv contains per-season totals. Affected counts cover changed entrants or a Delta change over 1e-9. Changed counts cover different selected teams. A miss is a correct pick turned incorrect.
- changes.csv lists original and proposed entrants and winners for changed predictions. Filter by test, model, mode and year. Model keys control and patch mean Build 45 and Build 46.
- trials.ndjson and team-trials.ndjson hold full-precision per-game and team comparisons. Each line is one JSON object.
- season-sensitivity.csv compares unmodified models across all, set-aside and remaining seasons.
- The distributed evidence archive also includes the automated test log and a checksum list.

## Before calibration

Recover dated exports for 2023 and 2024 first. Keep raw data immutable, version every mapping, and record provider, units, final game included, capture time, schedule direction and quadrant date. Reject ambiguous headers, missing required fields, duplicate slots and impossible rates before computing field averages. Reconcile 2018 and 2025 independently. Review the foul-pressure sign against its intended basketball meaning separately. Freeze a validated reference and evaluate lookup repairs independently of the planned weight experiments. Set acceptance criteria before inspecting tuning results.
