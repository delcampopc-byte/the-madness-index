"""Run the real service worker, saved link and download flows under the page policy."""
import os

from playwright.sync_api import expect, sync_playwright
from browser_server import serve


def check(browser, origin):
    page = browser.new_page(viewport={'width': 320, 'height': 568}, service_workers='block')
    page.route('https://**', lambda r: r.abort())
    page.route('**/mi_2026_official.csv*', lambda r: r.abort(), times=1)
    page.goto(origin + '?year=2026')
    page.locator('.recover button').click()
    expect(page.locator('.startSearch').first).to_be_visible()
    page.close()

    context = browser.new_context(viewport={'width': 390, 'height': 844}, has_touch=True,
                                  permissions=['clipboard-read', 'clipboard-write'])
    context.route('https://**', lambda r: r.abort())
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
    assert not errors, errors
    context.close()
    print('Field retry, saved scenario, clipboard, offline share, PNG and offline scorecard passed')


if __name__ == '__main__':
    with serve() as origin, sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'))
        try:
            check(browser, origin)
        finally:
            browser.close()
