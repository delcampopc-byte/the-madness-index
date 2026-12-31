"""Validate local licenses, branding URLs and optional CDN availability."""
from concurrent.futures import ThreadPoolExecutor
from http.client import HTTPException
import json
from pathlib import Path
import re
import time
from urllib.request import Request, urlopen
from urllib.error import HTTPError
import argparse

ROOT = Path(__file__).resolve().parents[1]


def inventory():
    schools = json.loads((ROOT / 'data/branding/team_branding.json').read_text())
    marks = {}
    for row in schools.values():
        url = row['logo']
        if not url:
            continue
        assert re.fullmatch(r'https://a\.espncdn\.com/i/teamlogos/ncaa/500/\d+\.png', url), row['team']
        assert url not in marks, (marks.get(url), row['team'])
        marks[url] = row['team']
    for font in ['inter', 'barlow-condensed']:
        assert 'SIL Open Font License' in (ROOT / f'courtside/{font}-LICENSE.txt').read_text()
    print(f'{len(schools)} school records, {len(marks)} distinct CDN marks, both font licenses present')
    return marks


def probe(url, method='HEAD'):
    time.sleep(0.25)
    try:
        with urlopen(Request(url, method=method), timeout=8) as response:
            if response.status == 200 and response.headers.get_content_type() == 'image/png':
                return None
            return f'{response.status} {response.headers.get_content_type()}'
    except HTTPError as error:
        # Some CDNs reject HEAD while serving GET. Check the response headers
        # for a normal image request before declaring it unavailable.
        if method == 'HEAD' and error.code in (403, 404, 405):
            return probe(url, 'GET')
        return f'HTTP {error.code}'
    except (OSError, HTTPException) as error:
        return type(error).__name__


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--live', action='store_true')
    args = parser.parse_args()
    marks = inventory()
    if args.live:
        with ThreadPoolExecutor(max_workers=3) as pool:
            failures = [(marks[url], issue) for url, issue in zip(marks, pool.map(probe, marks)) if issue]
        for team, issue in failures:
            print(team, issue)
        print(f'{len(marks) - len(failures)} of {len(marks)} logo URLs returned PNG headers')
        if failures:
            raise SystemExit('Check the reported CDN responses and fallback marks.')
