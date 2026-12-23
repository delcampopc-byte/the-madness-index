# The Madness Index 2027 · Design handoff

**Decision for the next PR** • Start with Courtside on the existing matchup result. Keep The Sports Page for bracket navigation. This pairing and sequence are recommendations. Paul liked both directions and explicitly requires preserving his team identities. He has not signed off on every detail or on a production rollout.

## Use the pictures as the visual specification

Open the eight PNGs in references at half their native dimensions. The PDF links walk through the same decision. These are the latest refined studies from December 22, 2026. They supersede earlier visual explorations for this comparison. The screenshots show a proposed interface. Do not use them as app backgrounds, as a source of team assets or as executable specifications for every menu.

| PDF pages | View | Main question |
| --- | --- | --- |
| 1–2 | Sports Page, desktop and phone | Where does the Midwest winner go next? |
| 3–4 | Courtside, desktop and phone | Who does MI pick, and what changed the baseline? |
| 5–6 | Sports Page with Michigan advanced | Which later selections change on my copy? |
| 7–8 | Courtside with Michigan advanced | Can I distinguish my choice from MI’s forecast? |

For PR 1 review pages 3–4 first. Pages 7–8 are future scenario states. Build 45 supplied the example forecast. Keep MI_CONTROL_2026 at 7b1f14512bec20ac4aafe49bdebbb74c7581d7ad immutable. Match the structure and visual emphasis to the references. Populate the browser from the current model and current team registry. A changed prediction on current main is not grounds for changing the model to match a picture.

## What must survive the handoff

1. Preserve every team’s primary, secondary and tertiary values, source logo, aliases, short name and resolution behavior in data/branding/team_branding.json. Use the existing resolver. Respect native aspect ratios and colors. For low contrast, change the neutral backing or label treatment. Do not recolor the mark. Keep the team name if a remote image fails. Flag registry problems separately.
2. Keep the scoring path unchanged. No edits to formulas, weights, CSVs, résumé methodology, direction rules, labels that influence scoring or controls in the frozen archive. Retain the existing full-precision calculations. An exact tie stays unresolved. Never equate Delta with basketball points, volatility with odds, or a model factor with the cause of a loss.
3. Preserve a direct Compare workflow, the matchup log, Field Leaders, Tournament Identity, Seed Fit, Profile Marks, glossary, volatility and deeper evidence. A control missing from a cropped study still needs a home. Do not ship placeholder navigation.
4. Treat the current branch as the behavior reference. Treat this package as the visual reference. If they conflict, record the conflict and proposed solution in the PR. Keep intentional adaptations visible in review.

## Implementation order

| Proposed scope | Complete when |
| --- | --- |
| 1 · Courtside result | On desktop and phone a user can run a real comparison, read the verdict and five factors, inspect evidence, edit and compare again. Both screenshots and the parity checks in PR-REVIEW.md accompany the PR. |
| 2 · Rest of Compare | Selection, round, sandbox, quick edit, menus, glossary, log, Field Leaders and team details share the new hierarchy. All states have keyboard, touch and error handling. Keep the same feature entry points usable in PR 1. |
| 3 · Sports Page bracket | Establish a tested slot and predecessor structure and immutable original forecast. Implement a connected bracket, first with a Midwest path, then all four regions and national games. A matchup opens in Compare and returns to the same slot and scroll position. |
| 4 · Personal scenarios | Preview affected games, confirm the change on a copy, recompute only descendants, flag displaced user picks for explicit resolution, and support undo, save, reopen and share. Keep results independently selectable. |
| 5 · Release review | Test the full tournament, remaining dialogs, long names, small screens, zoom, installed app updates and recovery. Record the actual branch and build reviewed. Only describe reviewed surfaces as complete. |

**Recommended repository home** • Put the design brief, review checklist and reference PNGs under docs/design/mi-2027/ on the working branch. Link to the brief from existing contributor guidance where appropriate. Keep review assets out of the app bundle and service-worker cache. The PDF can remain a review attachment. Make the first PR a working screen plus evidence, not a documentation-only milestone.
