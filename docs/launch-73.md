# Build 73 launch verification

The baseline is [Build 72](https://github.com/delcampopc-byte/the-madness-index/commit/209e7025ad57b700c4ef5befa1dcb7884914f13c). The only change in the scoring engine is the build number. The published fields, control data, predictions, app icons, comparison screens and saved-link format stay the same.

## 1. Offline download

The worker no longer downloads the unused 367,271-byte home PNG. The app still uses the solid MI artwork, both installation icons, all published seasons and local fonts. The original file remains available to older installs. The startup test rejects adding it back to the offline cache. On upgrade and rollback, verify that a saved scenario reopens offline without clearing browser storage.

## 2. Monitoring and alerts

[The pre-release production run](https://github.com/delcampopc-byte/the-madness-index/actions/runs/53055089582) passed all three jobs on Build 72. The PR checks the version currently online. After deployment, run **Actions → Production availability → Run workflow** on main and check the actual version in the availability log. The hourly probe also compares the served build with the checkout. The daily browser journey and weekly image checks run separately.

A failure produces a GitHub Actions annotation and job summary linked to the run. Enable Actions failure notifications for the on-call account and confirm receipt with the owner. To add a channel, set the repository secret `MI_ALERT_WEBHOOK` to a trusted HTTPS receiver accepting JSON with a single `text` field. Only the default branch production workflow uses it. A redirect or non-2xx response fails the notification step. The automated rehearsal uses a mock receiver. An accepted request alone does not confirm human receipt.

For a failure, inspect the affected step, compare the origin with the intended build, pause promotion if journeys are broken and follow the [recovery procedure](launch-72.md#recover-the-previous-release). Restore the last good files under a fresh cache number greater than every deployed build. Recheck upgrades, shared scenarios and the live workflow before resuming.

## 3. Optional campaign counts

**The public static site sends no visitor counts.** GitHub Pages cannot run the WSGI collector. Before enabling it, follow the [deployment and retention instructions](launch-72.md#optional-first-party-aggregate-counts) for the same-origin HTTPS route, proxy limits, log suppression and daily expiry. Review the disclosure, then enable `data-reporting` together on index, matchup and about in a fresh build. Build 73 requires fresh consent. Global Privacy Control, Do Not Track or opting out suppresses reporting.

Use `?utm_campaign=launch`, `matchup` or `bracket` as the campaign value. Other or missing labels become `other`. The first label wins for a 30-minute tab visit. Only build, event and an allowed campaign label leave the browser for milestones. Feature and error counts still use just build and event. No visitor ID, team, saved link, free text or spend is sent. Without session storage the app skips visit counts.

| Milestone | Count once per consenting tab visit |
| --- | --- |
| visit | Enter the app, a setup or a forecast |
| tournament | Open tournament setup |
| comparison | Press Compare and render a valid forecast within 60 seconds. A direct link, reload or extra comparison cannot create another conversion |
| explore | Open a scorecard or bracket after comparison |
| invest | Apply a scenario edit or successfully save after comparison |
| copy_link | Successfully copy a link after comparison. Opening Share and manual fallback are excluded |

The last three actions can happen in any order. Use the private CLI to aggregate the selected UTC days within the last 30. Supply matching ad spend in one currency.

```sh
MI_COUNTS_DB=/private/mi/counts.db python3 ops/count.py --campaign launch --spend 100
```

Conversion percentage divides observed comparisons by observed visits. Cost per converted visit divides spend by observed comparisons. A missing denominator returns null. Tab duplication, consent, blocked requests, day boundaries and untrusted public submissions can skew daily totals. Use these counts for trend checks only. They cannot measure unique people or establish campaign causality.

## 4. Search and sharing

The HTTP check inspects the server HTML on all five routes, response types, indexing headers, crawl rules, sitemap, canonicals, card text and the [1200 × 630 PNG](../assets/img/mi-preview.png). Only the home and About pages belong in the sitemap. Matchup and older scorecard links keep a generic preview and noindex. Browser-only pick fragments stay out of the preview.

After deployment inspect the domain and submit or recheck [the sitemap](https://themadnessindex.com/sitemap.xml) in the verified search account. Test a public home link and a sample matchup in each campaign platform's preview tool. Record the title, description, image and destination. Crawler eligibility cannot guarantee indexing or refresh third-party preview caches.

## 5. Hosting and peak traffic

Run `node scripts/check-capacity.cjs` from the repository root. It replays the current worker list with 24 concurrent clients on loopback and verifies every response byte. Build 73 served 1,656 responses in that exercise. The test does not generate load on the public domain. Gzip estimates use level 6 on text files.

| Offline installation | Files | Raw bytes | Estimated compressed bytes |
| --- | ---: | ---: | ---: |
| Build 72 | 70 | 1,646,175 | 968,567 |
| Build 73 | 69 | 1,282,523 | 602,468 |

For planning, allow one extra full shell per fresh visit for navigation and comparisons. At 10,000 fresh visits this model uses about 12.05 GB compressed or 25.65 GB uncompressed. At 50,000 visits it uses 60.25 GB or 128.25 GB. Headers, subsequent traffic, external artwork and other downloads are outside the model. Check actual compression in the production logs and measure host traffic during a small rollout.

[GitHub Pages limits](https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits) include a 1 GB published site limit, a soft 100 GB monthly bandwidth limit and possible rate limiting. The tracked checkout is about 31 MB. Confirm hosting terms, school artwork and data rights for the planned campaign. Start with a capped audience. Pause on repeat 429s, 5xx responses, failed comparisons or projected usage near the allowance. Arrange suitable capacity with the host before scaling. Local timings cannot establish CDN capacity.

## 6. Devices and accessibility

Open the [device worksheet](device-check.html) in a browser or download it to use locally. Run it separately on iPhone Safari with VoiceOver, iPad Safari with a keyboard and split view, Android Chrome with TalkBack, and desktop with NVDA or VoiceOver. Confirm the displayed build and record OS, browser and assistive technology versions. Download the JSON or print a copy for private review. No form data is submitted. Keep blocked or pending rows open until retested.

Browser emulation covers taps, rotation, fallback marks, links, keyboard focus, accessible names and automated axe scans. Physical devices, native sharing, installed app behavior and spoken output still require hardware verification.

## 7. Visitor feedback

**More → About & privacy → Leave feedback on GitHub** opens a public issue form. Visitors need a GitHub account. The form warns against posting personal details or private picks. After merge, confirm the form loads from the default branch, keep Issues enabled and assign someone to triage reproducible failures during the campaign. The verification suite does not post a test issue.

## 8. Regression evidence

Use the [engineering checks](engineering-audit.md#reproduce-the-checks) and the [PR workflow](../.github/workflows/regression.yml) against the PR base. Check each job, including the two advisory live steps. The browser matrix covers Chromium, Firefox and WebKit. The full comparison covers 60,480 ordered matchups and 945 bracket edits. Review any changed screenshots, accessibility failures, upgrade issues and performance warnings before approving the release.

```sh
python3 -m unittest discover -s tests -p '*_test.py'
python3 scripts/check-production.py --compressed --slow-runs 3
python3 scripts/check-devices.py
node scripts/check-capacity.cjs
```

After deployment run `python3 scripts/check-production.py --live --expect-current --browser` from a network with access to the public domain, or run the production workflow on main. Keep a record of the served build and test results with the release.
