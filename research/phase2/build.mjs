import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';
import { read, hash } from '../replay.mjs';
import assert from 'node:assert/strict';
const dir = process.argv[2];
const data = JSON.parse(readFileSync(join(dir, 'audit.json')));
const sourceFiles = [
  'phase2/checks.mjs',
  'phase2/audit.mjs',
  'phase2/evidence.json',
  'pins.json',
  'replay.mjs',
  'engine.mjs',
];
assert.equal(
  data.manifest.runId,
  'MI-AUDIT-' + hash(sourceFiles.map(read).join('\0')).slice(0, 16),
  'Regenerate the audit for this source version',
);
data.notes = JSON.parse(read('phase2/notes.json'));
const payload = gzipSync(JSON.stringify(data)).toString('base64');
const rows = readFileSync(join(dir, 'season-sensitivity.csv'), 'utf8')
  .trim()
  .split('\n')
  .slice(1)
  .map((r) => r.split(','));
const labels = { control: 'Build 45', patch: 'Build 46', baseline: 'Baseline MI', seed: 'Higher seed' };
const comparison = Object.entries(labels)
  .map(([model, label]) => {
    const cells = ['All', 'Remaining']
      .map((group) => {
        const row = rows.find((r) => r[0] === group && r[1] === model);
        const [hits, slots, points] = row.slice(6, 9).map(Number);
        assert([hits, slots, points].every(Number.isInteger));
        return `<td>${hits} / ${slots}</td><td><b>${points}</b></td>`;
      })
      .join('');
    return `<tr><td>${label}</td>${cells}</tr>`;
  })
  .join('');
const output = read('phase2/view.html')
  .replace('/*theme*/', () => read('style.css'))
  .replace('/*script*/', () => read('phase2/view.js'))
  .replace('_COMPARISON_', () => comparison)
  .replace('_BUNDLE_', () => payload);
writeFileSync(join(dir, 'MI-Phase-2-Audit.html'), output, { flag: 'wx' });
