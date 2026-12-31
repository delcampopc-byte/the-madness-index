# The Madness Index

A static tournament explorer for comparing teams, reading the forecast breakdown and trying bracket scenarios. Serve the repository root over HTTP so the app can load the fields and install its offline cache.

```sh
python3 -m http.server 3000 --bind 127.0.0.1
```

Open [the tournament picker](http://127.0.0.1:3000/) or [an example matchup](http://127.0.0.1:3000/matchup.html?year=2026&a=Virginia&b=Iowa%20State&round=S16). The site has no build step or production npm dependencies.

## Working on the site

- [Build 73 launch verification](docs/launch-73.md) covers the release checks, device worksheet, traffic estimates and optional conversion reports.
- [Build 72 release and recovery guide](docs/launch-72.md) covers deployment checks, live monitoring, privacy and rollback.
- [Engineering audit and dependency map](docs/engineering-audit.md) covers module ownership, checks, benchmarks and remaining risks.
- [Expanded tournament guide](docs/expanded-tournament.md) describes the field format and opening round.
- `madness_index.js` owns field calculations and matchup evaluation. `courtside/` contains the browser app and bracket model.
- `data/` holds official fields and metadata. Keep published inputs and the frozen controls in `calibration/` stable when refactoring.

Use Node 24 and Python 3.12 to match CI. From the repository root, run the fast checks with the following commands.

```sh
npm ci --ignore-scripts
npm run format:check
npm test
python3 scripts/check-selection-sunday.py
```

See [regression checks](docs/engineering-audit.md#reproduce-the-checks) to compare a revision against a known baseline and run the browser tests.
