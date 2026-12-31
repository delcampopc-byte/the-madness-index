"""Check the public site, or exercise the same journeys on localhost before release."""
import argparse
from contextlib import nullcontext
import gzip
from io import BytesIO
import json
import os
import re
from statistics import median
from time import perf_counter, sleep
from urllib.request import Request, urlopen
from browser_server import ROOT, QuietHandler, serve
from discovery import check_discovery

PUBLIC = 'https://themadnessindex.com/'
GAME = 'matchup.html?year=2026&a=Virginia&b=Iowa%20State&round=S16'


class CompressedAssets(QuietHandler):
    """Simulate ordinary static hosting with HTTP compression for text."""
    def send_head(self):
        path = self.translate_path(self.path)
        if os.path.isfile(path) and path.endswith(('.html', '.js', '.css', '.svg', '.csv', '.json')):
            with open(path, 'rb') as source:
                content = gzip.compress(source.read(), compresslevel=6)
            self.send_response(200)
            self.send_header('Content-Type', self.guess_type(path))
            self.send_header('Content-Encoding', 'gzip')
            self.send_header('Content-Length', str(len(content)))
            self.end_headers()
            return BytesIO(content)
        return super().send_head()


def check_http(origin, expect_current):
    headers = {}

    def get(path, token):
        start = perf_counter()
        request = Request(origin + path, headers={'Cache-Control': 'no-cache', 'Accept-Encoding': 'gzip'})
        with urlopen(request, timeout=12) as res:
            if res.status != 200 or not res.url.startswith(origin):
                raise ValueError(f'Unexpected response on {path}')
            headers[path] = res.headers
            content = res.read(2_000_000)
            size = len(content)
            encoding = res.headers.get('Content-Encoding', 'identity')
            if encoding == 'gzip':
                content = gzip.decompress(content)
            if token not in content:
                raise ValueError(f'Incorrect content on {path}')
        print(path or '/', round(1000 * (perf_counter() - start)), 'ms', size, 'bytes', encoding)
        return content
    home = get('', b'The Madness Index')
    build = re.search(rb'madness_index.js\?v=(\d+)', home)[1].decode()
    if expect_current:
        current = re.search(r"const MI_BUILD = '(\d+)'", (ROOT / 'service-worker.js').read_text())[1]
        if current != build:
            raise ValueError(f'Expected Build {current}, received Build {build}')
    matchup = get('matchup.html', b'madness_index.js?v=' + build.encode())
    assert b'courtside/app.js?v=' + build.encode() in matchup
    get('madness_index.js?v=' + build, f"const MI_BUILD = '{build}'".encode())
    get('service-worker.js', f"const MI_BUILD = '{build}'".encode())
    get('data/csvs/mi_2026_official.csv?v=' + build, b'Iowa State')
    if int(build) >= 72:
        pages = {'': home, 'matchup.html': matchup, 'about.html': get('about.html', b'About &amp; privacy')}
        for name in ('detail.html', 'scorecard.html'):
            pages[name] = get(name, b'courtside/bookmark.js?v=' + build.encode())
        if int(build) >= 73:
            assert b'issues/new?template=feedback.yml' in pages['about.html'], 'Missing feedback link'
        check_discovery(PUBLIC, get, pages, headers)
    print('Serving Build', build)


OBSERVER = """
localStorage.setItem('mi.quickGuide', 'done');
window.vitals = {shift: 0, largestPaint: 0, longestTask: 0};
new PerformanceObserver(list => {
  for (const item of list.getEntries()) if (!item.hadRecentInput) vitals.shift += item.value;
}).observe({type:'layout-shift', buffered:true});
new PerformanceObserver(list => {
  vitals.largestPaint = list.getEntries().at(-1).startTime;
}).observe({type:'largest-contentful-paint', buffered:true});
new PerformanceObserver(list => {
  for (const item of list.getEntries()) vitals.longestTask = Math.max(vitals.longestTask, item.duration);
}).observe({type:'longtask', buffered:true});
const ready = new MutationObserver(() => {
  if (!document.querySelector('.forecastWinner')) return;
  vitals.forecast = performance.now();
  ready.disconnect();
});
ready.observe(document,{childList:true,subtree:true});
"""


def journey(browser, origin, slow):
    from playwright.sync_api import expect
    context = browser.new_context(viewport={'width': 390, 'height': 844}, has_touch=True,
                                  reduced_motion='reduce', service_workers='block')
    try:
        context.add_init_script(OBSERVER)
        if origin != PUBLIC:
            context.route('**/*', lambda r: r.continue_() if r.request.url.startswith(origin) else r.abort())
        page = context.new_page()
        page.set_default_timeout(25000)
        errors = []
        page.on('pageerror', lambda e: errors.append(e.name))
        page.on('response', lambda r: errors.append(f'{r.status} {r.request.resource_type}')
                if r.url.startswith(origin) and r.status >= 400 else None)
        if slow:
            devtools = context.new_cdp_session(page)
            devtools.send('Emulation.setCPUThrottlingRate', {'rate': 4})
            devtools.send('Network.enable')
            devtools.send('Network.emulateNetworkConditions', {
                'offline': False, 'latency': 150, 'downloadThroughput': 200000, 'uploadThroughput': 93750,
            })
        page.goto(origin + GAME, wait_until='domcontentloaded')
        expect(page.locator('.forecastWinner')).to_contain_text('Iowa State', timeout=25000)
        expect(page.locator('.forecastPct b')).to_have_text('52.1%')
        page.evaluate('document.fonts.ready')
        page.wait_for_load_state('load')
        # Give the last paint and layout shift observers a quiet interval.
        page.wait_for_timeout(400)
        metrics = page.evaluate('window.vitals')
        assert metrics['forecast'] and metrics['largestPaint']
        page.locator('[data-act="scorecard"]:visible').first.tap()
        expect(page.locator('.scTable').first).to_be_visible()
        page.goto(origin + '?intro')
        page.locator('#enter').tap()
        expect(page.locator('[data-act="findYears"]')).to_be_visible()
        assert not errors, errors
        return metrics
    finally:
        context.close()


def check_browser(origin, runs):
    from playwright.sync_api import sync_playwright
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'))
        try:
            rows = [journey(browser, origin, bool(runs)) for _ in range(runs or 1)]
        finally:
            browser.close()
    stats = {k: round(median(row[k] for row in rows), 3) for k in rows[0]}
    print('Browser journey passed.', '4× CPU slowdown, 1.6 Mbps, 150 ms latency.' if runs else 'Standard.',
          'Median milliseconds except unitless shift', json.dumps(stats))
    if stats['largestPaint'] > 4000 or stats['shift'] > 0.25:
        print('::warning::Investigate slow largest paint or visible layout shift in this run.')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    target = parser.add_mutually_exclusive_group()
    target.add_argument('--compressed', action='store_true', help='Simulate gzip for local web assets')
    target.add_argument('--live', action='store_true', help='Use the public production origin')
    parser.add_argument('--expect-current', action='store_true', help='Require the checked-out build')
    parser.add_argument('--browser', action='store_true')
    parser.add_argument('--slow-runs', type=int, choices=range(1, 10))
    args = parser.parse_args()
    server = serve(handler_type=CompressedAssets if args.compressed else QuietHandler)
    with (nullcontext(PUBLIC) if args.live else server) as origin:
        for attempt in range(3):
            try:
                check_http(origin, args.expect_current or not args.live)
                break
            except Exception as error:
                if not args.live or attempt == 2:
                    raise
                print('Retrying after', type(error).__name__)
                sleep(10)
        if args.browser or args.slow_runs:
            check_browser(origin, args.slow_runs)
