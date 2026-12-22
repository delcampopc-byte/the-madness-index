// Run with Node 24 in a checkout containing the corrected main commit.
// This is an equivalence test for cleanup only. Intentional scoring changes
// should be evaluated separately, without updating the frozen comparator.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { resolve } from 'node:path';
import vm from 'node:vm';

const root = resolve(import.meta.dirname, '..');
const corrected = '3f2288c7a26131f5185977d457a0e6d92799829b';
const pinned = (path, revision = corrected) => execFileSync('git', ['show', revision + ':' + path], {
  cwd: root, encoding: 'utf8'
});
const original = pinned('madness_index.js');
// This historical test covers the cleanup through Build 46 only.
const candidate = pinned('madness_index.js', '50011d2100a7396c414e53125092d1b08e5c54e9');
const benchmarks = pinned('data/metadata/seed_displacement_benchmarks.json');
const noop = () => {};

function load(script, year, csv) {
  const file = 'data/csvs/mi_' + year + '_official.csv';
  const menu = {
    value: file, selectedIndex: 0,
    options: [{ textContent: String(year), getAttribute: () => file }]
  };
  const document = {
    readyState: 'loading', addEventListener: noop,
    getElementById: id => id === 'datasetSelect' ? menu : null,
    querySelector: () => null, querySelectorAll: () => [],
    createElement(tag) {
      assert.equal(tag, 'textarea');
      return { set innerHTML(s) { this.value = s.replaceAll('&amp;', '&'); } };
    }
  };
  const ctx = vm.createContext({
    document, window: { addEventListener: noop }, navigator: {},
    csv, benchmarks: JSON.parse(benchmarks)
  });
  vm.runInContext(script, ctx);
  const teams = vm.runInContext(`
    MI_SEED_DISPLACEMENT_BENCHMARKS = benchmarks;
    const data = parseCSV(csv);
    buildTeamsFromCSV(data.headers, data.rows);
    TEAM_LIST.map(name => TEAMS[name])
  `, ctx);
  assert.equal(new Set(teams.map(t => t.name)).size, 64);
  assert.equal(teams.length, 64);
  return {
    teams,
    leaders: ctx.miComputeFieldLeaders(),
    matchup(i, j) {
      const a = teams[i], b = teams[j];
      const interactions = ctx.computeInteractions(a, b);
      const scoreA = ctx.computeFinalMI(a, interactions.a);
      const scoreB = ctx.computeFinalMI(b, interactions.b);
      const delta = scoreA - scoreB;
      assert(Number.isFinite(delta));
      return {
        interactions, scoreA, scoreB, delta,
        pick: delta === 0 ? null : delta > 0 ? a.name : b.name,
        volatility: ctx.computeMatchupVolatility(a, b)
      };
    }
  };
}

// Cloning removes realm-specific prototypes without rounding numeric values.
function same(before, after, label) {
  assert.deepStrictEqual(structuredClone(after), structuredClone(before), label);
}

let count = 0;
for (let year = 2011; year <= 2026; year++) {
  if (year === 2020) continue;
  const csv = pinned('data/csvs/mi_' + year + '_official.csv');
  const before = load(original, year, csv);
  const after = load(candidate, year, csv);
  same(before.teams, after.teams, year + ' field');
  same(before.leaders, after.leaders, year + ' leaders');
  for (const [i, a] of before.teams.entries()) {
    for (const [j, b] of before.teams.entries()) {
      if (i === j) continue;
      same(before.matchup(i, j), after.matchup(i, j), year + ' ' + a.name + ' vs ' + b.name);
      count++;
    }
  }
}
assert.equal(count, 60480);
console.log('All 15 fields and', count, 'ordered matchups match corrected main 3f2288c.');
