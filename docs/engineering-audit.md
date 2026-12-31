# Engineering audit · Build 71

**Baseline** [Build 70, ae441ae](https://github.com/delcampopc-byte/the-madness-index/commit/ae441ae03628024378ec42bb14fb3db452458303). The acceptance criteria were identical forecast results from the published fields and unchanged interactions and presentation. The build identifier and maintenance release notes advance with the offline cache. Model calibration and predictive accuracy were outside this review.

The main maintenance risk was that loading the calculation engine also loaded an obsolete browser interface. This made a command-line field check depend on simulated browser globals. The current engine can load and score a tournament in a fresh JavaScript context. The browser still owns the data fetches, views and user actions.

## Findings and changes

| # | Finding | Change and verification |
|---|---|---|
| 1 | Retired renderers, duplicate bookmark handlers and abandoned styles survived the Courtside migration. | Removed the old runtime paths, unified bookmark routing and dropped `styles2.css`, `mobile.css` and `courtside/setup.css`. Those files already went unused, so the 846,972 bytes saved on disk are excluded from page savings. Historical presentation assertions use a test-only fixture. |
| 2 | The HTML, worker and command-line tools had different implicit dependencies. | Mapped ownership below. Tests check script order, unreferenced modules, release versions, redirects, cache membership and upgrade behavior. |
| 3 | Browser state and rendering shared a file with scoring. | Split out field loading, school metadata, formatting, history, leader presentation and worker registration. The engine shrank from 417,565 to 89,746 bytes. Browser globals are forbidden in the engine test. All ordered matchups were compared with the old calculation path. |
| 4 | Repeated sizes and competing dialog rules could diverge across breakpoints. | Shared tap targets and three corner radii in `night-game.css`. Consolidated dialog and action styles in `controls.css` and pruned obsolete selectors. A comparison caught a superseded 10px mobile rule. The shared panel radius stays at 12px. |
| 5 | Compressed formatting and scattered entry points made changes hard to review. | Added an editor configuration, pinned formatter, contributor guide, naming conventions and a separate formatting commit. The scoring expressions and historical controls were kept outside automatic formatting. |
| 6 | Inline scripts, an inline retry handler and unvalidated stored records complicated recovery and defensive checks. | Restricted scripts to local files, moved handlers to JavaScript and filtered malformed logs while preserving older record formats. Added policy, accessibility, browser and offline checks. |
| 7 | Regression coverage previously depended on running individual commands. | A [read-only workflow](../.github/workflows/regression.yml) runs on pull requests. It uses the PR base for the engine and image comparisons. Changed captures go to a seven-day artifact on failure. |
| 8 | There was no repeatable measure of first forecast, heap or model runtime. | Added a comparative benchmark. Its first run exposed sequential script requests. Deferred scripts now download together in the head and execute in dependency order. See the measured results below. |

## Dependency map

The HTML entry points declare their script order. Names below are relative to `courtside/` unless a root path is indicated.

| Consumer | Dependencies and responsibility |
|---|---|
| [index.html](../index.html) | `entry.js` handles the introduction, incoming links and the install prompt. `theme.js` applies the stored theme synchronously at the start of the body. `home.js` handles setup, search, archive, instructions and release notes using `fields.json` and root `copy.json`. |
| [matchup.html](../matchup.html) | Uses the same theme and shared stack. `results.js`, `upset.js` and `scorecard.js` render the forecast, warnings and detailed comparison. |
| [madness_index.js](../madness_index.js) | Parses and validates fields, builds the population and evaluates pairs. Select the season and provide prior-season benchmarks before building a field. A context holds one tournament. Per-team diagnostics are mutable, so evaluate copies of the two teams. |
| [field.js](../courtside/field.js) | Loads the year CSV, `branding.js` school data and seed benchmarks. `Courtside.prepare` adapts engine results for `model.js`, which builds the bracket, resolves later games and handles scenario edits. `leaders.js` derives the leader lists from the populated field. |
| Shared views | `format.js` owns escaping, display units and labels. `history.js` uses those display bands and keeps the existing log key. `language.js` and `display.js` explain game results. `impact.js` computes bracket changes and `impact-ui.js` renders them. `compact.js` and `tips.js` support the responsive controls. |
| [app.js](../courtside/app.js) | Runs last. Connects the current page to navigation, dialogs, selection, saving, sharing and service-worker registration. The [worker](../service-worker.js) caches the shell, fonts, marks and official fields. Keep its build number, the engine build and HTML asset versions in sync. |
| Legacy links and tests | Root `detail.html` and `scorecard.html` forward through `bookmark.js` and preserve scenario fragments. [Legacy forecast helpers](../tests/fixtures/legacy-forecast.js) support historical assertions only. The app and worker never load them. `tests/phase1-parity.mjs` compares two historical revisions. Use the live parity command below for current changes. |
| Command-line use | [official-field.mjs](../scripts/official-field.mjs) creates a fresh engine context per field. `opening-round.mjs` adds the field adapter, branding and bracket model for scenarios. `fields-index.cjs` verifies the school archive. The separate frozen control in `calibration/` remains unchanged. |

## Conventions for changes

- Use lower camel case for functions and local values, upper snake case for shared constants and descriptive filenames. Keep public engine names, existing CSV headers, storage keys, URL parameters and action names stable.
- Use two spaces in JavaScript and CSS and four in Python. Respect the existing CRLF endings of `madness_index.js` and `copy.json`. Run `npm run format` for Courtside, the CommonJS scripts and the service worker. The lockfile pins development tools only.
- Put shared control styles in `controls.css`, including `.sheetHead`, `.sheetFoot` and `.dialogBody`. Use `--tap`, `--tool-radius`, `--button-radius` and `--panel-radius`. Keep `touch.css` last for phone and tablet overrides.
- Add shared runtime files to the applicable entry points and worker together. Keep the early entry and theme scripts synchronous and the application scripts deferred. Keep browser APIs outside the calculation layer.
- Review the engine removal with `git diff --histogram ae441ae HEAD -- madness_index.js`. This aligns the retained functions across large deletions. The formatting-only commit is `be9ef4f`.

## Performance

Local Linux Chromium 156.0.8078.79, 390 × 844, 2026 Virginia versus Iowa State. Each median covers 11 measured navigations per revision after one discarded warmup. The script alternates the order, creates fresh contexts, serves both trees locally and blocks service workers and external artwork.

| Measure | Build 70 | Build 71 |
|---|---:|---:|
| Decoded external JavaScript and CSS | 701,964 B | 452,956 B |
| First forecast in the DOM | 127.7 ms | 128.6 ms |
| Retained JS heap after garbage collection | 3,654,228 B | 3,504,652 B |
| Prepare field and build model | 8.5 ms | 8.4 ms |
| First pass over 2,016 unordered pairs | 29.6 ms | 30.1 ms |
| Repeat pass | 1.0 ms | 1.1 ms |

The matchup page loads 35.5% fewer decoded script and stylesheet bytes. The engine file alone shrank 78.5%. There are four more external script requests on that page. First forecast and evaluation timings were similar in this setup. The first projected bracket already populates some pair entries. Heap covers JavaScript only. Network compression, real devices and remote artwork can change the result. CI reports these metrics without a timing gate.

## Regression evidence

| Check | Coverage in the local audit |
|---|---|
| Units and controls | 58 Node tests, including the frozen calibration control, plus startup, upgrade, offline routes, 65 cached files, all 15 published fields and warning copy. The separate input ledger matched 960 rows and 33,600 statistical cells. |
| Prediction preservation | 60,480 ordered comparisons across all 15 seasons in both team orders. The comparator checks picks, raw scores, probabilities, baseline and adjustment terms, interaction edges, volatility, roles, displacement and profile marks. It also exercises the displayed explanations and 945 bracket changes and resets. |
| Responsive behavior | Setup, comparisons, scorecard and bracket interactions on six desktop, phone, tablet and landscape viewports. Includes a synthetic 76-team field alongside published 64-team fields. The 5,831 presentation checks cover seven views, every integer width from 280 to 1,024 CSS px at normal text size, larger screens through 1,920 px and selected widths at 125%, 150% and 200% text. |
| Appearance | 21 states in both themes at 320 × 568, 390 × 844, 768 × 1,024, 844 × 390 and 1,440 × 900. All 210 Chromium comparisons passed. The comparison uses the same software rendering configuration on both sides to stabilize SVG edges. It normalizes the build number, requires equal dimensions and allows at most 0.05% of pixels to differ by at most eight levels per color channel. |
| Accessibility and resilience | No axe-core violations in 84 states across two sizes and two themes. Additional checks cover touch targets, keyboard interaction, a failed field request and retry, clipboard, a saved scenario in a fresh offline tab, PNG export and offline scorecard reload. |

## Reproduce the checks

Use the [quick-start commands](../README.md#working-on-the-site) first. For an isolated comparison against this audit's exact baseline, run the following in a checkout with the baseline commit available. Install Python dependencies in a virtual environment.

```sh
base=$(mktemp -d)
git archive ae441ae03628024378ec42bb14fb3db452458303 | tar -x -C "$base"
npm run test:parity -- "$base/madness_index.js"
python3 -m pip install -r scripts/requirements-test.txt
python3 -m playwright install chromium firefox webkit
npm run test:browser
python3 scripts/check-browser.py --browser firefox
python3 scripts/check-browser.py --browser webkit
python3 scripts/check-browser.py --axe
python3 scripts/check-recovery.py
python3 scripts/check-browser.py --compare "$base" --wide
python3 scripts/benchmark.py --compare "$base" --runs 11
```

Set `CHROMIUM_PATH` to use a system Chromium executable. The comparison writes only failed capture pairs under ignored `test-results/`. Use the current PR base in place of the pinned archive when checking a future change. Parity reads both engines against the checkout's published inputs. Review any intended data changes independently.

## Remaining risks

- The browser still uses ordered classic scripts and one active tournament per context. `app.js` coordinates many actions. Keep new view logic in the relevant view module and test order whenever splitting a dependency.
- The content policy permits inline styles for team colors and layout. Scripts are same-origin, and remote artwork is restricted to the ESPN image host. Continue to escape values before inserting markup. Existing test coverage cannot certify security.
- Browser automation blocks remote school artwork to make comparisons repeatable and exercises the fallback marks. Physical devices, screen readers, native install and share sheets, and live CDN availability require separate validation. Automated accessibility scans cover the exercised states only.
