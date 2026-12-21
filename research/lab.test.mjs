import test from 'node:test';
import assert from 'node:assert/strict';
import {
  advance,
  order,
  openField,
  replay,
  grade,
  models,
  experiment,
  predict,
  rounds,
} from './replay.mjs';

const e = openField(2026);
const rows = replay(2026, e);
const games = (mode) => rows.filter((r) => r.mode === mode);
test('2026 control, challenger and benchmarks', () => {
  for (const [key, actual, locked, points, champ] of [
    ['control', 47, 41, 72, 'Virginia'],
    ['patch', 47, 44, 97, 'Florida'],
    ['average', 47, 41, 72, 'Virginia'],
    ['baseline', 47, 41, 68, 'Duke'],
    ['seed', 46, 44, 100, 'Duke'],
  ]) {
    assert.equal(games('actual').filter((r) => r.picks[key].correct).length, actual);
    assert.equal(games('locked').filter((r) => r.picks[key].correct).length, locked);
    assert.equal(
      games('locked').reduce((s, r) => s + r.picks[key].points, 0),
      points,
    );
    assert.equal(games('locked').at(-1).picks[key].pick, champ);
  }
  for (const [i, mode] of ['actual', 'locked'].entries()) {
    const hits = rounds.map(
      (round) => games(mode).filter((r) => r.round === round && r.picks.control.correct).length,
    );
    assert.deepEqual(hits, i ? [26, 9, 5, 1, 0, 0] : [26, 9, 6, 3, 2, 1]);
  }
});
test('ties and bad input stop advancement without rounding', () => {
  assert.throws(() => advance('A', 'B', 0), /unresolved/);
  assert.throws(() => advance('A', 'B', NaN));
  assert.equal(advance('A', 'B', -1e-14), 'B');
  const regions = ['East', 'South', 'Midwest', 'West'];
  assert.throws(() => order(e.teams.slice(1), regions));
  const teams = structuredClone(e.teams);
  Object.assign(teams[0], { region: teams[1].region, seed: teams[1].seed });
  assert.throws(() => order(teams, regions));
  assert.deepEqual(order([...e.teams].reverse(), regions), order(e.teams, regions));
});
test('opponent-independent slot credit and no hypothetical margin', () => {
  const obs = { a: 'A', b: 'C', win: 'A', margin: 3 };
  const p = grade({ a: 'A', b: 'B', pick: 'A' }, obs, 'locked', 8);
  assert.equal(p.points, 8);
  assert.equal(p.margin, null);
  assert.equal(p.eliminated, false);
  assert.equal(grade({ a: 'A', b: 'B', pick: 'B' }, obs, 'locked', 8).eliminated, true);
});
test('2021 no-contest propagates the two paths independently', () => {
  const r = replay(2021, openField(2021));
  const g = (id, mode) => r.find((s) => s.id === '2021-' + id && s.mode === mode).picks.control;
  assert.equal(g('R64-7', 'locked').points, null);
  assert.equal(g('R32-4', 'locked').a, 'VCU');
  assert.equal(g('R32-4', 'actual').a, 'Oregon');
});
test('round does not affect Delta and trust-adjusted channels reconcile', () => {
  const raw = rounds.map((r) => e.score('Michigan', 'Virginia', r));
  for (const m of [models.control, models.patch, models.average]) {
    const ds = raw.map((r) => predict(r, m, 'locked'));
    for (const p of ds) {
      assert.equal(p.delta, ds[0].delta);
      assert(Math.abs(p.gap + p.channels.reduce((s, c) => s + c.applied, 0) - p.delta) < 1e-9);
    }
  }
});
test('known control order defect and mirrored correction', () => {
  const a = e.score('Nebraska', 'Idaho', 'R64'),
    b = e.score('Idaho', 'Nebraska', 'R64');
  assert.notEqual(a.MI_pick, b.MI_pick);
  for (const m of [models.patch, models.average]) {
    const x = predict(a, m, 'actual'),
      y = predict(b, m, 'actual');
    assert.equal(x.pick, y.pick);
    assert(Math.abs(x.delta + y.delta) < 1e-9);
  }
});
test('Virginia has four baseline reversals with perimeter as the largest favorable shift', () => {
  const path = games('locked')
    .map((r) => r.picks.control)
    .filter((p) => p.pick === 'Virginia' && p.reversal);
  assert.equal(path.length, 4);
  for (const p of path) {
    const shifts = p.channels.map((c) => c.applied * (p.a === 'Virginia' ? 1 : -1));
    assert.equal(Math.max(...shifts), shifts[4]);
  }
});
test('custom configuration validation and cap boundary', () => {
  const m = experiment({ ...models.control, name: 'Boundary test', cap: 0.9 });
  const r = e.score('Michigan', 'Virginia', 'E8');
  assert.equal(predict(r, m, 'locked').pick, 'Michigan');
  assert.throws(() => experiment({ ...m, weights: [] }));
  assert.throws(() => experiment({ ...m, slope: Infinity }));
  assert.throws(() => experiment({ ...m, rule: 'seed' }));
  assert.throws(() => experiment({ ...m, floor: -1 }));
});
