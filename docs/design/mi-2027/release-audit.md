# The Madness Index · Build 70 presentation audit

Reviewed the first visit, returning visits and shared matchups against Build 69 at `17ad55c`. The changes cover the experience from choosing a season to sharing a bracket. The scoring engine changes are confined to two version strings. The audit checked that existing predictions stayed the same. It did not assess accuracy.

## What changed

| Where | What got in the way | What changed in Build 70 |
| --- | --- | --- |
| Welcome and sharing | The dotted treatment obscured the MI mark. The tagline alone didn’t explain what a visitor could do. | The welcome screen uses the solid white and champagne SVG and a short introduction. The exported prediction image carries the same mark. |
| Archive and setup | School search and returning to a matchup could require scrolling past all 15 seasons. | Search and resume sit above the years. The forthcoming tournament has its own note below them. |
| Team and round selection | Punctuation could hide a school. Multiple round choices made the projected meeting unclear. | Searching for `st johns` finds St. John’s. The selected teams have a bracket explanation, a hypothetical matchup notice or a Sandbox explanation. The guide avoids repeating the same instruction. |
| Controls and dialogs | Some controls had small hit areas or spoken labels that skipped their visible text. Fixed headers and footers left little room in landscape. | Buttons have larger targets, visible keyboard focus and descriptive names. Short dialogs scroll, and Back restores focus and scroll position. |
| Forecast | A large volatility reading could sound like high confidence. On phones an opposing contribution could look positive. | The forecast names the team’s advantage and explains close calls. A minus sign identifies the opposing contribution. The style section says that its readings have no effect on the pick. |
| Readability | Enlarged text squeezed long team names and negative scores into narrow columns. Small fallback crests were hard to read. | Cards reflow names and scores. Compact tables preserve numeric alignment. Fallback marks use school colors and short, high-contrast initials. |
| Bracket and sharing | The path, a hypothetical game and a personal choice could be confused with the model’s forecast. | The path labels the MI gap. Previews identify affected games and whether the champion changes. Saved matchups distinguish your pick from the MI pick. The share screen explains which choices travel with the link. |
| Scorecard and guide | Some definitions repeated the label or relied on unexplained shorthand. | The guide explains MI gaps, seed and volatility. The glossary uses basketball examples and accepts familiar scorecard labels, categories and unaccented searches. |

## Verification

- Both browser suites exercised 320 × 568, 390 × 844, 430 × 932, 768 × 1024, 844 × 390 and 1440 × 900 CSS pixels. The flows cover the guide, school and seed searches, round selection, Sandbox, score details, old scorecard links, equal seeds, upsets, saved picks, conflicts, undo and keyboard focus. The expanded bracket suite uses a temporary 76-team fixture with 12 Opening Round games. No future field ships with this change.
- The presentation sweep measured **5,831 screen, width and text-size combinations**. Seven screens ran at each integer width from 280 through 1,024 plus 1,101, 1,200, 1,440 and 1,920. At 125%, 150% and 200% root font size, each screen ran at 28 sample widths. It checks horizontal overflow, selected component bounds and 44 × 44 CSS pixel button and select targets from 320 px up. Varying root font size tests text reflow independently of browser zoom.
- All 54 Node tests passed. The reference comparison matched all 60,480 ordered team comparisons in 15 fields. The same run exercised the forecast text and 945 bracket edits. Startup, cache upgrades, offline routes, the school index and upset descriptions passed their checks.
- A separate axe-core 4.14.1 review of 19 states in both themes at 390 and 1,440 px found no automated violations after the fixes. The states included the guide, saved matchups, bracket, calculation and share dialogs and all four scorecard sections.
- A separate 390 × 844 walkthrough with motion and the service worker enabled took Virginia and Iowa State through the Sweet 16, changed the winner, saved the scenario, copied its link and reopened it offline. The exported image was 1,200 × 630 and the scorecard survived an offline reload. Retrying after a simulated field download failure also succeeded.

## Run the regression checks

Use Node 20 or later, Python with Playwright and Chromium. Set `CHROMIUM_PATH` to use a system Chromium. The presentation test also runs a shorter sample when invoked without `--all-widths`.

```sh
python3 scripts/check-presentation.py --all-widths
python3 scripts/check-mobile.py
python3 scripts/check-impact.py
node --test tests/*.test.mjs calibration/MI_CONTROL_2026/control.test.mjs
node scripts/check-startup.cjs
node scripts/fields-index.cjs
node scripts/check-upsets.cjs
git show 17ad55cc7ac85ded3bf63adc50d876ee1faaa5c0:madness_index.js > /tmp/mi-build-69.js
node scripts/check-courtside.cjs /tmp/mi-build-69.js
```

## Device checks before promotion

The browser review used Chromium on Linux with local fonts and remote school artwork blocked. Physical devices, Safari, live team artwork and native system sheets remain unverified. On iOS and Android, check the following before running ads.

1. With large text and the keyboard open, find a school, rotate the phone and clear the search. Check that the camera cutout and home indicator leave all actions reachable.
2. With VoiceOver or TalkBack, select a team, read the forecast, try an upset, then undo it. Check that focus returns to the control that opened each dialog.
3. Inspect live school marks, use the system share sheet, install the app and reopen a saved matchup offline.
