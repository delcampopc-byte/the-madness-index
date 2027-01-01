"""Exercise the expanded field without publishing a season. Same prerequisites as check-mobile.py."""
import csv
import json
import os
from pathlib import Path
from subprocess import check_output

from browser_server import QuietHandler, serve
from playwright.sync_api import expect, sync_playwright

root = Path(__file__).resolve().parents[1]
field = check_output(['node', '--input-type=module', '-e', """
import {fixture} from './tests/fixtures/expanded-field.mjs';
const f=fixture(), team=(s,r)=>f.teams.find(t=>Number(t[1])===s&&t[2].trim()===r);
for (const [from,to] of [[team(1,'East'),team(11,'West')],[team(16,'East'),team(6,'West')]]) {
  to.splice(3,to.length,...from.slice(3));
}
process.stdout.write(f.csv());
"""], cwd=root)
engine = (root / 'madness_index.js').read_text().replace(
    'const MI_EXPANDED_BRACKETS = Object.freeze({',
    "const MI_EXPANDED_BRACKETS = Object.freeze({2027:{regions:'WEMS'},")


class Handler(QuietHandler):

    def do_GET(self):
        path = self.path.split('?')[0]
        if path == '/madness_index.js':
            body, mime = engine.encode(), 'text/javascript'
        elif path == '/data/csvs/mi_2027_official.csv':
            body, mime = field, 'text/csv'
        elif path == '/courtside/fields.json':
            archive = json.loads((root / 'courtside/fields.json').read_text())
            archive['2027'] = [row[:3] for row in list(csv.reader(field.decode().splitlines()))[1:]]
            body, mime = json.dumps(archive).encode(), 'application/json'
        else:
            return super().do_GET()
        self.send_response(200)
        self.send_header('Content-Type', mime)
        self.send_header('Content-Length', str(len(body)))
        self.end_headers()
        self.wfile.write(body)


def run(browser, origin, w, h):
    ctx = browser.new_context(viewport={'width': w, 'height': h}, has_touch=w < 1000,
                              is_mobile=w < 1000, reduced_motion='reduce')
    page = ctx.new_page()
    page.set_default_timeout(6000)
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.route('**/*', lambda route: route.continue_() if route.request.url.startswith(origin) else route.abort())
    loc = page.locator

    def click(key):
        target = loc(f'[data-act="{key}"]:visible').first
        if w < 1000:
            target.tap()
        else:
            target.click()

    def check(step):
        assert not errors, errors
        assert page.evaluate('''() => [document.documentElement, ...document.querySelectorAll(
          "dialog[open] .dialogBody, dialog[open] .sheetFoot, .impactShortcuts, .impactNotice"
        )].every(el => el.scrollWidth <= el.clientWidth+1)'''), (w, step)
        if os.getenv('MI_SCREENSHOTS'):
            page.screenshot(path=Path(os.environ['MI_SCREENSHOTS']) / f'{w}-{step}.png')

    try:
        page.goto(origin)
        click('enter')
        expect(loc('.expandedYear')).to_contain_text('12 Opening Round games')
        expect(loc('#quickGuide')).to_have_attribute('data-step', 'year')
        check('years')
        click('guide')
        season = loc('dialog details').filter(has_text='Which season am I viewing?')
        season.locator('summary').click()
        expect(season).to_contain_text('76-team field')
        expect(season.get_by_text('cannot establish pre-tournament accuracy')).to_be_visible()
        check('historical-guide')
        click('close')
        click('field2027')
        expect(loc('.impactShortcuts')).to_be_visible()
        expect(loc('#quickGuide')).to_contain_text('Opening Round')
        check('setup')
        click('opening')
        expect(loc('.impactMatch')).to_have_count(12)
        check('opening')
        click('impact1')
        expect(loc('.impactPair')).to_have_count(3)
        expect(loc('.impactPath tbody tr')).to_have_count(2)
        expect(loc('.impactIntro')).to_contain_text('Matchup dependent')
        check('detail')
        loc('.impactPair').last.click()
        expect(loc('.compare')).to_be_enabled()
        expect(loc('#quickGuide')).to_have_attribute('data-step', 'ready')
        expect(loc('.impactNotice')).to_have_count(1)
        check('setup-pair')
        click('undoHome')
        expect(loc('#quickGuide')).to_have_count(0)
        click('round64')
        expect(loc('.impactMatch')).to_have_count(32)
        expect(loc('.impactFeed')).to_have_count(12)
        check('r64')
        page.keyboard.press('Escape')
        assert page.evaluate("miLoadLog().length") == 0
        click('dependencies')
        expect(loc('.impactList button')).to_have_count(1)
        check('report')
        click('allGames')
        expect(loc('.impactList button')).to_have_count(12)
        for size in [63,75]:
            click('pool'+str(size))
            with page.expect_download() as dl:
                click('exportPicks')
            with open(dl.value.path(), encoding='utf-8') as handle:
                picks=list(csv.DictReader(handle))
            assert len(picks)==size
            assert sum(row['Round']=='Opening Round' for row in picks)==size-63
        click('recordResults')
        check('results')
        if w <= 960:
            selectors = loc('.impactResult select')
            expect(selectors).to_have_count(12)
            assert selectors.evaluate_all('''els => els.every(el =>
                el.getBoundingClientRect().height >= 48 &&
                parseFloat(getComputedStyle(el).fontSize) >= 16 &&
                getComputedStyle(el).appearance !== "none")'''), (w, 'result selectors')
        loc('[data-slot="1"]').select_option(index=2)
        loc('[data-slot="0"]').select_option(index=2)
        click('storeResults')
        expect(loc('#resultReview')).to_contain_text('2 of 12')
        click('useResults')
        expect(loc('.impactReview')).to_contain_text('Must change')
        check('preview')
        click('back')
        expect(loc('.impactList button')).to_have_count(12)
        click('impact1')
        click('previewSwitch')
        loc('.impactOption').first.press('Enter')
        click('applyImpact')
        expect(loc('.status')).to_contain_text('My scenario')
        expect(loc('.impactNotice')).to_contain_text('Bracket impact')
        check('scenario')
        click('save')
        saved_url = page.url
        click('undo')
        expect(loc('.status')).to_have_count(0)
        click('saved')
        click('load0')
        expect(loc('.status')).to_contain_text('My scenario')
        assert page.url == saved_url
        page.reload()
        expect(loc('.status')).to_contain_text('My scenario')
        click('theme')
        click('try')
        check('reverse')
        click('applyImpact')
        click('undo')
        assert page.url == saved_url
        click('bracket')
        click('round0')
        expect(loc('.gameCard')).to_have_count(12)
        check('bracket')
        if w <= 960:
            rounds = loc('#rounds .round')
            expect(rounds).to_have_count(7)
            sizes = rounds.evaluate_all('''els => els.map(el => {
                const {width, height} = el.getBoundingClientRect();
                return [width, height];
            })''')
            assert all(width >= 44 and height >= 44 for width, height in sizes), (w, sizes)
        click('round1')
        expect(loc('.gameCard')).to_have_count(32)
        click('game16')
        expect(loc('.impactNotice')).to_be_visible()
        check('match')
        loc('.impactNotice').click()
        check('impact')
        click('close')
        click('more')
        click('dependencies')
        expect(loc('#resultReview')).to_contain_text('2 of 12')
        check('report-dark')
        assert not errors, errors
        if w == 390:
            fresh=browser.new_context(viewport={'width':w,'height':h},service_workers='block')
            try:
                shared=fresh.new_page()
                shared.goto(saved_url)
                expect(shared.locator('.status')).to_contain_text('My scenario')
                expect(shared.locator('#quickGuide')).to_have_attribute('data-step', 'pick')
                shared.locator('[data-act=tipsPath]').click()
                expect(shared.locator('#quickGuide')).to_contain_text('Round of 64 spot')
                assert shared.url == saved_url
                shared.locator('nav [data-act=more]').first.click()
                shared.locator('dialog [data-act=dependencies]').click()
                expect(shared.locator('#resultReview')).to_be_empty()
                expect(shared.locator('[data-act=pool63]')).to_have_attribute('aria-pressed','true')
            finally:
                fresh.close()
            page.evaluate('navigator.serviceWorker.ready.then(() => true)')
            page.evaluate('''async () => {
                if (!navigator.serviceWorker.controller) {
                    await new Promise(resolve => navigator.serviceWorker.addEventListener(
                        'controllerchange', resolve, {once: true}));
                }
            }''')
            ctx.set_offline(True)
            page.reload()
            expect(loc('.impactNotice')).to_be_visible()
            click('more')
            click('dependencies')
            expect(loc('#resultReview')).to_contain_text('2 of 12')
        print(w, h, 'passed', flush=True)
    except Exception:
        print('Errors',errors,'Page',loc('body').inner_text()[-650:],flush=True)
        raise
    finally:
        ctx.close()


if __name__ == '__main__':
    with serve(root, Handler) as origin, sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'))
        try:
            for w,h in [(390,844),(1440,900),(320,568),(844,390),(768,1024),(430,932)]:
                run(browser,origin,w,h)
        finally:
            browser.close()
