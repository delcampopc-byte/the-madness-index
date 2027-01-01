"""Exercise emulated device profiles and keyboard-only navigation in Playwright."""
import argparse
import json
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
    feedback = info.get_by_role('link', name='Leave feedback on GitHub')
    expect(feedback).to_be_visible()
    expect(feedback).to_have_attribute('href', 'https://github.com/delcampopc-byte/the-madness-index/issues/new?template=feedback.yml')
    expect(feedback).to_have_attribute('rel', 'noopener noreferrer')
    expect(info.locator('#feedback')).to_contain_text('Reports are public')
    assert (ROOT / '.github/ISSUE_TEMPLATE/feedback.yml').is_file()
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
    # Test the manual worksheet without claiming a physical device result.
    page.goto(origin + 'docs/device-check.html')
    page.evaluate(axe)
    assert not page.evaluate('async()=> (await axe.run()).violations.map(v=>v.id)')
    page.set_viewport_size({'width': 320, 'height': 640})
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
    page.locator('[name=build]').fill('73')
    page.locator('[name=device]').fill('Automated fixture')
    page.locator('[name=focus]').select_option('Blocked')
    page.locator('[name=search]').select_option('Pass')
    expect(page.get_by_role('status')).to_have_text('1 of 6 checks passed.')
    with page.expect_download() as download:
        page.get_by_role('button', name='Download JSON report').click()
    data = json.loads(download.value.path().read_text())
    assert data['focus'] == 'Blocked' and data['prediction'] == 'Pending' and data['search'] == 'Pass'
    context.close()
    print('Keyboard order, focus return, accessible names and 8 disclosure axe checks passed')


def consent_flow(browser, origin):
    # This fixture alone enables the optional collector. All requests stay local.
    context = prepare(browser, {'permissions': ['clipboard-write']})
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
    page.set_default_timeout(8000)
    page.goto(origin + 'about.html')
    box = page.locator('#consent')
    expect(box).not_to_be_checked()
    assert not requests
    box.check()

    def action(key):
        page.locator(f'[data-act="{key}"]:visible').first.click()

    def reported(event):
        return lambda req: req.url.endswith('/_mi/count') and req.post_data_json['event'] == event

    # Loading a shared game is a page view, never a completed comparison.
    with page.expect_request(reported('forecast')):
        page.goto(origin + GAME + '&utm_campaign=launch&email=private')
    expect(page.locator('.forecastWinner')).to_be_visible()
    assert not any(reported('comparison')(r) for r in requests)
    with page.expect_request(reported('tournament')):
        page.goto(origin + GAME.replace('matchup.html', 'index.html') + '&utm_campaign=bracket')
    with page.expect_request(reported('comparison')):
        action('compare')
    expect(page.locator('.forecastWinner')).to_contain_text('Iowa State')
    with page.expect_request(reported('forecast')):
        page.reload()
    with page.expect_request(reported('invest')):
        action('save')
    with page.expect_request(reported('explore')):
        action('bracket')
    page.keyboard.press('Escape')
    action('share')
    # A rejected clipboard request offers manual copy and must not count.
    page.evaluate("""() => {
        window.writeLink = navigator.clipboard.writeText.bind(navigator.clipboard);
        navigator.clipboard.writeText = () => Promise.reject(new Error('blocked'));
    }""")
    action('link')
    expect(page.locator('dialog textarea')).to_be_visible()
    assert not any(reported('copy_link')(r) for r in requests)
    page.evaluate('navigator.clipboard.writeText = window.writeLink')
    with page.expect_request(reported('copy_link')):
        action('link')
    page.keyboard.press('Escape')
    # Repeating the comparison in the same visit must not count twice.
    page.goto(origin + GAME.replace('matchup.html', 'index.html'))
    with page.expect_request(reported('forecast')):
        action('compare')
    expect(page.locator('.forecastWinner')).to_be_visible()
    build = page.evaluate('MI_BUILD')
    milestones = []
    for sent in requests:
        assert not {'referer', 'cookie'}.intersection(sent.all_headers())
        data = sent.post_data_json
        assert data['build'] == build
        if 'campaign' in data:
            assert data['campaign'] == 'launch' and set(data) == {'event', 'build', 'campaign'}
            milestones.append(data['event'])
        else:
            assert set(data) == {'event', 'build'}
    assert sorted(milestones) == sorted(['visit', 'tournament', 'comparison', 'invest', 'explore', 'copy_link'])
    page.goto(origin + 'about.html')
    box.uncheck()
    assert page.evaluate("sessionStorage.getItem('mi.conversions.v1')") is None
    count = len(requests)
    page.goto(origin + GAME)
    expect(page.locator('.forecastWinner')).to_be_visible()
    assert len(requests) == count
    print('All six consented milestones, first-touch credit, repeat visits and opt-out passed')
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
