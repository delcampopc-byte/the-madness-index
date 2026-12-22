# MI 2027 · Copy into each design PR

**Base SHA and build** ______  **Candidate SHA and build** ______  **Screen and reference pages** ______

**What changed for the bracket player?** ______

## Visual evidence

- [ ] Compare a browser capture to the matching reference at 1440 × 960 and 390 × 844. Include both actual candidate images in the PR. Label fixture, dataset, mode, orientation and scale. A screenshot of the supplied mockup is not implementation evidence.
- [ ] Explain intentional differences, including any live-model number or result that differs from the Build 45 example. Mark each of hierarchy, logos, team colors, typography, spacing, actions and mobile layout as matched, adapted with reason, or unresolved.
- [ ] Inspect 320 px, 768 px, short desktop, long names, similar team colors, missing logo, zoom, keyboard-only use, focus return, tap targets and error recovery. Note devices actually tested and any gaps.

## Behavior and data

- [ ] Compare the branch with its exact pre-redesign base using the same datasets and team order. Check winner, baseline, applied adjustment, all five effects, final Delta, volatility, identity, seed fit and marks. Compare unrounded values before display. Report counts and any failures. Run existing regression tests.
- [ ] Reverse team selection. Keep team identities, winner and advantage attached to the correct teams. Separately verify displayed sign convention, zero and missing-data behavior. Do not hide a discrepancy with rounding or a fallback pick.
- [ ] Verify the branding file matches the base. Confirm runtime behavior for an alias, a short name, a dark logo, a light logo and a broken URL. Confirm the registry and forecast inputs have no unrelated diffs.
- [ ] Test selection → Compare → details → edit → cancel → rerun → log → reopen. Include the round selector, sandbox, glossary and mobile evidence. Check a fresh load and an upgrade from the previous cached version.
- [ ] For future bracket PRs, test original, preview, copy, conflicting manual picks, undo, reload, sharing and actual results separately. Confirm unaffected slots and locked slot credit when an opponent changes.

## Frozen demonstration only

Build 45 projected Michigan against Virginia in the Midwest Elite Eight. With Virginia on the right, Virginia’s baseline gap was −0.644, shift +0.799 and final Delta +0.154. Perimeter +1.300, rim −0.596, rebounding +0.082, turnovers +0.062 and fouls −0.050 are independently rounded. Virginia’s four final reversals all received their largest favorable lift from perimeter play. This was a projection, not an actual Elite Eight game.

On the sample copy Michigan advances, beats Arizona in the model, and loses the projection to Florida. Three slot winners change, 60 stay the same. Undo restores all 63 original selections. Those outcomes are acceptance examples for the frozen fixture only. A live run should follow its own model and data.

**Outstanding differences and next action** ______
