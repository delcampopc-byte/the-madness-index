# Build 72 release and recovery guide

[Build 71 at 9049736](https://github.com/delcampopc-byte/the-madness-index/commit/9049736a6032a922e22cba1ddb60e2361c9e9ef6) is the reference. This release keeps the calculator, published fields, forecast language and scenarios. The only edit to `madness_index.js` is the build identifier. Visitors can open **More → About & privacy** in a separate tab without losing the current comparison.

## Release review

| Area | Shipped in the branch | Verification or next check |
|---|---|---|
| 1. Outage recovery | Network-first pages and official fields fall back on disconnects, a 10-second wait for response headers, HTTP 408, 429 and 5xx. Permanent errors pass through. | The browser test interrupts page and field requests individually and together, then restores service. It checks the cached-field notice, saved scenario and offline export. A first visit still needs the network. |
| 2. Error monitoring | Runtime, promise, resource, policy, field, storage and worker error categories. Synthetic visits catch broken scripts, page exceptions, missing resources and broken journeys. | See the monitoring instructions below. Real visitor reporting is off on the static site. |
| 3. Uptime | Scheduled HTTP and browser probes with manual dispatch. | Verify Actions notifications with the release owner after merge. |
| 4. Device coverage | Automated iPhone 13, iPad Pro 11 and Pixel 7 profiles, rotation, taps, school search, saved picks, fallback artwork and scorecard. | Physical device checks remain open. Record results below. |
| 5. Accessibility | Keyboard and accessibility tree review, automated focus restoration and axe checks, including the disclosure page in both themes. | Complete the spoken-output pass with assistive technology. |
| 6. Rollback | Version stamping and a browser rehearsal against the base revision. | The rehearsal activates each worker on the same origin, reopens a shared scenario offline and verifies the saved copy. |
| 7. Sharing | [1200 × 630 preview](../assets/img/mi-preview.png) using the solid MI artwork, Open Graph and large Twitter cards. | Check an unfurled link after deployment. The preview is intentionally generic. A URL fragment is private to the browser and does not reach the preview crawler. |
| 8. Search | Canonicals, robots directives and a sitemap for the home and disclosure pages. | The parameterized matchup and legacy bookmarks are marked noindex. Check the deployed sitemap. Crawling rules do not provide access control. |
| 9. Analytics | Per-document event flags, privacy signals, an optional consent control and an aggregate-only collector. | No external account, cookie identifier or tracking pixel. See the deployment boundary below. |
| 10. Performance | Repeatable throttled visits, local comparisons and a live daily check. | Inspect the measurements below and compare with the served domain after deployment. |
| 11. Assets | Validate 281 school records, 267 distinct remote PNG paths and two local font licenses. A weekly check reads image response headers. | Rights and source confirmation remain with the rights holders and publisher. |
| 12. Disclosures | [About and privacy](../about.html) covers local storage, links, hosting, school imagery, predictions, independence, limitations and font attribution. | Recheck the text if hosting, reporting or permissions change. |

## Before promotion

Review the candidate on HTTPS. Use a fresh profile and an existing installation. Record build, OS/browser version, steps, result and any reproduction details for each row. Do not attach personal saved links or screenshots containing private information.

| Actual device or environment | What to verify | Evidence |
|---|---|---|
| iPhone, Safari and standalone, VoiceOver | Enter from the welcome page. Search for a school with the keyboard open. Compare two teams. Verify the winner, chance and uncertainty are announced in order. Open More, follow the disclosure link and return. Add to Home Screen and reopen. | Pending hardware |
| iPad, Safari and external keyboard | Rotate an open bracket in Split View. Tab to a game, open its detail and dismiss with Escape. Confirm focus returns to the opener. Try 200% text and inspect clipping. | Pending hardware |
| Android, Chrome and TalkBack | Set an upset, save and copy the link. Open it in a new tab, export the PNG, use the system back action and reopen offline after the worker is ready. Check that the current pick and offline state are announced. | Pending hardware |
| Desktop browser and screen reader | Follow heading navigation, change themes, use the scorecard tabs and close a dialog. Check focus, names, values, status messages and reading order with NVDA or VoiceOver. | Keyboard and tree reviewed in Chromium. Speech pending. |

For the reference matchup use Virginia versus Iowa State, Sweet 16, 2026. The model pick is Iowa State at 52.1%. Trying Virginia changes the scenario only. The browser profile checks do not exercise physical keyboards, device sharing surfaces, installed apps or spoken output.

## Release procedure

1. Record the deployed commit, public version and cache number. Keep the previous good commit available. Stamp future builds from the repository root using a higher number and repeat `--note` for each reviewed patch note.
2. Review the changes to release notes, entry points, engine identifier and worker. Follow the [regression instructions](engineering-audit.md#reproduce-the-checks) with the PR base. The new commands below run from the repository root with the same dependencies.
3. Check the PR jobs and review failed captures. The existing-production job samples the currently published revision. It is advisory so an outside outage cannot prevent a repair. Inspect its individual steps even if the check is green.
4. After approval and deployment, run **Production availability → Run workflow**. Verify the origin serves the intended build, a returning tab upgrades, a fresh browser can make a prediction, share and reopen it, and a warmed browser can do so offline. Inspect real social previews, the sitemap and any hosting redirects. Avoid purging visitor storage.
5. If the shell, data or saved-link journey breaks, stop promotion. Record the failing build and journey. Roll back from a fresh branch, verify the worker transition, then repeat the live checks.

```sh
python3 -m unittest discover -s tests -p '*_test.py'
python3 scripts/check-assets.py
python3 scripts/check-devices.py
python3 scripts/check-devices.py --browser webkit
python3 scripts/check-recovery.py
python3 scripts/check-production.py --compressed --slow-runs 3
base=$(mktemp -d)
git archive 9049736a6032a922e22cba1ddb60e2361c9e9ef6 | tar -x -C "$base"
python3 scripts/check-upgrade.py "$base"
```

### Recover the previous release

For a rollback of Build 72, use an isolated worktree off the deployed branch. Revert the release merge commit with `git revert -m 1 --no-commit <release-merge-sha>`, or use `git revert --no-commit <release-sha>` for a squash. Resolve later edits deliberately. Keep the release helper outside the reverted tree by copying it before the revert. Restore the known-good runtime and its matching HTML, service worker and assets together. Preserve unrelated changes.

Issue the restored files as a **new** cache build. For example, immediately after 72, run the following from the restored checkout using the saved helper. Use higher numbers if either has already shipped.

```sh
python3 /path/to/saved/release.py 73 --version 5.58 --note "Restored the previous stable tournament experience."
npm test
```

Review and commit the rollback on its own PR. Test against the outgoing release including a saved scenario, offline field and worker replacement. Do not reuse a cache number or clear localStorage. A rollback to 71 removes 72-only automation unless retained separately. If necessary run the saved Build 72 probes from a separate checkout. Record the recovery SHA and time.

## Monitoring and privacy

[Production availability](../.github/workflows/production.yml) uses GitHub Actions with read-only repository access. After merge, it checks HTTPS at 17 minutes past the hour, exercises the actual browser at 09:43 UTC daily and checks image headers on Tuesdays at 10:31 UTC. GitHub can queue or delay schedules. For failures, use GitHub Actions notifications and confirm an owner receives them. There is no external paging service. A failed scheduled job stays visible in Actions.

- **Origin failure** — Check the serving host, TLS, index, matchup, build consistency and field availability. The HTTP probe retries twice. A cached page can mask an outage, so these probes run without a worker.
- **Journey failure** — Use the failed step and uncaught error category to reproduce in a clean browser. Check console and resource statuses, then run `python3 scripts/check-production.py --live --browser` from a network that can reach the site.
- **Artwork failure** — Check the reported school and response manually. A host can refuse HEAD while still serving an image. Verify the local initials remain readable before adjusting an address.

### Optional first-party aggregate counts

On a static deployment only in-memory flags are available to the current page via `miMonitor.summary()`. Each allowed category is recorded at most once per document. The separate scheduled synthetic monitor works without a collector. There is no active visitor reporting on this branch.

For a deployment that can route same-origin POST requests, [ops/count.py](../ops/count.py) provides a WSGI application. Deploy behind HTTPS and an operator-managed WSGI server with `ops.count:application`. Forward only `POST /_mi/count` on the canonical domain. The static host alone cannot run this service.

1. Set `MI_COUNTS_DB` to an absolute, private, writable SQLite path outside the served tree. Restrict file access. Disable request and body logging for this route at every layer. Apply rate limits and reject payloads over 128 bytes at the proxy. The endpoint accepts public events. Counts can be noisy and should never drive access decisions.
2. Send a test count on a private staging copy, verify the UTC day, build, category and aggregate total only. The collector checks the canonical Origin, method, route and payload. There is no public reporting endpoint. Run `python3 ops/count.py` privately with the same database to review counts and prune old days. Schedule that command daily even during inactivity, discard its stdout in maintenance jobs, and align backup expiry to 30 days.
3. After confirming the data policy and the endpoint, enable the boolean `data-reporting` attribute on the root HTML element of index, matchup and about together in a new cache build. Confirm the unchecked control under About & privacy. Verify that enabling it sends only a fixed category and build, and disabling it stops reports. Global Privacy Control or Do Not Track suppresses reporting. Requests omit credentials and referrers. No persistent visitor identifier, query, team, pick, raw error or stack is included. Hosts still handle network addresses.
4. Compare daily feature totals and investigate changes in error counts by build. Counts indicate feature use per document. They cannot identify unique users or reconstruct individual funnels. Remove the attribute and stop accepting POSTs to disable collection.

## Performance and assets

On local Chromium with a 390 × 844 viewport, 4× CPU slowdown, 1.6 Mbps download and 150 ms latency, the median forecast across three cold loads took 2.83 seconds with gzip and 5.18 seconds without it. Largest contentful paint was 3.01 and 5.34 seconds respectively. These are lab observations with school art blocked. The script samples layout shifts before interaction and reports the longest observed task. It warns above 4 seconds for largest paint or 0.25 cumulative shift. Check real hosting compression for HTML, CSS, JavaScript, JSON and CSV. Review live and lab results separately.

- Three unused directory records now use local initials. Le Moyne had a missing image ID. Portland and The Citadel shared image addresses with Providence and Charleston respectively. None of the three matched a team in the 960 published rows. The review did not change any published matchup input. Confirm a new mark and permission before adding one.
- A second check on the GitHub runner confirmed HTTP 404 on both HEAD and GET for 11 more addresses. Alabama A&M, Alcorn State, Canisius, Manhattan, Lehigh, Lindenwood, North Florida, Pepperdine, Western Carolina, Western Illinois and St. Francis (NY) now start with the same local monograms that previously appeared after a failed request. Only Manhattan and Lehigh occur in the published fields. Their aliases, team colors, names and scores are unchanged.
- The image host is limited to `a.espncdn.com`. Browser requests use no-referrer. Header availability does not establish the identity or licensing of the artwork. No permission records were provided for the school marks. Confirm identification, logo usage, data redistribution and promotional rights before paid use. The social card uses the supplied MI brand and the locally licensed fonts only.
- [Inter](../courtside/inter-LICENSE.txt) and [Barlow Condensed](../courtside/barlow-condensed-LICENSE.txt) include SIL OFL notices. Regenerate the card from the checked-in logo, fonts and layout with `python3 scripts/render-card.py`. Review the rendered result before committing it.
