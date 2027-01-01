import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
import { read, root } from '../scripts/official-field.mjs';

const domain = 'https://' + read('CNAME').trim() + '/';
const build = read('madness_index.js').match(/const MI_BUILD = '(\d+)'/)[1];
const shell = ['index.html', 'matchup.html', 'scorecard.html', 'detail.html', 'about.html'];

test('public routes have a consistent crawl policy, generic previews and versioned files', () => {
  const links = [...read('sitemap.xml').matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
  assert.deepEqual(links, [domain, domain + 'about.html']);
  assert.ok(read('robots.txt').includes('Sitemap: ' + domain + 'sitemap.xml'));
  for (const name of shell) {
    const html = read(name);
    const url = domain + (name === 'index.html' ? '' : name === 'about.html' ? name : 'matchup.html');
    const expected = links.includes(url) ? 'index,follow' : 'noindex,follow';
    assert.ok(html.includes('<meta name="robots" content="' + expected), name);
    assert.ok(html.includes('<link rel="canonical" href="' + url + '">'));
    assert.ok(html.includes('<meta property="og:url" content="' + url + '">'));
    assert.ok(html.includes('<meta name="referrer" content="no-referrer">'));
    for (const property of ['og:image', 'twitter:image']) {
      assert.ok(html.includes('"' + property + '" content="' + domain + 'assets/img/mi-preview.png">'));
    }
    for (const [, version] of html.matchAll(/\?v=(\d+)/g)) assert.equal(version, build);
  }
  const card = readFileSync(new URL('assets/img/mi-preview.png', root));
  assert.equal(card.readUInt32BE(0), 0x89504e47);
  assert.deepEqual([card.readUInt32BE(16), card.readUInt32BE(20)], [1200, 630]);
  assert.ok(card.length < 1000000);
});

function worker(status, cached = true) {
  const scope = domain + 'app/';
  const cache = {
    match: async (req) =>
      cached ? new Response((req.url || req).includes('csv') ? 'saved field' : 'saved page') : undefined,
  };
  const ctx = vm.createContext({
    URL,
    Response,
    Request,
    AbortController,
    setTimeout,
    clearTimeout,
    self: { registration: { scope }, addEventListener() {} },
    caches: { open: async () => cache },
    fetch: async (req, options) => {
      if (status === 'timeout') {
        assert.ok(options.signal.aborted);
        throw Error('timeout');
      }
      if (status === 'offline') throw Error('offline');
      return new Response('origin', { status });
    },
  });
  if (status === 'timeout')
    ctx.setTimeout = (fn, ms) => {
      assert.equal(ms, 10000);
      fn();
    };
  vm.runInContext(read('service-worker.js'), ctx);
  return (path, mode = 'navigate') => ctx.serve({ url: scope + path, mode });
}

test('outages use only matching cached pages and fields and never mask invalid requests', async () => {
  for (const status of [408, 429, 500, 502, 503, 504, 'offline', 'timeout', 200, 401, 403, 404, 410]) {
    const fallback = ['offline', 'timeout', 408, 429, 500, 502, 503, 504].includes(status);
    const fetch = worker(status);
    for (const name of [...shell, '']) {
      const res = await fetch(name + '?year=2026');
      assert.equal(res.status, fallback ? 200 : status);
      assert.equal(await res.text(), fallback ? 'saved page' : 'origin');
    }
    const csv = await fetch('data/csvs/mi_2026_official.csv?v=' + build, 'cors');
    assert.equal(csv.headers.get('X-MI-Offline'), fallback ? '1' : null);
    assert.equal(await csv.text(), fallback ? 'saved field' : 'origin');
  }
  assert.equal((await worker(503)('other/matchup.html')).status, 503);
  assert.equal((await worker(503, false)('index.html')).status, 503);
  assert.equal((await worker('offline', false)('index.html')).type, 'error');
});

test('reporting defaults to off, respects opt-out signals and never includes arbitrary data', () => {
  for (const [enabled, optIn, dnt, gpc] of [
    [false, false],
    [false, true],
    [true, false],
    [true, true, '1'],
    [true, true, '0', true],
    [true, true],
  ]) {
    const requests = [],
      handlers = {};
    const window = {
      addEventListener: (key, fn) => {
        handlers[key] = fn;
      },
    };
    const ctx = vm.createContext({
      window,
      URL,
      URLSearchParams,
      location: { search: '' },
      navigator: { doNotTrack: dnt, globalPrivacyControl: gpc },
      localStorage: { getItem: () => (optIn ? 'yes' : null) },
      document: {
        currentScript: { src: domain + 'courtside/monitor.js?v=' + build },
        documentElement: { hasAttribute: () => enabled },
        getElementById: () => null,
        addEventListener() {},
      },
      fetch: async (url, opts) => {
        requests.push([url, opts]);
        throw Error('unavailable');
      },
    });
    vm.runInContext(read('courtside/monitor.js'), ctx);
    window.miMonitor.record('forecast');
    window.miMonitor.record('forecast');
    window.miMonitor.record('secret');
    handlers.error({ target: window, message: 'secret' });
    handlers.unhandledrejection({ reason: 'secret' });
    const allowed = enabled && optIn && !gpc && dnt !== '1';
    assert.equal(requests.length, allowed ? 3 : 0);
    for (const [url, opts] of requests) {
      assert.equal(url, '/_mi/count');
      assert.equal(opts.credentials, 'omit');
      assert.equal(opts.referrerPolicy, 'no-referrer');
      assert.equal(opts.redirect, 'error');
      const body = JSON.parse(opts.body);
      assert.deepEqual(body, { build, event: body.event });
      assert.ok(['forecast', 'script_error', 'promise_error'].includes(body.event));
    }
  }
});

test('only a timely, confirmed Compare counts once per tab visit and unlisted campaigns stay private', () => {
  const requests = [];
  let now = 1;
  let state = null;
  const window = { addEventListener() {} };
  const ctx = vm.createContext({
    window,
    URL,
    URLSearchParams,
    navigator: {},
    Date: { now: () => now },
    location: { search: '?utm_campaign=private&name=private' },
    localStorage: { getItem: () => 'yes' },
    sessionStorage: {
      getItem: () => state,
      setItem: (_, data) => (state = data),
      removeItem: () => (state = null),
    },
    document: {
      currentScript: { src: domain + 'courtside/monitor.js?v=' + build },
      documentElement: { hasAttribute: () => true },
      getElementById: () => null,
      addEventListener() {},
    },
    fetch: async (_, opts) => {
      const data = JSON.parse(opts.body);
      if (data.campaign) requests.push(data);
    },
  });
  vm.runInContext(read('courtside/monitor.js'), ctx);
  const monitor = window.miMonitor;
  monitor.record('entry');
  monitor.completeComparison();
  monitor.beginComparison();
  now += 61000;
  monitor.completeComparison();
  monitor.record('bracket');
  monitor.record('share');
  assert.deepEqual(
    requests.map((r) => r.event),
    ['visit', 'tournament']
  );
  monitor.beginComparison();
  monitor.completeComparison();
  monitor.record('apply');
  monitor.record('save');
  monitor.record('scorecard');
  now += 1800000;
  monitor.record('entry');
  assert.deepEqual(
    requests.map((r) => r.event),
    ['visit', 'tournament', 'comparison', 'invest', 'explore', 'visit']
  );
  for (const data of requests) assert.deepEqual(data, { event: data.event, campaign: 'other', build });
  assert.ok(!state.includes('private'));
});
