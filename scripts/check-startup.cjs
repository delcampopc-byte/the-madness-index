// Run from the repository root with Node 20+. The browser test covers real selectors and effects.
const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const fs = require('node:fs');
const vm = require('node:vm');
const read = (p) => fs.readFileSync(p, 'utf8');
const home = read('index.html'),
  match = read('matchup.html');
const bookmarks = [read('detail.html'), read('scorecard.html')];
const about = read('about.html');
const engine = read('madness_index.js');
const build = engine.match(/const MI_BUILD = '(\d+)'/)[1];
const manifest = JSON.parse(read('manifest.json'));
// Existing installations use start_url as their app ID. Never change the ID
// to force an icon refresh. Change the icon URL when its bytes change.
assert.equal(manifest.id ?? manifest.start_url, './index.html');
assert.equal(manifest.scope, './');
for (const size of [192, 512]) {
  const icon = manifest.icons.find((i) => i.sizes === size + 'x' + size);
  assert.ok(icon, 'Missing ' + size + 'px app icon');
  const [path, revision] = icon.src.split('?');
  const png = fs.readFileSync(path);
  assert.equal(icon.type, 'image/png');
  assert.equal(png.readUInt32BE(0), 0x89504e47);
  assert.equal(png.readUInt32BE(16), size);
  assert.equal(png.readUInt32BE(20), size);
  const expected = createHash('sha256').update(png).digest('hex').slice(0, 12);
  assert.equal(
    revision,
    'rev=' + expected,
    'Update the icon revision in the manifest, worker and touch links'
  );
}
const touch = manifest.icons.find((i) => i.sizes === '192x192').src;
for (const id of ['welcome', 'enter', 'main', 'modal']) assert.ok(home.includes('id="' + id + '"'), id);
assert.ok(home.includes('data-home') && home.includes('courtside/home.js?v=' + build));
for (const page of bookmarks) {
  assert.ok(!/styles2\.css|mobile\.css|preMatchupHub|madness_index\.js|miEvidenceToggle/.test(page));
  assert.ok(page.includes('courtside/bookmark.js?v=' + build));
  const code = read('courtside/bookmark.js');
  for (const [search, hash, expected] of [
    ['', '', 'index.html'],
    ['?year=2025&view=scorecard', '', 'index.html?year=2025'],
    ['?year=2026&run=1', '#mi=test', 'matchup.html?year=2026&view=scorecard#mi=test'],
    [
      '?year=2026&a=Gonzaga&b=Duke&round=Champ',
      '',
      'matchup.html?year=2026&a=Gonzaga&b=Duke&round=Champ&view=scorecard',
    ],
  ]) {
    let to = null;
    vm.runInNewContext(code, {
      URLSearchParams,
      location: { search, hash, replace: (value) => (to = value) },
    });
    assert.equal(to, expected);
  }
}
for (const asset of ['scorecard.css', 'scorecard.js'])
  assert.ok(match.includes('courtside/' + asset + '?v=' + build));
assert.ok(home.includes('data-courtside'));
assert.ok(match.includes('data-courtside'));
for (const page of [home, match]) {
  assert.ok(page.includes('courtside/tips.css?v=' + build));
  const script = page.indexOf('courtside/tips.js?v=' + build);
  assert.ok(script >= 0 && script < page.indexOf('courtside/app.js?v=' + build));
}
for (const page of [home, match]) {
  assert.ok(page.includes('rel="manifest" href="manifest.json"'));
  assert.ok(page.includes('rel="icon" type="image/svg+xml" href="assets/img/logos/favicon.svg"'));
  assert.ok(page.includes('rel="apple-touch-icon" sizes="192x192" href="' + touch + '"'));
  assert.ok(page.includes('madness_index.js?v=' + build));
  for (const [, path, version] of page.matchAll(/(?:src|href)="([\w./-]+)\?v=(\d+)"/g)) {
    assert.equal(version, build, path);
    assert.ok(fs.existsSync(path), path);
  }
}
assert.ok(home.includes('courtside/entry.js?v=' + build));
const redirect = read('courtside/entry.js');
for (const [search, hash, expected] of [
  ['', '', null],
  ['?year=2026', '', null],
  ['?resume=1', '', null],
  ['?view=scorecard&year=2025', '#mi=test', 'matchup.html?view=scorecard&year=2025#mi=test'],
  ['?year=2025', '#mi=test', 'matchup.html?year=2025#mi=test'],
]) {
  let to = null;
  vm.runInNewContext(redirect, {
    window: { addEventListener() {} },
    document: { documentElement: { dataset: {} } },
    URLSearchParams,
    location: { search, hash, replace: (value) => (to = value) },
  });
  assert.equal(to, expected);
}

async function checkOffline() {
  const events = {},
    scope = 'https://example.com/test/',
    shell = new Set(),
    removed = [];
  const cache = {
    addAll: async (requests) => {
      for (const req of requests) {
        const path = new URL(req.url).pathname.slice('/test/'.length);
        assert.ok(fs.existsSync(path), path);
        shell.add(req.url);
      }
    },
    match: async (key) => (shell.has(key.url || key) ? key.url || key : undefined),
  };
  vm.runInNewContext(read('service-worker.js'), {
    URL,
    Request,
    AbortController,
    setTimeout,
    clearTimeout,
    Response,
    fetch: async () => {
      throw Error('offline');
    },
    caches: {
      open: async (key) => {
        assert.equal(key, 'mi-cache-' + build);
        return cache;
      },
      match: async (url, { cacheName }) => {
        assert.equal(cacheName, 'mi-cache-' + build);
        assert.equal(url, scope + 'courtside/fields.json?v=' + build);
        assert.ok(shell.has(url));
        return new Response(read('courtside/fields.json'));
      },
      keys: async () => ['other', 'mi-cache-51', 'mi-cache-' + build],
      delete: async (k) => removed.push(k),
    },
    self: {
      registration: { scope },
      addEventListener: (event, fn) => (events[event] = fn),
      skipWaiting() {},
      clients: { claim() {} },
    },
  });
  for (const key of ['install', 'activate']) {
    let done;
    events[key]({ waitUntil: (p) => (done = p) });
    await done;
  }
  assert.deepEqual(removed, ['mi-cache-51']);
  assert.ok(![...shell].some((url) => url.includes('madness-index-home-logo.png')));
  for (const file of ['styles2.css', 'mobile.css', 'courtside/setup.css'])
    assert.ok(!shell.has(scope + file + '?v=' + build));
  for (const path of [
    'manifest.json',
    'manifest.json?v=55',
    'manifest.json?v=56',
    'assets/img/logos/favicon.svg',
    ...manifest.icons.map((i) => i.src),
  ]) {
    let response;
    events.fetch({ request: new Request(scope + path), respondWith: (p) => (response = p) });
    assert.equal(await response, scope + (path.startsWith('manifest.json') ? 'manifest.json' : path));
  }
  for (const page of ['', 'index.html', 'scorecard.html', 'matchup.html', 'detail.html', 'about.html']) {
    let output;
    events.fetch({
      request: { url: scope + page + '?year=2025', method: 'GET', mode: 'navigate' },
      respondWith: (p) => (output = p),
    });
    assert.equal(await output, scope + (page || 'index.html'));
  }
  for (const page of [home, match, about, ...bookmarks]) {
    for (const [, path] of page.matchAll(/(?:src|href)="([\w./-]+\?v=\d+)"/g))
      assert.ok(shell.has(scope + path), 'Not cached ' + path);
  }
  assert.ok(shell.has(scope + 'courtside/fields.json?v=' + build));
  for (const year of Object.keys(JSON.parse(read('courtside/fields.json')))) {
    assert.ok(shell.has(scope + 'data/csvs/mi_' + year + '_official.csv?v=' + build));
  }
  console.log('Startup, links, ' + shell.size + ' cached files, upgrade and offline routes passed.');
}
checkOffline().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
