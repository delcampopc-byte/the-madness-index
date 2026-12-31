import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import vm from 'node:vm';
import { field, read, root } from '../scripts/official-field.mjs';

const pages = ['index.html', 'matchup.html', 'detail.html', 'scorecard.html'].map(read);

test('the engine loads and scores a field without browser or storage globals', () => {
  const { app, teams } = field(2026);
  for (const key of ['document', 'window', 'fetch', 'localStorage', 'navigator']) {
    assert.equal(key in app, false);
  }
  assert.equal(app.miGetCurrentDatasetMeta().season, 2026);
  const game = app.miEvaluatePair({ ...teams[0] }, { ...teams[1] }, 'Champ');
  assert.ok(Number.isFinite(game.final_delta));
  assert.equal(game.scoring.probabilityA + game.scoring.probabilityB, 1);
  assert.doesNotMatch(
    read('madness_index.js'),
    /\b(?:window|document|localStorage|sessionStorage|navigator|fetch)\b/
  );
});

test('each active module is referenced, ordered once and cached by the app', () => {
  const assets = new Set();
  for (const page of pages) {
    const paths = [...page.matchAll(/(?:href|src)="([^"?]+)\?v=\d+"/g)]
      .map((match) => match[1])
      .filter((path) => /\.(?:js|css)$/.test(path));
    assert.equal(paths.length, new Set(paths).size);
    paths.forEach((path) => assets.add(path));
    if (!paths.includes('courtside/app.js')) continue;
    const before = (a, b) =>
      assert.ok(paths.includes(a) && paths.indexOf(a) < paths.indexOf(b), a + ' before ' + b);
    before('madness_index.js', 'courtside/field.js');
    before('courtside/branding.js', 'courtside/field.js');
    before('courtside/format.js', 'courtside/history.js');
    before('courtside/field.js', 'courtside/app.js');
    before('courtside/model.js', 'courtside/app.js');
    before('courtside/controls.css', 'courtside/touch.css');
    // Deferred scripts execute in document order after the synchronous theme setup.
    const scripts = paths.filter((path) => path.endsWith('.js'));
    const deferred = [...page.matchAll(/<script src="([^"?]+)\?v=\d+" defer>/g)].map((m) => m[1]);
    assert.deepEqual(deferred, scripts.filter((path) => !/\/(entry|theme)\.js$/.test(path)));
    assert.equal(deferred.at(-1), 'courtside/app.js');
  }
  for (const file of readdirSync(new URL('courtside/', root))) {
    if (/\.(?:js|css)$/.test(file)) assert.ok(assets.has('courtside/' + file), 'Unused module ' + file);
  }
  assert.doesNotMatch(read('service-worker.js'), /tests\/|docs\//);
});

test('entry points only execute local external scripts and restrict artwork sources', () => {
  for (const page of pages) {
    const policy = page.match(/http-equiv="Content-Security-Policy" content="([^"]+)"/)?.[1];
    assert.ok(policy && page.indexOf(policy) < page.indexOf('<script'));
    const rules = policy.split(';').map((rule) => rule.trim());
    for (const rule of [
      "default-src 'self'",
      "script-src 'self'",
      "object-src 'none'",
      "base-uri 'none'",
      "img-src 'self' data: https://a.espncdn.com",
    ]) {
      assert.ok(rules.includes(rule), rule);
    }
    assert.doesNotMatch(page, /<script(?! src="[\w./-]+\?v=\d+"(?: defer)?><\/script>)|\son\w+=/i);
  }
});

test('matchup logs preserve older storage formats and tolerate missing or invalid data', () => {
  let value;
  const ctx = vm.createContext({ localStorage: { getItem: () => value } });
  vm.runInContext(read('courtside/history.js'), ctx);
  const entry = { teamA: 'Duke', teamB: 'Siena', ts: 1 };
  for (const saved of [entry, { id: entry }, [null, entry, {}, 42]]) {
    value = JSON.stringify(saved);
    assert.deepEqual(structuredClone(ctx.miLoadLog()), [entry]);
  }
  for (value of [undefined, 'null', '{', '[]', '42']) assert.equal(ctx.miLoadLog().length, 0);
  ctx.localStorage.getItem = () => {
    throw new Error('Storage disabled');
  };
  assert.equal(ctx.miLoadLog().length, 0);
});
