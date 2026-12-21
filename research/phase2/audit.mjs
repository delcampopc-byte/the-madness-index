import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { read, hash, seasons, pins, openField, replay } from '../replay.mjs';
import { inspect, tests, runTest, evidence, columns } from './checks.mjs';
const out = process.argv[2];
assert(out && !existsSync(out), 'Supply a new output folder');
assert.equal(hash(read('seasons.json')), pins.results);
const fields = [],
  summary = [],
  changes = [],
  ledger = [],
  teamChanges = [],
  reference = [];
const sum = (a, f) => a.reduce((s, r) => s + Number(f(r)), 0);
for (const year of [2011, 2012, 2013, ...Object.keys(seasons).map(Number)]) {
  const field = openField(year),
    audit = inspect(year, field);
  fields.push(audit);
  console.log(year, 'validated', audit.rows.length);
  if (!seasons[year]) continue;
  const games = replay(year, field);
  reference.push(...games);
  for (const [key, t] of Object.entries(tests)) {
    if (!t.years.includes(year)) continue;
    const result = runTest(year, key, games);
    const paired = result.teams.map((trial, i) => ({ test: key, year, trial, old: audit.rows[i] }));
    const baseChanges = paired.filter((p) => Math.abs(p.trial.base - p.old.base) > 1e-9).length;
    const tierChanges = paired.filter((p) => p.trial.tier !== p.old.tier).length;
    teamChanges.push(
      ...paired.map(({ test, year, trial, old }) => ({
        test,
        year,
        name: old.name,
        oldBase: old.base,
        newBase: trial.base,
        oldTier: old.tier,
        newTier: trial.tier,
        newInputs: trial.input,
      })),
    );
    ledger.push(...result.ledger);
    for (const model of ['control', 'patch', 'baseline']) {
      const rows = result.ledger.filter((g) => g.model === model && g.obs.win);
      const s = { test: key, year, model, trialHash: result.trialHash, baseChanges, tierChanges };
      for (const mode of ['locked', 'actual']) {
        const r = rows.filter((g) => g.mode === mode);
        const metrics = (p) => ({
          correct: sum(r, (x) => x[p].correct),
          open: sum(r, (x) => x.round === 'R64' && x[p].correct),
          points: mode === 'locked' ? sum(r, (x) => x[p].points) : null,
          champion: r.at(-1)[p].pick,
        });
        s[mode] = {
          n: r.length,
          old: metrics('old'),
          trial: metrics('trial'),
          changed: sum(r, (x) => x.old.pick !== x.trial.pick),
          corrected: sum(r, (x) => x.old.correct < x.trial.correct),
          misses: sum(r, (x) => x.old.correct > x.trial.correct),
          affected: sum(
            r,
            (x) =>
              x.old.a !== x.trial.a ||
              x.old.b !== x.trial.b ||
              Math.abs(x.old.delta - x.trial.delta) > 1e-9,
          ),
        };
        for (const g of r.filter((x) => x.old.pick !== x.trial.pick))
          changes.push({
            test: key,
            year,
            model,
            mode,
            id: g.id,
            round: g.round,
            region: g.region,
            oldA: g.old.a,
            oldB: g.old.b,
            newA: g.trial.a,
            newB: g.trial.b,
            oldPick: g.old.pick,
            newPick: g.trial.pick,
            oldDelta: g.old.delta,
            newDelta: g.trial.delta,
            winner: g.obs.win,
            netHits: g.trial.correct - g.old.correct,
            netPoints: mode === 'locked' ? g.trial.points - g.old.points : null,
          });
      }
      summary.push(s);
    }
  }
}
const runId =
  'MI-AUDIT-' +
  hash(
    [
      'phase2/checks.mjs',
      'phase2/audit.mjs',
      'phase2/evidence.json',
      'pins.json',
      'replay.mjs',
      'engine.mjs',
    ]
      .map(read)
      .join('\0'),
  ).slice(0, 16);
const manifest = {
  runId,
  generated: new Date().toISOString(),
  node: process.version,
  pins,
  evidence,
  tests,
  columns,
  summary,
  cutoff: null,
};
mkdirSync(out, { recursive: true });
function save(f, s) {
  writeFileSync(join(out, f), s);
}
function table(name, rows) {
  const encode = (v) => '"' + String(v ?? '').replaceAll('"', '""') + '"';
  save(
    name,
    [Object.keys(rows[0]), ...rows.map((r) => Object.values(r))]
      .map((row) => row.map(encode).join(','))
      .join('\r\n') + '\r\n',
  );
}
save('audit.json', JSON.stringify({ manifest, fields, changes }));
save('trials.ndjson', ledger.map((r) => JSON.stringify({ runId, ...r })).join('\n') + '\n');
save('team-trials.ndjson', teamChanges.map((r) => JSON.stringify({ runId, ...r })).join('\n') + '\n');
table('changes.csv', changes);
table(
  'team-checks.csv',
  fields.flatMap((f) =>
    f.rows.map((r) => ({
      year: f.year,
      team: r.name,
      region: r.region,
      seed: r.seed,
      flags: r.flags.join(' | '),
      wpSource: r.rawWinRate,
      entryWins: r.record?.wins,
      entryLosses: r.record?.losses,
      qW: r.qW,
      qL: r.qL,
      base: r.base,
      rebuilt: r.check.base,
      tier: r.tier,
      trust: r.trust,
      intTrust: r.intTrust,
      ...r.input,
    })),
  ),
);
table(
  'trials.csv',
  summary.flatMap((s) =>
    ['locked', 'actual'].map((mode) => ({
      test: s.test,
      year: s.year,
      model: s.model,
      mode,
      n: s[mode].n,
      baseChanges: s.baseChanges,
      tierChanges: s.tierChanges,
      affected: s[mode].affected,
      changed: s[mode].changed,
      corrected: s[mode].corrected,
      misses: s[mode].misses,
      oldCorrect: s[mode].old.correct,
      newCorrect: s[mode].trial.correct,
      oldOpen: s[mode].old.open,
      newOpen: s[mode].trial.open,
      oldPoints: s[mode].old.points,
      newPoints: s[mode].trial.points,
      oldFinal: s[mode].old.champion,
      newFinal: s[mode].trial.champion,
    })),
  ),
);
console.log(runId, changes.length, 'changed predictions');
