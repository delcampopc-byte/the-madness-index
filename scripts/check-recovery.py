"""Run the real service worker, saved link and download flows under the page policy."""
import os

from playwright.sync_api import expect, sync_playwright
from browser_server import QuietHandler, serve


class Outage(QuietHandler):
    failed = set()

    def do_GET(self):
        if self.path.split('?')[0] in self.failed:
            self.send_error(503, 'Temporary outage')
            return
        super().do_GET()



def check(browser, origin):
    page = browser.new_page(viewport={'width': 320, 'height': 568}, service_workers='block')
    page.route('**/*', lambda r: r.continue_() if r.request.url.startswith(origin) else r.abort())
    page.route('**/mi_2026_official.csv*', lambda r: r.abort(), times=1)
    page.goto(origin + '?year=2026')
    page.locator('.recover button').click()
    expect(page.locator('.startSearch').first).to_be_visible()
    page.close()

    context = browser.new_context(viewport={'width': 390, 'height': 844}, has_touch=True,
                                  permissions=['clipboard-read', 'clipboard-write'])
    context.route('**/*', lambda r: r.continue_() if r.request.url.startswith(origin) else r.abort())
    page = context.new_page()
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))

    def act(action):
        page.locator(f'[data-act="{action}"]:visible').first.tap()

    page.goto(origin + 'matchup.html?year=2026&a=Virginia&b=Iowa%20State&round=S16')
    act('try')
    act('apply')
    act('save')
    act('share')
    act('link')
    expect(page.locator('#copied')).to_contain_text('Link copied')
    shared = page.evaluate('navigator.clipboard.readText()')
    assert shared == page.url and '#mi=' in shared
    page.evaluate("""async () => {
      const ready = async () => {
        await navigator.serviceWorker.ready;
        if (!navigator.serviceWorker.controller) await new Promise(resolve =>
          navigator.serviceWorker.addEventListener('controllerchange', resolve, {once:true}));
      };
      await Promise.race([ready(), new Promise((_, reject) =>
        setTimeout(() => reject(Error('Offline shell did not activate')), 15000))]);
    }""")
    # Keep a real worker in control while the origin is still reachable.
    for page_down, field_down in [(True, False), (False, True), (True, True), (False, False)]:
        Outage.failed.clear()
        if page_down:
            Outage.failed.add('/matchup.html')
        if field_down:
            Outage.failed.add('/data/csvs/mi_2026_official.csv')
        assert page.reload().ok
        expect(page.locator('.status')).to_contain_text('You picked Virginia')
        expect(page.locator('.forecastWinner')).to_contain_text('Iowa State')
        if field_down:
            expect(page.locator('.note')).to_contain_text('Offline copy')
            assert 'offline_field' in page.evaluate('miMonitor.summary()')
        else:
            expect(page.get_by_text('Offline copy')).to_have_count(0)
    print('503 on page, field, both and recovery passed')
    context.set_offline(True)
    page.close()
    page = context.new_page()
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.goto(shared)
    expect(page.locator('.note')).to_contain_text('Offline copy')
    expect(page.locator('.status')).to_contain_text('You picked Virginia')
    act('share')
    with page.expect_download() as result:
        act('image')
    assert result.value.path().read_bytes().startswith(b'\x89PNG')
    page.keyboard.press('Escape')
    act('scorecard')
    page.locator('.scTable').first.wait_for()
    page.reload()
    expect(page.locator('.scTable').first).to_be_visible()
    page.goto(origin + 'about.html')
    expect(page.locator('h1')).to_have_text('About & privacy')
    assert not errors, errors
    context.close()
    print('Field retry, saved scenario, clipboard, offline share, PNG and offline scorecard passed')


if __name__ == '__main__':
    with serve(handler_type=Outage) as origin, sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'))
        try:
            check(browser, origin)
        finally:
            browser.close()
