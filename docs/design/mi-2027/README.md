# Courtside · The Madness Index

Start at [tournament setup](../../../index.html). The first visit in a tab shows the entry screen and installation options. The homepage must never choose teams, run a forecast or show a demo game automatically. Resume previous setup is an explicit action. Test with and without a prior workflow in browser storage.

[Courtside](../../../matchup.html) is the default result after Compare. Preserve the selected year, team order and round. Opening a saved comparison, a shared link or a specific bracket game may also show a result. A year alone must never imply a matchup. The full scorecard, Sandbox and First Four use the original analysis workflow in index.html. Both views share the scoring engine.

## What a bracket player should see

1. **Who is playing?** Put the tournament year and round above two equally sized team fields. Keep both schools, seeds and final scores visible. Use the original MI masthead, Barlow Condensed for the teams and scores, and Inter for controls and evidence. Stack the teams on phones. Both team fields open the picker.
2. **Who does MI favor?** Name the team and give a short basketball reason. Show volatility separately. It describes the game environment and never changes the pick.
3. **Why did the pick hold or change?** Keep the five expandable channels on a shared zero axis. State the team and magnitude next to each bar. Use the applied effect after each side’s adjustment factor. Keep the starting scores, net movement and emphasized Final Delta together, followed by a sentence that explains whether the original leader held on.
4. **Where does the pick lead?** Show opponents for the followed team. Mark games in which matchup effects overcome a deficit. Preview affected games and displaced choices before applying any change. Show the player’s choices separately from MI’s forecast. Keep undo, saving and sharing available. A projection is never an actual result.
5. **How can someone check the math?** Keep Baseline, Shift, Delta and Full math distinct. An unopened calculation should fit a short desktop window. Reserve scrollbar space so opening more evidence leaves the existing text width intact. Support keyboard operation, visible focus, reduced motion and labels that work without color.

## Visual reference

These Build 51 result captures use the official 2026 field on the production engine, Virginia first and Michigan second, original Midwest Elite Eight projection, light theme at 1×.

[Desktop · 1440 × 960](review/matchup-1440.jpg) · [Phone · 390 × 844](review/matchup-390.jpg)

Use the live registry for school colors, aliases and marks. Keep the full logo on a light end panel. Use team colors with adequate contrast for the text surface and bar boundaries. Keep texture away from names and numbers. Details and navigation should remain legible at 320 px. The latest matchup layout puts the title path next to the evidence and the final scoring row directly under the five factors. Phone users get both schools in stacked rows, with navigation at the top.

## Data boundaries

- The official CSV passes through the same validation, team layers, résumé and MI evaluation as the full scorecard. The adapter caches pairs on demand. Adjacent regions in each season’s region order share a national semifinal. Recheck those pairings when adding a season. The rounds have no scoring weight.
- Calculate and classify at full precision. Display MI equals raw MI × 100. The gap plus the net shift equals Delta. Its sign determines the pick. Zero stays unresolved. A tie blocking a projected bracket stops advancement and leaves the scorecard available.
- Strength labels describe magnitudes. Delta is neither a point spread nor a win probability. Historical input dates remain unverified. Validate any future model changes separately.
- Build 45 is a frozen comparison fixture. Do not embed its outcomes or use them as production acceptance criteria. For this release, Michigan starts 57.1 MI ahead. Virginia gains 48.9 MI and Michigan keeps an 8.2 MI advantage.
- Saved scenarios and links belong to their field and data version. Build 52 uses the Build 51 data and bracket slots, including its saved links. Preserve that boundary when changing the data or slot order. For future releases, plan migration before carrying choices forward. Review images stay outside the service worker cache.

## Before merging a presentation change

Run from the repository root with Node 20 or newer. Use the pre-change engine with the same input files to detect prediction changes.

```sh
git show BASE_COMMIT:madness_index.js > /tmp/mi-before.js
node scripts/check-courtside.cjs /tmp/mi-before.js
```

Replace BASE_COMMIT with the exact base revision. Running without the argument compares both current entry points. Check desktop, 768 px, phone, a short viewport, long names, a missing mark, keyboard focus, motion preferences and the offline shell. Exercise team selection, the four calculation views, the full scorecard, the log and a scenario with a downstream conflict. When updating shell assets, synchronize both HTML entry points, MI_BUILD, the service worker and patch notes.
