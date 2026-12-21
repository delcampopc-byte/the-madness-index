# The Madness Index · Research Lab

This directory is an isolated Node 24 research harness. The production app, its cache, scoring source and season files are untouched. No server, network access or package install is needed with the original checkout.

## Run

From the repository root, choose a fresh output directory outside the checkout.

```sh
node --test research/lab.test.mjs
node research/run.mjs ../mi-results-01
node research/run.mjs ../mi-replication-01 research/example.json
```

Open the generated MI-Research-Lab.html locally in a current desktop browser with DecompressionStream support. The file contains its data. Use **Trace Virginia ’26** to inspect the Midwest Elite Eight, then follow the semifinal. Select a season from the chart for a round breakdown. To examine the 36 opening upsets created by the original matchup adjustments, select **Filter Build 45**, **Round of 64** and **Matchup-created upsets**. The resulting 7 hits for Build 45 and 15 for Build 46 use the same 36 games. Changing the filter source to Build 46 selects a different sample of 24 calls with 5 hits. The overview always shows the chosen season and mode. Explorer filters affect the list and its CSV only.

## Files in a run

- MI-Research-Lab.html contains both replay modes and all model rows. CSV export from the dashboard includes one row per model for each filtered slot. The observed margin belongs to the actual participants. Only margin_if_exact can be attributed to the listed projection.
- manifest.json records a deterministic configuration and code ID, generation time, input hashes, annual semifinal order, model parameters, source URLs, Node version, channel order and order diagnostics. Generated time describes this retrospective run. It is not a pregame forecast time.
- games.ndjson contains the unrounded per-model ledger including ungraded cases. Join by runId, model, mode and id. The year, round and one-based slot form the id. Slots are numbered across the entire round. Predecessors identify feeder games. The obs object holds the independent observed path. Role is descriptive and archetype remains Unassigned.
- inputs.json holds the parsed season headers and original cell strings after the control parser's whitespace handling. Pinned raw CSVs remain in the repository.
- summary.csv has per-season and pooled counts. Points apply to locked brackets. Upset calls compare the model's own entrants. An actual upset uses the real entrants. Use actual mode for head-to-head upset precision, false signals and capture. Divide upsetHits by upsetCalls, missed calls by upsetCalls, and captured by actualUpsets respectively. A zero denominator is unavailable.

## Scoring and integrity

The pinned source is delcampopc-byte/the-madness-index at 7b1f14512bec20ac4aafe49bdebbb74c7581d7ad. engine.mjs adapts the archived MI_CONTROL_2026 runner to select the exact season. It executes the verified Build 45 script in a DOM stub, stops before rendering, and reads compareTeams results. SHA-256 pins normalize CRLF to LF. If working files drift, Git must have the original blobs locally. Missing or mismatched inputs stop the run. Keep generated runs outside the public site.

seasons.json stores the regional order and signed margins in round order from MI-2014-2026-Games.csv (SHA-256 662f1d6a18ef318e77474010cf5a7501ef1f787f4197cd57c6929ccb7a9139a5). The first two regions feed one semifinal, the last two the other. Top slot is A. The only missing margin is Oregon–VCU in 2021. Oregon advances only on the observed path, and the slot earns no points. The 12 fields have 755 graded games and 2,303 possible points. The 2011–2013 fields are used only for the team-order audit. No 2020 tournament or First Four is graded.

pins.json includes independent pick digests from slot-comparisons.csv in MI-Build-46-Comparison.zip (archive SHA-256 6ea703be70c922fea904d19d05d8c8d11c0640bea91f9fe219f9759a49cab484). Each season's digest covers round, slot, mode, actual opponents, winner and both projected entrants and pick for each registered reference model in order, pipe-separated, LF between rows. The 2026 archive replay matched byte for byte before adaptation. Each run checks all historical paths, pooled results, order counts, and score reconciliation to 1e-9. Do not regenerate the expected digests from runner outputs.

| Model | Actual | Opening | Locked | Points |
| --- | ---: | ---: | ---: | ---: |
| Build 45 | 485/755 | 248/383 | 397/755 | 782 |
| Build 46 | 493/755 | 256/383 | 419/755 | 842 |
| Order average | 485/755 | 248/383 | 397/755 | 782 |
| Baseline MI | 491/755 | 261/383 | 413/755 | 783 |
| Higher seed | 531/744 | 277/383 | 480/755 | 1,037 |

Build 45 preserves asymmetric multipliers. The original 2026 replay yields 47 actual hits, 41 locked hits and 72 points. The separate mirrored experiment implements the scoring portion of build-46-scoring.patch (SHA-256 f693c0400356c1c824348c88bceb73204c031d2bd7bc27c1236f021d9426fbf4). It applies half of each contribution with opposite signs before team trust. Display thresholds and production version remain unchanged. Order average gives both sides the mean of the original gain and penalty per channel. Baseline omits interactions. Higher seed skips equal seeds in actual mode and advances the top slot in locked ties. No seed pick uses Delta.

A channel stores raw and softened edges, weighted gated contribution, pre-cap left and right adjustments, capped aAdj and bAdj, and the applied signed difference after résumé trust. The shift is the sum of applied differences. Delta equals the A-minus-B baseline gap plus that shift. An exact Push stops the run. Round, volatility and other descriptive tags cannot select a winner. MI units are neither basketball points nor win odds.

## Experiments and acceptance

Copy example.json to a new versioned file. The example replicates the mirrored challenger. Choose original, average or mirrored scaling. Weights follow turnovers, rebounding, foul pressure, rim access and perimeter. The gate equals floor + (1 − floor) / (1 + exp(slope × (absolute baseline gap − midpoint))). A numeric cap limits the absolute applied shift to that multiple of the nonzero baseline gap. A cap below 1 rules out all reversals away from exact parity. At parity the gate is retained and parity is flagged. A null cap disables clipping. The experiment is a sixth model. Keep its file and generated run, including failures. The dashboard inspects finished runs. Parameter editing happens in JSON.

Before tuning, document a small grid, held-out years, tolerances, first-round and points safeguards and a rejection rule. Check cutoff dates, schedule-rank direction and normalization first. Evaluate A for magnitude, B for channel emphasis, then C. Physical control and stability need separate versioned definitions. D must preserve C's scores, picks and points. Evaluate round effects last. Compare season-level paired differences and inspect outliers. Require replicated locked improvements and retain the control when evidence conflicts.

Historical input dates are unknown. The stored outcome links are inherited from the historical ledger and have not been independently re-collected. No historical run qualifies as prospective validation. Freeze the 2027 data, code, rules and predictions separately before the deadline.

The [Phase 2 audit](phase2/README.md) checks historical inputs, rebuilds baselines and measures six isolated changes.
