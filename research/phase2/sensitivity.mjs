import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import assert from 'node:assert/strict';
import { pins } from '../replay.mjs';
const [lab, dir] = process.argv.slice(2);
const manifest = JSON.parse(readFileSync(join(lab, 'manifest.json')));
assert.deepEqual(manifest.files, pins.files);
assert.equal(manifest.results, pins.results);
const skip = [2018, 2023, 2024, 2025];
const rows = readFileSync(join(lab, 'games.ndjson'), 'utf8')
  .trim()
  .split('\n')
  .map((s) => JSON.parse(s))
  .filter((g) => g.obs.win);
const result = [];
for (const [group, keep] of [
  ['All', () => true],
  ['Set aside', (g) => skip.includes(g.year)],
  ['Remaining', (g) => !skip.includes(g.year)],
]) {
  for (const model of ['control', 'patch', 'baseline', 'seed']) {
    const a = rows.filter(
      (r) => r.model === model && r.mode === 'actual' && keep(r) && r.correct !== null,
    );
    const l = rows.filter((r) => r.model === model && r.mode === 'locked' && keep(r));
    const hits = (games) => games.filter((r) => r.correct).length;
    const first = l.filter((r) => r.round === 'R64');
    result.push({
      group,
      model,
      actualHits: hits(a),
      actualGames: a.length,
      openingHits: hits(first),
      openingGames: first.length,
      lockedHits: hits(l),
      lockedSlots: l.length,
      points: l.reduce((s, r) => s + r.points, 0),
      available: l.reduce((s, r) => s + r.weight, 0),
    });
  }
}
assert.deepEqual(
  result.slice(-4).map((r) => [r.lockedHits, r.points]),
  [
    [257, 473],
    [271, 517],
    [273, 522],
    [321, 679],
  ],
);
writeFileSync(
  join(dir, 'season-sensitivity.csv'),
  [Object.keys(result[0]), ...result.map(Object.values)].map((a) => a.join(',')).join('\n') + '\n',
  { flag: 'wx' },
);
