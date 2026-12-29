# Courtside · The Madness Index

Start at [tournament setup](../../../index.html). Build 56 integrates the version 4 welcome and matchup selection design with the current engine. The intro appears once per tab. Use More → Replay intro to see it again. A return visit offers an explicit Resume action. Opening the homepage or a shared setup should never log a comparison or load a demo game.

Choose a tournament or find years by school. Either team slot can be filled first. Selecting a first-round game fills both teams and the round for review. Selecting a Field Leader when both slots are full asks which school to replace. Changing a school clears the round. Undo works by button or Ctrl/Cmd+Z. Compare teams requires a round unless Sandbox is on.

[Courtside](../../../matchup.html) displays the result after Compare. Preserve year, team order and round. Saved comparisons, shared results and bracket games can also open Courtside. Sandbox accepts an optional round. Both Sandbox and First Four stay separate from projected games. The [full scorecard](../../../detail.html) retains quick editing and detailed analysis. Existing scorecard and matchup links route to the corresponding view.

## What a bracket player should see

1. **Who is playing?** Put the tournament year and round above two equally sized team fields. Keep both schools, seeds and final scores visible. Use the shared MI masthead, Barlow Condensed for the teams and scores, and Inter for controls and evidence. Stack the teams on phones. Both team fields open the picker.
2. **Who does MI favor?** Name the team, show its win probability and explain the largest weighted advantage. Matchup volatility measures uncertainty about the winner and never changes the pick.
3. **Why did the pick hold or change?** Keep the five expandable channels on a shared zero axis. State the team and magnitude next to each bar. Label channel values as diagnostics. Show weighted Baseline MI, the seed and résumé contribution and Final Delta together. These three scoring inputs determine the pick.
4. **Where does the pick lead?** Show opponents for the followed team. Mark games in which seed and résumé overcome a baseline deficit. Preview affected games and displaced choices before applying any change. Show the player’s choices separately from MI’s forecast. Keep undo, saving and sharing available. A projection is never an actual result.
5. **How can someone check the math?** Keep Baseline, Seed + résumé, Delta and Full math distinct. An unopened calculation should fit a short desktop window. Reserve scrollbar space so opening more evidence leaves the existing text width intact. Support keyboard operation, visible focus, reduced motion and labels that work without color.

## Visual standards

Use the live registry for school colors, aliases and marks. Keep the full logo on a light end panel. Use team colors with adequate contrast for the text surface and bar boundaries. Keep texture away from names and numbers. Details and navigation should remain legible at 320 px. The latest matchup layout puts the title path next to the evidence and the final scoring row directly under the five diagnostic channels. Phone users get both schools in stacked rows, with navigation at the top.

## Data boundaries

- The official CSV passes through the same validation, team layers, résumé and MI evaluation as the full scorecard. The adapter caches pairs on demand. Adjacent regions in each season’s region order share a national semifinal. Recheck those pairings when adding a season. The rounds have no scoring weight.
- Calculate and classify at full precision. Display MI equals raw MI × 100. The weighted baseline gap plus the seed and résumé differences equals Delta. Its sign determines the pick. Zero stays unresolved. A tie blocking a projected bracket stops advancement and leaves the scorecard available.
- The signed raw difference L gives the first team’s win probability p = 1 / (1 + exp(−L)). Matchup volatility is round(1 + 396 × p × (1 − p)). The four style readings and the individual Style Volatility ranking are separate diagnostics.
- Keep saved scenarios and shared links tied to their tournament field and bracket slots. Re-evaluate pairings with the current model. Keep design review images outside the service worker cache.

## Updating the school finder

After changing tournament fields, run `node scripts/fields-index.cjs --write` to regenerate the school and season list from the validated CSVs. Commit the refreshed index with the field updates. The index only supports school search. Scores and bracket slots still come from the selected field.

## Before merging a presentation change

Run from the repository root with Node 20 or newer. Use the pre-change engine with the same input files to detect prediction changes.

```sh
node --test tests/*.test.mjs
node scripts/check-startup.cjs
node scripts/fields-index.cjs
git show BASE_COMMIT:madness_index.js > /tmp/mi-before.js
node scripts/check-courtside.cjs /tmp/mi-before.js
```

Replace BASE_COMMIT with the exact base revision. Running without the argument compares both current entry points. Check desktop, 768 px, phone, a short viewport, long names, a missing mark, keyboard focus, motion preferences and the offline shell. Exercise team selection, the four calculation views, the full scorecard, the log and a scenario with a downstream conflict. When updating shell assets, synchronize the setup, matchup and scorecard pages, MI_BUILD, the service worker and patch notes.

### Desktop and mobile checks

The setup uses searchable team dialogs on all screens. The full scorecard retains its compact editor at 960 CSS pixels and below. At phone widths, the scorecard stacks the team profiles. Jumping to a section must leave the scenario link intact. Keep the selected school and the opponent identifiable even if no team artwork loads.

Run the browser checks with Python and Playwright. Chromium can also be supplied through `CHROMIUM_PATH`. Neither Python nor Playwright is needed to use the app.

```sh
python3 -m pip install playwright
python3 -m playwright install chromium
python3 scripts/check-mobile.py
```

The test serves the working tree on localhost, blocks remote artwork and uses fresh browser storage at each size. It exercises the desktop archive, draft sharing, leader replacement, Sandbox replay, touch setup, both team slots, the five diagnostics, scorecard navigation, all six rounds, saving, undo and a pick that invalidates a later choice. Service workers are disabled for these checks. Run `node scripts/check-startup.cjs` separately for the offline shell and upgrades.

On a real phone, check the entry screen in portrait and landscape, search with the keyboard visible, dismiss a picker, and scroll to the last game in a round. Verify that the sticky navigation clears the camera cutout and that the bottom action stays above the home indicator. Check the system share sheet and an installed offline launch separately from browser emulation.
