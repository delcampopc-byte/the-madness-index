"""Run with Playwright and optional CHROMIUM_PATH. Add --all-widths for every
integer layout width from 280 to 1024 CSS px at normal text size.

Use a same-origin frame for the width sweep. The interaction suites use full
browser viewports for touch events, rotation, scrolling and keyboard space.
"""
import argparse
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import os
from pathlib import Path
from threading import Thread

from playwright.sync_api import sync_playwright


class Handler(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


WIDTHS = [280, 320, 350, 360, 375, 390, 393, 412, 430, 480, 540, 600, 660, 720,
          721, 768, 800, 801, 820, 844, 915, 960, 961, 1024, 1101, 1200, 1440, 1920]

# Check individual components too. overflow:hidden on a card can conceal a
# clipped name, field or score even when the page itself reports no overflow.
MEASURE = """(frame, widths) => {
  const doc = frame.contentDocument;
  const root = doc.querySelector('dialog[open]') || doc.body;
  const checks = [...root.querySelectorAll(
    'button, select, .nameblock, .score, .roundOptions, .seasonList, .forecastPct, ' +
    '.scSide, .scTable, .gameTeam, .dialogBody, .gridline, .sheetFoot, .top, .arena'
  )];
  const issues = new Map();
  for (const w of widths) {
    frame.width = w;
    const html = doc.documentElement;
    if (html.scrollWidth > w + 1) issues.set('page', w);
    for (const e of checks) {
      if (!e.clientWidth) continue;
      const name = e.dataset.act || e.classList[0] || e.tagName;
      if (e.scrollWidth > e.clientWidth + 1) issues.set(name + ' overflow', w);
      if (w >= 320 && e.matches('button, select') &&
          (e.offsetHeight < 44 || e.offsetWidth < 44)) issues.set(name + ' target', w);
    }
  }
  return Object.fromEntries(issues);
}"""


def check(browser, origin, exhaustive):
    context = browser.new_context(reduced_motion="reduce", service_workers="block", has_touch=True)
    context.route("**/*", lambda r: r.continue_() if r.request.url.startswith(origin) else r.abort())
    context.add_init_script("localStorage.setItem('mi.quickGuide', 'done')")
    page = context.new_page()
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.goto(origin + "index.html")
    page.set_content('<iframe width="390" height="844"></iframe>')
    frame = page.frames[1]
    count = 0

    def show(path, selector):
        frame.goto(origin + path)
        frame.locator(selector).first.wait_for()
        frame.evaluate("document.fonts.ready")

    def sweep(screen):
        nonlocal count
        for size in (100, 125, 150, 200):
            widths = list(range(280, 1025)) + [w for w in WIDTHS if w > 1024] if exhaustive and size == 100 else WIDTHS
            frame.evaluate("v => document.documentElement.style.fontSize=v+'%'", size)
            issues = page.locator("iframe").evaluate(MEASURE, widths)
            if issues:
                errors.append((screen, size, issues))
            count += len(widths)
        page.locator("iframe").evaluate("f => f.width=390")
        frame.evaluate("document.documentElement.style.removeProperty('font-size')")
        print(screen, count, flush=True)

    show("?intro", "#enter")
    assert frame.locator(".litMark").evaluate("""img => img.naturalWidth > 0 &&
        getComputedStyle(img).maskImage === 'none' && getComputedStyle(img).filter === 'none'""")
    sweep("welcome")
    frame.locator("#enter").click()
    sweep("years")
    show("?year=2026&a=Siena&b=Howard", ".roundPick")
    sweep("rounds")
    frame.locator('[data-act="pick0"]').click()
    sweep("team search")
    show("matchup.html?year=2023&a=Purdue&b=Fairleigh%20Dickinson&round=R64", ".forecast")
    sweep("forecast")
    frame.locator('header [data-act="bracket"]').click()
    sweep("bracket")
    page.keyboard.press("Escape")
    frame.locator(".scorecardTool").click()
    sweep("scorecard")
    context.close()
    assert not errors, errors
    print(f"{count} presentation checks passed")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--all-widths", action="store_true")
    args = parser.parse_args()
    handler = partial(Handler, directory=str(Path(__file__).resolve().parents[1]))
    with ThreadingHTTPServer(("127.0.0.1", 0), handler) as server, sync_playwright() as pw:
        Thread(target=server.serve_forever, daemon=True).start()
        chromium = pw.chromium.launch(executable_path=os.getenv("CHROMIUM_PATH"))
        try:
            check(chromium, f"http://127.0.0.1:{server.server_port}/", args.all_widths)
        finally:
            chromium.close()
            server.shutdown()
