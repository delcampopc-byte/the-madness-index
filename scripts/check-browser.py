"""Browser smoke tests with optional axe scans and same-browser comparisons."""
import argparse
import json
import os
from pathlib import Path
from browser_server import ROOT, serve
from playwright.sync_api import sync_playwright, expect

PATH = 'matchup.html?year=2026&a=Virginia&b=Iowa%20State&round=S16'


def walkthrough(browser, origin, width, height, theme, capture, axe, *, reference=False):
    context = browser.new_context(viewport={'width': width, 'height': height}, has_touch=width <= 960,
                                  reduced_motion='reduce', service_workers='block')
    context.route('**/*', lambda r: r.continue_() if r.request.url.startswith(origin) else r.abort())
    context.add_init_script(f"""
      localStorage.setItem('mi.quickGuide', 'done');
      localStorage.setItem('mi-courtside', '{theme}');
      window.policyErrors = [];
      document.addEventListener('securitypolicyviolation', e => policyErrors.push(e.violatedDirective));
    """)
    page = context.new_page()
    page.set_default_timeout(10000)
    errors, shots = [], {}
    page.on('pageerror', lambda error: errors.append(str(error)))
    loc = page.locator

    def act(action):
        loc(f'[data-act="{action}"]:visible').first.click()

    def check(name):
        page.mouse.move(1, 1)
        if name == 'findYears':
            expect(loc('.schoolResult').first).to_be_visible()
        page.evaluate('document.fonts.ready')
        page.evaluate("""async () => {
          // Wait for visible lazy artwork too. Failed remote marks are replaced
          // asynchronously by the app's inline SVGs, including in the archive.
          const visible = [...document.images].filter(i => {
            const box = i.getBoundingClientRect();
            return i.offsetWidth && (i.loading !== 'lazy' || (box.bottom > 0 && box.top < innerHeight));
          });
          await Promise.all(visible.map(async i => {
            const source = i.src;
            await i.decode().catch(() => {});
            if (source !== i.src) await i.decode().catch(() => {});
          }));
          await new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)));
        }""")
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth + 1'), name
        assert not page.evaluate('window.policyErrors'), (name, page.evaluate('window.policyErrors'))
        if capture:
            # Render the expected wording on the old reference only. Leave the
            # candidate's labels, numbers and layout under full pixel comparison.
            page.evaluate(r"""reference => {
              const oldLabels = reference && ['73', '74'].includes(MI_BUILD);
              const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
              while (walker.nextNode()) {
                const node = walker.currentNode;
                if (/Build \d+/.test(node.data)) node.data = node.data.replace(/Build \d+/g, 'Build 70');
                if (oldLabels) {
                  const expected = node.data
                    .replace(/\b(Minimal|Narrow|Slim|Modest|Clear|Strong) lean\b/g, '$1 Tilt')
                    .replace(/\bVery slight lean\b/g, 'Very Slight Tilt')
                    .replace(/^Final pick labels$/, 'Tilt and the final pick')
                    .replace(/^45 terms$/, '46 terms');
                  if (node.data !== expected) node.data = expected;
                }
              }
            }""", reference)
            shots[name] = page.screenshot(full_page=True, animations='disabled', caret='hide')
        else:
            shots[name] = None
        if axe:
            if not page.evaluate('!!window.axe'):
                page.evaluate(axe)
            violations = page.evaluate("""async () => (await axe.run()).violations.map(v =>
              [v.id, v.nodes.map(n => n.target).slice(0,4)])""")
            if violations:
                errors.append((name, violations))

    def modal(action):
        act(action)
        expect(loc('dialog')).to_be_visible()
        check(action)
        page.keyboard.press('Escape')
        expect(loc('dialog')).to_be_hidden()

    try:
        page.goto(origin + '?intro')
        expect(loc('#welcome')).to_be_visible()
        check('welcome')
        act('enter')
        check('archive')
        modal('findYears')
        page.goto(origin + '?year=2026&a=Siena&b=Howard')
        loc('.roundPick').first.wait_for()
        check('rounds')
        modal('pick0')
        act('fold')
        check('leaders')
        page.goto(origin + PATH)
        expect(loc('.forecastWinner')).to_contain_text('Iowa State')
        expect(loc('.forecastPct b')).to_have_text('52.1%')
        check('forecast')
        for action in ['bracket', 'math', 'guide', 'share']:
            modal(action)
        act('try')
        check('preview')
        act('apply')
        expect(loc('.status')).to_contain_text('You picked Virginia')
        act('save')
        modal('saved')
        act('undo')
        expect(loc('.status')).to_have_count(0)
        act('explain0')
        check('detail')
        act('scorecard')
        expect(loc('.scTable').first).to_be_visible()
        check('scorecard')
        modal('glossary')
        for tab in ['Profiles', 'Résumé', 'Style']:
            loc('.scSections button').filter(has_text=tab).click()
            check(tab)
        page.goto(origin + 'matchup.html?year=2023&a=Purdue&b=Fairleigh%20Dickinson&round=R64')
        expect(loc('.forecastWinner')).to_contain_text('Purdue')
        check('long-name')
        modal('upset')
        assert not errors, (width, theme, errors)
        return shots
    finally:
        context.close()


def check_team_names(browser, origin):
    """Catch broken words even when the board and page report no overflow."""
    context = browser.new_context(viewport={'width': 393, 'height': 852}, reduced_motion='reduce',
                                  service_workers='block')
    context.route('**/*', lambda r: r.continue_() if r.request.url.startswith(origin) else r.abort())
    context.add_init_script("localStorage.setItem('mi.quickGuide', 'done')")
    page = context.new_page()
    try:
        page.goto(origin + 'matchup.html?year=2014&a=Creighton&b=Louisiana&round=R64')
        expect(page.locator('.team.b .school')).to_have_text('Louisiana', ignore_case=True)
        expect(page.locator('.team.b .score strong')).to_have_text('−150.2')
        expect(page.locator('.forecastReason strong')).to_have_text('Modest Tilt.')
        expect(page.locator('.forecastPct b')).to_have_text('83.2%')
        page.evaluate('document.fonts.ready')
        inspect = r"""async () => {
          await new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)));
          const range = document.createRange();
          const problems = [];
          for (const name of document.querySelectorAll('.arena .school, .forecastWinner b')) {
            const text = name.firstChild;
            for (const word of text.data.matchAll(/[^\s-]+/g)) {
              range.setStart(text, word.index);
              range.setEnd(text, word.index + word[0].length);
              const lines = range.getClientRects();
              const box = name.getBoundingClientRect();
              if (lines.length !== 1 || lines[0].left < box.left - 1 || lines[0].right > box.right + 1) {
                problems.push([name.textContent, word[0], name.closest('button').className,
                               getComputedStyle(name).fontSize, box.width, [...lines].map(r => r.width)]);
                break;
              }
            }
          }
          return problems;
        }"""
        # Test real navigation and resizes before changing the fixture.
        for width in (393, 720, 375, 390):
            page.set_viewport_size({'width': width, 'height': 852})
            assert not (issues := page.evaluate(inspect)), (width, issues)
            if width == 720:
                assert page.locator('.team.b .school').evaluate('el => !el.style.fontSize')

        # Stress each published name beside the same wide score, on both sides
        # and in the winner cell. These combinations are layout fixtures only.
        fields = json.loads((ROOT / 'courtside/fields.json').read_text())
        names = sorted({row[0] for season in fields.values() for row in season})
        page.evaluate("""names => {
          const board = document.querySelector('.board');
          const cards = names.map(name => {
            const card = board.cloneNode(true);
            for (const team of card.querySelectorAll('.team')) {
              team.classList.toggle('long', name.length > 9);
              team.querySelector('.school').textContent = name;
              team.querySelector('.score strong').textContent = '−150.2';
            }
            card.querySelector('.forecastWinner b').textContent = name;
            return card;
          });
          document.querySelector('main').replaceChildren(...cards);
        }""", names)
        for width in (280, 320, 371, 393, 412, 768, 901, 1440):
            page.set_viewport_size({'width': width, 'height': 852})
            issues = page.evaluate(inspect)
            assert not issues, (width, issues[:10])
        print(len(names), 'schools fit both team rows and the MI pick across eight widths')
        page.set_viewport_size({'width': 320, 'height': 640})
        page.goto(origin + 'index.html?year=2023&a=Purdue&b=Fairleigh%20Dickinson&round=R64')
        expect(page.locator('.draftTeam .school')).to_have_count(2)
        page.evaluate('document.fonts.ready')
        assert not (issues := page.evaluate(inspect)), issues
    finally:
        context.close()


def check_style_colors(browser, origin):
    """Verify actual legend swatches and bar fills after swapping teams and changing themes."""
    context = browser.new_context(viewport={'width': 393, 'height': 852}, reduced_motion='reduce',
                                  service_workers='block')
    context.route('**/*', lambda r: r.continue_() if r.request.url.startswith(origin) else r.abort())
    context.add_init_script("localStorage.setItem('mi.quickGuide', 'done')")
    page = context.new_page()
    page.set_default_timeout(10000)

    def colors():
        expect(page.locator('.diagrow')).to_have_count(5)
        return page.locator('.diag').evaluate("""diag => {
          const [a,b] = diag.querySelectorAll('.diaghead b');
          const left = getComputedStyle(a, '::before').backgroundColor;
          const right = getComputedStyle(b, '::after').backgroundColor;
          if (left === right) throw Error('Identical legend colors');
          for (const row of diag.querySelectorAll('.diagrow')) {
            const owner = row.querySelector('.diagside').textContent;
            for (const [side,team,color] of [['left',a,left], ['right',b,right]]) {
              const bar = row.querySelector('.bar.' + side);
              if (getComputedStyle(bar).backgroundColor !== color ||
                  (bar.getBoundingClientRect().width > 0) !== (owner === team.textContent))
                throw Error('Bar does not match ' + team.textContent);
            }
          }
          return {[a.textContent]: left, [b.textContent]: right};
        }""")

    try:
        url = origin + 'matchup.html?year=2026&round=R64&'
        page.goto(url + 'a=BYU&b=Texas')
        expect(page.locator('.forecastPct b')).to_have_text('65.1%')
        dark = colors()
        theme = page.locator('[data-act="theme"]')
        theme.press('Enter')
        expect(theme).to_be_focused()
        light = colors()
        assert light != dark
        page.goto(url + 'a=Texas&b=BYU')
        expect(page.locator('.forecastPct b')).to_have_text('65.1%')
        assert colors() == light
        theme.press('Enter')
        assert colors() == dark
        page.set_viewport_size({'width': 1440, 'height': 900})
        # Team backgrounds keep their original ink, independent of the bar colors.
        inks = page.locator('.arena .team').evaluate_all(
            "rows => rows.map(row => row.style.getPropertyValue('--ink').trim())")
        page.locator('.scorecardTool').click()
        expect(page.locator('.scSide')).to_have_count(2)
        assert inks == page.locator('.scSide').evaluate_all(
            "rows => rows.map(row => row.style.getPropertyValue('--club').trim())")
        page.locator('.scSections button').filter(has_text='Style').click()
        assert colors() == dark
        theme.press('Enter')
        assert colors() == light
        print('BYU and Texas colors matched every style advantage in both themes and team orders')
    finally:
        context.close()


def equivalent(before, after):
    """Allow only sparse, near-identical rasterization of translucent edges."""
    from io import BytesIO
    from PIL import Image, ImageChops

    left = Image.open(BytesIO(before)).convert('RGB')
    right = Image.open(BytesIO(after)).convert('RGB')
    if left.size != right.size:
        return False
    red, green, blue = ImageChops.difference(left, right).split()
    delta = ImageChops.lighter(red, ImageChops.lighter(green, blue))
    changed = sum(delta.histogram()[1:])
    return delta.getextrema()[1] <= 8 and changed <= left.width * left.height * 0.0005


def run(browser, args):
    # Compare the builds on the same host with the same fonts and browser version.
    axe = (ROOT / 'node_modules/axe-core/axe.min.js').read_text() if args.axe else None
    sizes = [(390, 844), (1440, 900)]
    if args.wide:
        sizes += [(320, 568), (768, 1024), (844, 390)]
    failures, count, raster = [], 0, 0
    with serve(ROOT) as origin:
        if not args.axe and not args.compare:
            check_team_names(browser, origin)
            check_style_colors(browser, origin)
        for width, height in sizes:
            for theme in ['dark', 'light']:
                label = f'{args.browser}-{width}-{theme}'
                if args.compare:
                    with serve(args.compare.resolve()) as base:
                        expected = walkthrough(browser, base, width, height, theme, True, None, reference=True)
                actual = walkthrough(browser, origin, width, height, theme, bool(args.compare), axe)
                if args.compare:
                    for state, image in actual.items():
                        if image == expected[state]:
                            continue
                        if equivalent(expected[state], image):
                            raster += 1
                            continue
                        directory = ROOT / 'test-results' / label
                        directory.mkdir(parents=True, exist_ok=True)
                        (directory / f'{state}-before.png').write_bytes(expected[state])
                        (directory / f'{state}-after.png').write_bytes(image)
                        failures.append(f'{label}/{state}')
                count += len(actual)
                print(label, len(actual), 'states', flush=True)
    if args.compare:
        print(f'{count - len(failures) - raster} identical, {raster} within raster tolerance')
    assert not failures, ('Changed captures in test-results', failures)
    print(f'{count} states passed')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--browser', choices=['chromium', 'webkit', 'firefox'], default='chromium')
    parser.add_argument('--axe', action='store_true', help='Run axe-core on the candidate in each state')
    parser.add_argument('--wide', action='store_true', help='Include narrow, tablet and landscape sizes')
    parser.add_argument('--compare', type=Path, help='Directory with a known-good checkout')
    args = parser.parse_args()
    with sync_playwright() as pw:
        path = os.getenv('CHROMIUM_PATH') if args.browser == 'chromium' else None
        # Partial tile redraws can give the same inline SVG different edge
        # colors. Use consistent software rendering only for Chromium diffs.
        flags = []
        if args.compare and args.browser == 'chromium':
            flags = ['--disable-gpu', '--disable-partial-raster', '--force-color-profile=srgb',
                     '--disable-skia-runtime-opts']
        browser = getattr(pw, args.browser).launch(executable_path=path, args=flags)
        try:
            run(browser, args)
        finally:
            browser.close()
