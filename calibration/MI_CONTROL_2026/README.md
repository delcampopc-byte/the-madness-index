# MI_CONTROL_2026

This directory reproduces the 2026 tournament with build 45. Scoring comes from
[the reviewed commit](https://github.com/delcampopc-byte/the-madness-index/commit/7b1f14512bec20ac4aafe49bdebbb74c7581d7ad).
The replay reads its Git objects, so future edits to production files cannot
change the control. Keep calibration experiments in separate directories.

## Run from the repository root

Use Node.js 24 and Git with the reviewed commit available locally. No npm
install or network access is required. A GitHub source ZIP by itself lacks the
Git objects. The separate offline archive includes them.

```sh
node --test calibration/MI_CONTROL_2026/control.test.mjs
node calibration/MI_CONTROL_2026/replay.mjs --out replay-2026
```

Use a fresh output directory for each run. Omit `--out` to verify in memory.
An error stops the run. Treat any partial output as invalid. The manifest
records the tested runtime, hashes, source tree and configuration.

## Reference results

The field starts after the First Four. Those four predictions are excluded.
The six columns run from the round of 64 through the title game.

| Mode | R64 | R32 | S16 | E8 | F4 | Final | Correct | Bracket points | Final pick |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---|
| MI with actual opponents | 26 | 9 | 6 | 3 | 2 | 1 | 47/63 | — | Michigan |
| Baseline with actual opponents | 26 | 12 | 5 | 3 | 0 | 1 | 47/63 | — | Michigan |
| MI locked bracket | 26 | 9 | 5 | 1 | 0 | 0 | 41/63 | 72/192 | Virginia |
| Baseline locked bracket | 26 | 11 | 3 | 1 | 0 | 0 | 41/63 | 68/192 | Duke |

The runner selects 2026 explicitly, checks the quadrant system and calls the
original compareTeams function up to its first render. The VM supplies the
season selector and seed benchmarks. It skips browser startup and rendering.
The frozen input CSV contains five empty rows which the original importer skips.

- `predictions.json` contains both completed brackets before the audit is opened.
  Each advances its own winners. Top slot is A. Adjacent winners meet, with
  East–South and Midwest–West in the semifinals. An exact Push stops advancement.
- `games.json` stores all four runs. Use `pick` for the selected predictor.
  Baseline modes keep the model's channels and MI pick for comparison.
  Only locked modes earn bracket points. A selected survivor earns slot credit
  even if the opponent changes. In 17 MI slots the participants differ from
  reality, so those projected matchups have no observed margin.
- `pairs.json` holds the 2,016 unordered pairs, each scored both ways using
  R64 metadata. These comparisons are diagnostic. They have no assigned outcomes.
- `summary.json` includes the round counts and order check. At tolerance
  1e-9, 1,615 pairs fail Delta antisymmetry. Only Nebraska–Idaho changes
  winner. Both orders choose the team in slot B. Preserve this behavior here.

The original audit CSV supplies outcomes and the reference predictions.
The runner reconciles all 63 rows including the reverse comparisons and channel
contributions. It checks that changing the round leaves scores and winners intact.
Archetypes remain unassigned. The pregame data cutoff is unverified.
This is a reproduction benchmark. It cannot establish out-of-sample performance.

## One-time GitHub tag protection

The source tag must point to the reviewed commit, even after a squash merge.
An owner with GitHub CLI authenticated as `delcampopc-byte` can check the
remote state and create missing resources with the commands below. The first
command is read-only. The second creates the lightweight tag and an active
[tag ruleset](https://docs.github.com/en/rest/repos/rules) restricted to
updates and deletions of that exact tag. It never moves an existing tag or
changes branch rules. If GitHub refuses a write, recheck the remote state
before retrying. A local tag alone does not establish remote protection.

```sh
node calibration/MI_CONTROL_2026/protect.mjs
node calibration/MI_CONTROL_2026/protect.mjs --apply
```
