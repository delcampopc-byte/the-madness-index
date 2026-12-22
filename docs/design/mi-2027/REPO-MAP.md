# Read-only repository check

Reviewed delcampopc-byte/the-madness-index at main commit 7c455b25d82fb27954bc5dba8ba9b564abdd52d3. The HTML asset URLs and service worker showed Build 49. Fetch current main and inspect applicable instructions before work. Recheck this map if the branch has advanced. This is a targeted inspection of markup, asset references and branding, not a runtime audit.

| Area | Starting points to trace |
| --- | --- |
| Selection | index.html · #datasetSelect, #teamA, #teamB, #roundSelectBtn, #sandboxModeToggle, #compareBtn |
| Quick edit and log | #matchupBar, #editMatchupBtn, #matchupQuickRun, #matchupQuickCancel, #miLogShelfToggle and #miLogShelfPanel |
| Verdict | #verdictShell, #miVerdictLine, #miScorebugLogoA / B, #miEvidenceToggle. Preserve live announcements and focus. |
| Evidence | #interactionsTable, #miInteractionRowTemplate, #interactionTotalsBar, #volatilityPanel, #summarySection and #summarySectionMobile. Trace both render paths. |
| Related UI | #fieldLeadersShell, #identityInlineA / B, #seedFitInlineA / B, #inlineMarksA / B, #glossaryDrawer |
| Rendering | Trace selectors and data-copy hooks through madness_index.js and copy.json before editing markup. Preserve event wiring, visibility states, accessible names and existing calculations. |
| CSS | styles2.css precedes mobile.css. Inspect specificity and late overrides. Scope changes to the affected view. Verify actual computed styles on both devices. |
| Cache | service-worker.js versions the shell, data and cache. Follow current release conventions if changing assets. Confirm that updated styles and markup arrive together after refresh. |

The reviewed markup exposes a matchup workflow. The illustrated bracket editor, scenario mode and corresponding navigation need a separate capability check. Do not assume their presence from the mockups.

## Quick branding check

The observed Git blob for data/branding/team_branding.json was 8c7377d39aa14732a4a3ded01e86115100501328. Compare with the actual PR base, especially if Paul has added teams since review. Never restore a historical registry over a newer one.

Run from the repository root with BASE_SHA set to the actual base commit. The first check includes tracked working-tree changes. Neither command writes to the repo.

```sh
git diff --exit-code "${BASE_SHA:?Set BASE_SHA to the actual PR base}" -- data/branding/team_branding.json
git diff --name-status "$BASE_SHA" -- data/ assets/img/logos/
```

Also inspect what the browser renders. An unchanged registry cannot prove the interface is using it.
