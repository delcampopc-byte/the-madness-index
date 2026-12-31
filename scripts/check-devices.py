"""Exercise emulated device profiles and keyboard-only navigation in Playwright."""
import argparse
import os
import re
from browser_server import ROOT, serve
from playwright.sync_api import sync_playwright, expect

GAME = 'matchup.html?year=2026&a=Virginia&b=Iowa%20State&round=S16'


def prepare(browser, profile):
    context = browser.new_context(**profile, service_workers='block', reduced_motion='reduce')
    context.route('**/*', lambda route: route.continue_()
                  if route.request.url.startswith('http://127.0.0.1:') else route.abort())
    context.add_init_script("localStorage.setItem('mi.quickGuide','done')")
    return context


def phone(browser, origin, profile, name):
    context = prepare(browser, profile)
    page = context.new_page()
    page.set_default_timeout(12000)
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))

    def tap(action):
        page.locator(f'[data-act="{action}"]:visible').first.tap()

    def fits():
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth + 1'), name

    try:
        page.goto(origin + '?intro')
        tap('enter')
        tap('findYears')
        page.locator('#schoolQuery').fill('Virginia')
        expect(page.locator('.schoolResult').first).to_be_visible()
        fits()
        tap('close')
        page.goto(origin + GAME)
        expect(page.locator('.forecastPct b')).to_have_text('52.1%')
        # A blocked logo host must still leave two decoded, local crests.
        marks = page.locator('.arena img[data-school]:visible')
        expect(marks).to_have_count(2)
        for mark in marks.all():
            # A failed remote image can already be complete before its error
            # handler sets the fallback. Wait for the replacement itself.
            expect(mark).to_have_attribute('src', re.compile(r'^data:image/svg\+xml,'))
            mark.evaluate('i => i.decode()')
            box = mark.bounding_box()
            assert box and box['width'] > 0 and box['height'] > 0, box
        tap('try')
        tap('apply')
        tap('save')
        page.reload()
        expect(page.locator('.status')).to_contain_text('You picked Virginia')
        fits()
        size = page.viewport_size
        page.set_viewport_size({'width': size['height'], 'height': size['width']})
        tap('more')
        link = page.locator('dialog a[href="about.html"]')
        link.scroll_into_view_if_needed()
        expect(link).to_be_in_viewport()
        assert link.bounding_box()['height'] >= 44
        fits()
        tap('close')
        tap('scorecard')
        expect(page.locator('.scTable').first).to_be_visible()
        fits()
        assert not errors, errors
        print(name, 'passed touch, rotation, fallback logos, scenario, disclosure and scorecard checks')
    finally:
        context.close()


def keyboard(browser, origin):
    context = prepare(browser, {'viewport': {'width': 1280, 'height': 800}})
    page = context.new_page()
    page.goto(origin + GAME)
    expect(page.locator('.forecastWinner')).to_contain_text('Iowa State')
    tree = page.locator('main').aria_snapshot()
    assert 'Virginia versus Iowa State' in tree and 'Win probability 52.1%' in tree
    trigger = page.get_by_role('button', name='More', exact=True)
    for _ in range(10):
        page.keyboard.press('Tab')
        if trigger.evaluate('e => document.activeElement === e'):
            break
    expect(trigger).to_be_focused()
    page.keyboard.press('Enter')
    modal = page.get_by_role('dialog', name='More')
    expect(modal.get_by_role('button', name='Close')).to_be_focused()
    link = modal.get_by_role('link', name='About and privacy (opens in a new tab)')
    for _ in range(12):
        page.keyboard.press('Tab')
        if link.evaluate('e => document.activeElement === e'):
            break
        assert modal.evaluate('e => e.contains(document.activeElement)')
    expect(link).to_be_focused()
    with context.expect_page() as opened:
        page.keyboard.press('Enter')
    info = opened.value
    expect(info.get_by_role('heading', name='About & privacy')).to_be_visible()
    info.close()
    page.bring_to_front()
    page.keyboard.press('Escape')
    expect(trigger).to_be_focused()
    axe = (ROOT / 'node_modules/axe-core/axe.min.js').read_text()
    for width in [320, 390, 768, 1440]:
        page.set_viewport_size({'width': width, 'height': 844})
        for theme in ['light', 'dark']:
            page.evaluate('theme => localStorage.setItem("mi-courtside",theme)', theme)
            page.goto(origin + 'about.html')
            page.evaluate('document.fonts.ready')
            page.evaluate(axe)
            violations = page.evaluate('async()=> (await axe.run()).violations.map(v=>v.id)')
            assert not violations, (width, theme, violations)
            assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
    context.close()
    print('Keyboard order, focus return, accessible names and 8 disclosure axe checks passed')


def consent_flow(browser, origin):
    # Only this fixture enables the optional same-origin collector.
    context = prepare(browser, {})
    requests = []
    def enable(route):
        res = route.fetch()
        route.fulfill(response=res, body=res.text().replace('<html lang="en"', '<html lang="en" data-reporting'))
    def collect(route):
        requests.append(route.request)
        route.fulfill(status=204)
    context.route('**/*.html*', enable)
    context.route('**/_mi/count', collect)
    page = context.new_page()
    page.goto(origin + 'about.html')
    expect(page.locator('#consent')).not_to_be_checked()
    assert not requests
    page.locator('#consent').check()
    with page.expect_request('**/_mi/count'):
        page.goto(origin + GAME)
    expect(page.locator('.forecastWinner')).to_be_visible()
    assert len(requests) == 1
    sent = requests[0]
    assert not {'referer', 'cookie'}.intersection(sent.all_headers())
    assert sent.post_data_json == {'event': 'forecast', 'build': page.evaluate('MI_BUILD')}
    page.goto(origin + 'about.html')
    page.locator('#consent').uncheck()
    page.goto(origin + GAME)
    expect(page.locator('.forecastWinner')).to_be_visible()
    assert len(requests) == 1
    print('Consent, opt-out and request minimization passed')
    context.close()


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--browser', choices=['chromium', 'webkit'], default='chromium')
    args = parser.parse_args()
    with serve() as origin, sync_playwright() as pw:
        binary = os.getenv('CHROMIUM_PATH') if args.browser == 'chromium' else None
        browser = getattr(pw, args.browser).launch(executable_path=binary)
        try:
            profiles = ['iPhone 13', 'iPad Pro 11']
            if args.browser == 'chromium':
                profiles.append('Pixel 7')
                keyboard(browser, origin)
                consent_flow(browser, origin)
            for name in profiles:
                phone(browser, origin, pw.devices[name], name)
        finally:
            browser.close()
