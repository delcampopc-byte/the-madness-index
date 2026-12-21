import { gzipSync } from 'node:zlib';
import {
  mkdirSync,
  writeFileSync,
  readFileSync,
  existsSync,
  renameSync,
  mkdtempSync,
  rmSync,
} from 'node:fs';
import { join, resolve, dirname } from 'node:path';
import assert from 'node:assert/strict';
import {
  read,
  hash,
  seasons,
  pins,
  openField,
  replay,
  audit,
  models,
  experiment,
  names,
} from './replay.mjs';

const [dest, config, ...other] = process.argv.slice(2);
assert(dest && !other.length, 'Usage: node research/run.mjs NEW_DIRECTORY [experiment.json]');
const out = resolve(dest);
assert(!existsSync(out), 'Choose a fresh output directory. Existing runs are never replaced.');
assert.equal(hash(read('seasons.json')), pins.results, 'Check outcome file');
const registry = { ...models };
if (config) registry.custom = experiment(JSON.parse(readFileSync(config, 'utf8')));
const codeHash = hash(
  ['engine.mjs', 'replay.mjs', 'run.mjs', 'view.html', 'app.js', 'style.css', 'pins.json']
    .map(read)
    .join('\0'),
);
const runId = 'MI1-' + hash(JSON.stringify({ codeHash, registry })).slice(0, 16);
const manifest = {
  schema: 1,
  runId,
  codeHash,
  control: pins.control,
  files: pins.files,
  results: pins.results,
  generated: new Date().toISOString(),
  node: process.version,
  registry,
  channels: names,
  orderAudit: {},
  seasons: {},
};
const records = [],
  inputs = {};
for (const year of [2011, 2012, 2013, ...Object.keys(seasons).map(Number)]) {
  const e = openField(year);
  manifest.orderAudit[year] = audit(e);
  if (!seasons[year]) continue;
  const { regions, source, cutoff } = seasons[year];
  manifest.seasons[year] = {
    regions,
    source,
    cutoff,
    datasetHash: e.datasetHash,
    resume: year < 2020 ? 'legacy' : 'quadrant',
  };
  inputs[year] = e.raw;
  const rows = replay(year, e, registry);
  records.push(...rows);
  console.log(year, 'matched', rows.filter((x) => x.obs.win).length / 2, 'graded slots in each mode');
}
const summary = [];
for (const year of [...Object.keys(seasons).map(Number), 'All'])
  for (const mode of ['actual', 'locked']) {
    const games = records.filter(
      (r) => r.mode === mode && (year === 'All' || year === r.year) && r.obs.win,
    );
    for (const model of Object.keys(registry)) {
      const rows = games.filter((r) => r.picks[model].correct !== null);
      const sum = (fn) => rows.reduce((s, r) => s + Number(fn(r.picks[model], r)), 0);
      const up = rows.filter(
        (r) => r.obs.sa !== r.obs.sb && r.obs.win === (r.obs.sa > r.obs.sb ? r.obs.a : r.obs.b),
      );
      summary.push({
        year,
        mode,
        model,
        graded: rows.length,
        hits: sum((p) => p.correct),
        openers: sum((p, r) => r.weight === 1 && p.correct),
        points: mode === 'locked' ? sum((p) => p.points) : null,
        exact: sum((p) => p.exact),
        eliminated: sum((p) => p.eliminated),
        champions: sum((p, r) => r.weight === 32 && p.correct),
        corrections: sum((p, r) => p.correct > r.picks.control.correct),
        newErrors: sum((p, r) => p.correct < r.picks.control.correct),
        upsetCalls: sum((p) => p.upset),
        upsetHits: sum((p) => p.upset && p.correct),
        actualUpsets: up.length,
        captured: up.filter((r) => r.picks[model].correct).length,
      });
    }
  }
const totals = summary.filter((s) => s.year === 'All');
console.table(totals);
assert.deepEqual(
  totals
    .filter((s) => s.mode === 'locked')
    .slice(0, 5)
    .map((s) => [s.hits, s.points, s.openers]),
  [
    [397, 782, 248],
    [419, 842, 256],
    [397, 782, 248],
    [413, 783, 261],
    [480, 1037, 277],
  ],
);
assert.deepEqual(
  totals
    .filter((s) => s.mode === 'actual')
    .slice(0, 5)
    .map((s) => [s.hits, s.graded]),
  [
    [485, 755],
    [493, 755],
    [485, 755],
    [491, 755],
    [531, 744],
  ],
);
const checks = Object.values(manifest.orderAudit);
assert.deepEqual(
  ['pairs', 'flips', 'changed'].map((k) => checks.reduce((s, o) => s + o[k], 0)),
  [30240, 15, 1772],
);
function* ledger() {
  for (const r of records) {
    const { picks, ...slot } = r;
    for (const [model, prediction] of Object.entries(picks)) {
      yield JSON.stringify({ runId, model, ...manifest.seasons[r.year], ...slot, ...prediction });
    }
  }
}
const data = gzipSync(JSON.stringify({ manifest, records })).toString('base64');
const html = read('view.html')
  .replace('/*STYLE*/', () => read('style.css'))
  .replace('/*APP*/', () => read('app.js'))
  .replace('__DATA__', () => data);
mkdirSync(dirname(out), { recursive: true });
const stage = mkdtempSync(out + '.tmp-');
try {
  const save = (f, v) => writeFileSync(join(stage, f), v);
  save('manifest.json', JSON.stringify(manifest, null, 2));
  save('inputs.json', JSON.stringify(inputs));
  save('games.ndjson', [...ledger()].join('\n') + '\n');
  save(
    'summary.csv',
    [Object.keys(summary[0]), ...summary.map(Object.values)].map((a) => a.join(',')).join('\n') + '\n',
  );
  save('MI-Research-Lab.html', html);
  assert(!existsSync(out));
  renameSync(stage, out);
} finally {
  rmSync(stage, { recursive: true, force: true });
}
console.log(runId, out);
