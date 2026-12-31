"""Report comparative startup, retained JS heap and pair evaluation medians."""
import argparse
import json
import os
from pathlib import Path
from statistics import median

from playwright.sync_api import sync_playwright
from browser_server import ROOT, serve

# Use a fresh context on every navigation. Observe the first forecast DOM commit
# inside the page so the measurement does not include Playwright polling time.
OBSERVER = """
localStorage.setItem('mi.quickGuide', 'done');
const observer = new MutationObserver(() => {
  if (document.querySelector('.forecastWinner')) {
    window.forecastReady = performance.now();
    observer.disconnect();
  }
});
observer.observe(document, {childList: true, subtree: true});
"""
TIMINGS = r"""
async () => {
  const resources = performance.getEntriesByType('resource');
  const bytes = resources.filter(r => /\.(css|js)$/.test(new URL(r.name).pathname))
    .reduce((total, r) => total + r.decodedBodySize, 0);
  const csv = await fetch('data/csvs/mi_2026_official.csv').then(r => r.text());
  const start = performance.now();
  const [data] = Courtside.prepare(csv);
  const model = buildModel(data);
  const ready = performance.now();
  const n = model.names.length;
  let count = 0;
  const pass = () => {
    for (let i = 0; i < n; i++) for (let j = 0; j < i; j++) {
      if (!Number.isFinite(model.game(i, j).delta)) throw Error('Non-finite score');
      count++;
    }
    return performance.now();
  };
  // The projected first bracket has already populated some pair entries.
  const first = pass();
  const repeat = pass();
  if (count !== 4032 || !bytes) throw Error('Incomplete measurement');
  return {forecast_ms: window.forecastReady, css_js_bytes: bytes,
          field_ms: ready - start, first_2016_ms: first - ready, repeat_2016_ms: repeat - first};
}
"""


def sample(browser, root):
    with serve(root) as origin:
        context = browser.new_context(viewport={'width': 390, 'height': 844},
                                      service_workers='block', reduced_motion='reduce')
        try:
            context.route('**/*', lambda r: r.continue_() if r.request.url.startswith(origin) else r.abort())
            context.add_init_script(OBSERVER)
            page = context.new_page()
            cdp = context.new_cdp_session(page)
            page.goto(origin + 'matchup.html?year=2026&a=Virginia&b=Iowa%20State&round=S16')
            page.locator('.forecastWinner').wait_for()
            page.evaluate('document.fonts.ready')
            cdp.send('HeapProfiler.collectGarbage')
            heap = cdp.send('Runtime.getHeapUsage')['usedSize']
            return {**page.evaluate(TIMINGS), 'retained_js_bytes': heap}
        finally:
            context.close()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--compare', type=Path)
    parser.add_argument('--runs', type=int, default=7)
    args = parser.parse_args()
    if args.runs < 1:
        parser.error('Choose a positive run count')
    targets = [('candidate', ROOT)]
    if args.compare:
        targets.insert(0, ('base', args.compare.resolve()))
    samples = {key: [] for key, _ in targets}
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'))
        print('Chromium', browser.version, '· measured runs per revision', args.runs)
        try:
            for i in range(args.runs + 1):
                for name, folder in (targets if i % 2 == 0 else reversed(targets)):
                    result = sample(browser, folder)
                    if i:  # Discard one warmup per revision.
                        samples[name].append(result)
        finally:
            browser.close()
    for name, rows in samples.items():
        print(name, json.dumps({k: round(median(row[k] for row in rows), 2) for k in rows[0]}))


if __name__ == '__main__':
    main()
