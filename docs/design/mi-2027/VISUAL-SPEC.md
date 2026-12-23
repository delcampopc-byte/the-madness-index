# Screen specifications · December 2026 studies

The review images use 1440 × 960 and 390 × 844 logical pixels at 2× resolution. Measurements below are reference anchors for comparison. Let text wrap and preserve keyboard focus, zoom and scrolling. The content heights are not fixed targets.

## Courtside · Compare

Read the page in this order. Identify the two teams, find MI’s pick, read the basketball explanation, then inspect the evidence.

- Use the repository’s assets/img/logos/madness-index-home-logo.png in the dark masthead. The reference uses a 207 × 41 desktop lockup and 156 × 31 phone lockup. Keep the desktop dataset and mode visible. Keep quick edit within reach.
- At desktop width, place the two equal team fields across the page below tournament context. Give each its exact secondary background, primary lower edge, native logo on a light end panel, seed and large condensed name. Keep both sides visually balanced. Put the verdict on the center line beneath the matchup and give the explanation one clear sentence.
- Below the verdict, the five factor rows use about 62% of the evidence area. The remaining column explains the baseline, applied shift and final Delta. The reference has 50 px outer margins, a divider near x=891 and the right column beginning near x=940. Use a shared zero axis. Color each bar with the team it favors. Label both sides and show signed numbers so color is never the only cue.
- At phone width, put each logo above its name. Show the pick, rationale, three aligned values, then the five rows and action. Allow tall names and thin devices to add height. Reserve space for bottom navigation and safe areas. Keep extra data in accessible details.
- For the initial PR, use a real action such as **Edit matchup** or **View scorecard** in the action area. Defer **Try Michigan on a copy** and Bracket navigation until the underlying feature works. Keep the existing log and full scorecard reachable. Never simulate a new feature with a dead button.
- The featured team for signs in the study is Virginia on the right. If sides change, derive signs, bar direction, team colors and narrative together. Reconcile the displayed channel impacts to the applied shift at full precision. The chart must use applied effects after the engine’s adjustments. If the current API lacks them, trace the existing computation and expose its values through presentation code. Avoid a second scoring implementation.

## The Sports Page · Bracket

- Warm paper, centered italic masthead, double rule, region heading. On desktop use a continuous tree in roughly two thirds of the workspace, a selected-game explanation and the next two projected games on the right. Keep team names, seeds and logos on shared row baselines. The advancing lines carry team colors. Give the selected winner the strongest team-colored surface.
- On a phone show two adjacent rounds, then the selected game and downstream consequences. Provide navigation to previous and later rounds with team and mode retained. No miniature 63-game canvas. Keep the selected team legible at 320 px.
- Bracket and Compare should share team resolution, dataset, active selection, original/copy label, terminology and navigation order. Avoid presenting them as disconnected products. Whether to retain two masthead treatments is still a design choice.

## Reference styles

| Role | Value in the study |
| --- | --- |
| Both views | Inter Regular and Bold for UI, aligned numerals, 16–18 px primary desktop text and 14–16 px mobile. Use accessible fallbacks if web fonts do not load. |
| Sports Page | Fraunces Bold / Bold Italic. Paper #FAF8F1, ink #172630, rule #BDBDB2, muted #536068, action #9E361A. |
| Courtside | Barlow Condensed Bold Italic for teams, Bold for the verdict. Space Grotesk Bold for section headings. Canvas #090F18, secondary surface #101B2A, rule #324050, secondary text #B9C6D4, primary text #FFFFFF. |
| Michigan example | #FFCB05 / #00274C / #FFFFFF |
| Virginia example | #F84C1E / #232D4B / #FFFFFF |

The last two rows are verification examples. Bind team colors dynamically. Retain the personality of the sports page and broadcast designs. Avoid repeated cards, pill labels, decorative glows, redundant metrics and generic promotional copy. Use spacing, readable labels and meaningful separators. Keep the bracketed Delta symbol paired with a text label.
