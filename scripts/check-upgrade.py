"""Rehearse an in-place worker upgrade and rollback using a disposable copy."""
import argparse
import os
from pathlib import Path
import re
from shutil import copytree
import subprocess
import sys
from tempfile import TemporaryDirectory

from browser_server import QuietHandler, ROOT, serve
from playwright.sync_api import expect, sync_playwright


class Release(QuietHandler):
    active = ROOT

    def __init__(self, *args, directory=None, **kwargs):
        super().__init__(*args, directory=str(Release.active), **kwargs)


def build(folder):
    return int(re.search(r"const MI_BUILD = '(\d+)'", (folder / 'service-worker.js').read_text())[1])


def activate(page, folder):
    Release.active = folder
    page.evaluate("""async () => {
      const reg = await navigator.serviceWorker.ready;
      const wait = new Promise(resolve =>
        navigator.serviceWorker.addEventListener('controllerchange', resolve, {once:true}));
      await reg.update();
      const activated = async () => {
        await wait;
        // The controller may change before activate.waitUntil has finished cache cleanup.
        const worker = navigator.serviceWorker.controller;
        if (worker.state === 'activated') return;
        await new Promise(resolve => worker.addEventListener('statechange', () => {
          if (worker.state === 'activated') resolve();
        }));
      };
      await Promise.race([activated(), new Promise((_, reject) =>
        setTimeout(() => reject(Error('No replacement worker')), 15000))]);
    }""")
    names = page.evaluate('caches.keys()')
    assert [k for k in names if k.startswith('mi-cache-')] == ['mi-cache-' + str(build(folder))], names


def check(base, rollback):
    Release.active = base
    with serve(handler_type=Release) as origin, sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'))
        context = browser.new_context()
        context.route('**/*', lambda r: r.continue_() if r.request.url.startswith(origin) else r.abort())
        page = context.new_page()
        page.goto(origin + 'matchup.html?year=2026&a=Virginia&b=Iowa%20State&round=S16')
        for action in ('try', 'apply', 'save'):
            page.locator(f'[data-act={action}]:visible').first.click()
        shared = page.url
        page.evaluate("""async () => {
          await navigator.serviceWorker.ready;
          if (!navigator.serviceWorker.controller)
            await new Promise(resolve => navigator.serviceWorker.addEventListener(
              'controllerchange', resolve, {once:true}));
        }""")
        for folder in (ROOT, rollback):
            activate(page, folder)
            context.set_offline(True)
            page.close()
            page = context.new_page()
            page.goto(shared)
            expect(page.locator('.note')).to_contain_text('Offline copy')
            expect(page.locator('.status')).to_contain_text('You picked Virginia')
            expect(page.locator('.forecastPct b')).to_have_text('52.1%')
            assert page.evaluate('MI_BUILD') == str(build(folder))
            page.locator('nav [data-act="saved"]').click()
            expect(page.locator('dialog')).to_contain_text('Virginia')
            context.set_offline(False)
            print('Offline shared scenario and saved copy verified on build', build(folder))
        browser.close()


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('base', type=Path)
    args = parser.parse_args()
    base = args.base.resolve()
    if build(base) == build(ROOT):
        print('No cache version change to rehearse.')
        sys.exit(0)
    with TemporaryDirectory() as directory:
        rollback = Path(directory) / 'rollback'
        copytree(base, rollback)
        subprocess.run([sys.executable, ROOT / 'scripts/release.py', str(build(ROOT) + 1),
                        '--version', '0.0', '--note', 'Local rollback rehearsal'], cwd=rollback, check=True)
        check(base, rollback)
