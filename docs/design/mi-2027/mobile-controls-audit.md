# Mobile controls audit

December 31, 2026 · Build 68 (`2b9f17b`) to Build 69

Most mobile buttons already had enough height. The biggest problems were crowded toolbars, small targets in specific game states, search controls competing for space, and dropdowns that looked like static text. Build 69 uses the existing compact layout at **960 CSS pixels and below**, including narrow tablets and phones in landscape. The desktop layout and basketball model stay intact.

## Findings and changes

| Screen or task | Build 68 finding | Build 69 change |
| --- | --- | --- |
| Welcome, years and primary navigation | Repeated arrows on year tiles and differently styled header tools competed with the season and school names. | Keep the year and school names prominent. Give Guide, Theme and Share consistent edges. Keep the four navigation labels so Saved is distinct from saving one matchup. |
| Guided tips and menus | Skip blended into the text. Secondary actions could look like plain rows. | Outline Skip, allow longer labels to wrap and give menu rows a 52 px minimum height. Retain skip, replay, close and back behavior. |
| Choose two teams | Adding Undo changed the toolbar and squeezed the log and year controls. | Keep the calendar, year and dropdown arrow together. Use a history clock for the log and a hooked arrow for Undo. Keep Clear in words and make the first-round shortcut an obvious button. |
| School finder, team search and glossary | Clearing a search was difficult with a thumb. Glossary focus could raise the keyboard before a user started reading. At large type the region filter could crowd out the query. | Add a 44 × 44 clear button outside the label. Clear only the query and keep focus and region. Show all teams still resets both filters. Keep search within reach as results scroll, stack the region filter when space runs out and let touch users open the keyboard themselves. |
| Round selection, Sandbox and Field Leaders | The smallest Title button was only 40 px wide. Sandbox lacked a dropdown arrow. Guide and View/Hide repeated the icon or expanded state. | Give each round at least 44 × 48 px. Keep one row at normal type, then reflow at large text sizes. Use a prominent information button, native round selector and a chevron on the Field Leaders row. Leaders still start collapsed. |
| Matchup, path and pick explanation | Stacked symbols and labels crowded the row above the teams. Sticky hover could resemble selection. | Keep short Path and Scorecard labels where they fit. Use route and chart icons when space runs out. Show the saved state with a filled bookmark and pressed state. Use a calculator symbol for score math and reserve a separate press treatment for taps. |
| Full scorecard | Back to matchup claimed nearly half the narrow toolbar. The people icon suggested team selection more than editing. | Use a back chevron, pencil and bookmark. Keep Glossary in words. Mark the active Stats, Profiles, Résumé or Style tab with a fill and underline. Retain Tournament Identity, Seed Fit and all five matchup diagnostics. |
| Bracket, scenarios and Opening Round | A seventh round competes for width on a 320 px phone. At larger type the champion panel leaves little room for games. Manual result fields had no native arrow. | Keep all seven round targets aligned with the drag track. Allow the whole sheet to scroll when space is tight. Restore native selectors. Keep scenario preview, Apply, Undo and Restore MI explicit where a change affects picks. |
| Save, share and recovery | The chart symbol gave little indication that tapping it would download an image. Copy actions had uneven widths. The return link could be hard to tap. | Use a download arrow with Save image. Give Copy summary and Copy link balanced widths and keep both names. Separate saved-item removal visually, respect the bottom inset and enlarge Return to setup. |
| Dialogs, guide and math | Some landscape disclosure rows measured 42 px high. | Raise the minimum to 44 px. Keep Enter, Escape, focus return and existing dialog navigation. Give new icon controls accessible names and use focus hints on compact toolbars. |

## Measurements

These are rendered CSS pixels, rounded to the nearest pixel. The first four samples use a 320 × 568 viewport. The final sample uses 844 × 390.

| Action | Build 68 | Build 69 |
| --- | ---: | ---: |
| Title in Siena vs Howard, 2026 | 40 × 46 | 44 × 48 |
| Matchup log | 81 × 44 | 44 × 44 |
| Scorecard back | 139 × 44 | 44 × 44 |
| Scorecard math | 96 × 44 | 44 × 44 |
| Model guide disclosure height | 42 | 44 minimum |

## Verification

- Exercised setup, search, Field Leaders, tips, saved games, matchup log, the scorecard, upset analysis, bracket changes, undo, link handling and sharing in Chromium. Test sizes were 320 × 568, 390 × 844, 430 × 932, 768 × 1024, 844 × 390 and 1440 × 900. Both themes and keyboard navigation were covered.
- Checked setup, the team picker, matchup, bracket and scorecard at 320, 360, 375, 390, 430, 540, 720, 768, 844 and 960 px. At 100%, 125%, 150% and 200% root font sizes, the 200 combinations passed the selected control width, overflow and target checks. This simulates larger type. Device text scaling can differ.
- Tested an unpublished 76-team fixture with 12 Opening Round games, manual results, dependent games, save and restore, offline reload and exports for 63 and 75 games. The fixture supplies no official 2027 data.
- Loaded Virginia vs Michigan offline, opened the full scorecard and downloaded the matchup PNG. Blocked a fresh field request separately and recovered with Retry. The 390 px recovery targets measured 112 × 46 for Retry and 112 × 44 for Return to setup.
- Compared 29 desktop views at 1440 × 900. Changes were confined to the build identifier and its blurred rendering behind a dialog. Release notes and cache identifiers also advance with the build.
- All 54 automated tests passed. Across 15 tournament fields, 60,480 ordered comparisons matched the Build 68 reference and 945 bracket edits passed. The frozen 2026 Build 45 replay reproduced 47/63 actual matchups, 41/63 locked picks and 72/192 points. No control, scoring formula or field changed.

## Repeatable checks

Run these from the repository root with Node and Playwright Chromium installed. Set `CHROMIUM_PATH` when using a system browser.

```sh
python3 scripts/check-mobile.py
python3 scripts/check-impact.py
node --test tests/*.test.mjs calibration/MI_CONTROL_2026/control.test.mjs
node scripts/check-startup.cjs
node scripts/fields-index.cjs
node scripts/check-upsets.cjs
git show 2b9f17b9e35bf8dd2e5018ca90cb30b788bcab21:madness_index.js > /tmp/mi-build-68.js
node scripts/check-courtside.cjs /tmp/mi-build-68.js
```

The screenshot comparison, enlarged-type sweep and failed-load exercise were separate review checks. The browser suites now check rendered tap sizes, accessible button names, focus, search clearing, region retention, undo, expanded selectors and all seven bracket tabs.

## Remaining device checks

Chromium touch emulation used local fonts and fallback school marks. Physical iPhone Safari, VoiceOver, device cutouts, the software keyboard and native install or share sheets remain unverified. On an iPhone, open a filtered team search with larger text, clear it, rotate the phone, and select a school. Check that VoiceOver announces the names and saved state, then share and undo a scenario. A short first-use test should also check whether people can find the log, undo a change and open score math without instruction.
