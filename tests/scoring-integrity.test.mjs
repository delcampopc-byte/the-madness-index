// Test the live script on both sides of every official pairing, independently
// of the historical cleanup parity test. No outcomes are used here.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import vm from 'node:vm';

const root = new URL('../', import.meta.url);
const read = path => readFileSync(new URL(path, root), 'utf8');
const script = new vm.Script(read('madness_index.js'));
const noop = () => {};
function field(year) {
  const path = 'data/csvs/mi_' + year + '_official.csv';
  const menu = { value: path, selectedIndex: 0, options: [
    { textContent: String(year), getAttribute: () => path }
  ] };
  const document = {
    readyState: 'loading', addEventListener: noop,
    getElementById: id => id === 'datasetSelect' ? menu : null,
    querySelector: () => null, querySelectorAll: () => [],
    createElement: () => ({ set innerHTML(s) { this.value = s.replaceAll('&amp;', '&'); } })
  };
  const app = vm.createContext({ document, window: { addEventListener: noop },
    navigator: {}, csv: read(path) });
  script.runInContext(app);
  const teams = vm.runInContext(`
    const data = parseCSV(csv);
    buildTeamsFromCSV(data.headers, validateOfficialField(data.headers, data.rows).field);
    TEAM_LIST.map(name => TEAMS[name])
  `, app);
  return { app, teams };
}

function score(app, a, b) {
  const channels = app.computeInteractions(a, b);
  const left = app.computeFinalMI(a, channels.a);
  const right = app.computeFinalMI(b, channels.b);
  const delta = left - right;
  const gap = a.mi_base - b.mi_base;
  const shift = channels.a * a.resumeIntTrust - channels.b * b.resumeIntTrust;
  assert(Math.abs(delta - (gap + shift)) < 1e-9);
  return { left, right, delta, winner: delta > 0 ? a.name : delta < 0 ? b.name : null };
}

test('channel multipliers follow the advantaged team, including a neutral edge', () => {
  const { app, teams } = field(2026);
  for (const direction of [-1, 0, 1]) {
    const h = app.resolveInteractionChannel({
      key: 'turnover_pressure', a_on_b: direction, b_on_a: 0, gate: 1
    });
    assert.equal(h.winner, direction > 0 ? 'A' : direction < 0 ? 'B' : null);
    assert(h.aAdj === h.contribution * (direction < 0 ? 0.85 : 1));
    assert(h.bAdj === -h.contribution * (direction > 0 ? 0.85 : 1));
  }
  const a = teams[0];
  assert.equal(score(app, a, { ...a, name: 'Identical profile' }).winner, null);
});

test('allowing one SD more free throws increases the opposing raw foul edge by 0.40', () => {
  const { app, teams: [a, b] } = field(2026);
  const sd = vm.runInContext('FIELD_STATS.opp_ftr.sd', app);
  const worse = { ...b, opp_ftr: b.opp_ftr + sd };
  const edge = (x, y) => app.computeFoulPressure(x, y, 1).raw_edge;
  assert(Math.abs(edge(a, worse) - edge(a, b) - 0.40) < 1e-12);
  assert(Math.abs(edge(worse, a) - edge(b, a) + 0.40) < 1e-12);
});

test('a tougher schedule helps otherwise identical résumés in both eras', () => {
  for (const year of [2019, 2026]) {
    const { app, teams: [a, b] } = field(year);
    Object.assign(b, a, { name: b.name, sos: 300 });
    a.sos = 1;
    app.computeFieldStats();
    app.computeAllTeamLayers();
    assert(a.resumeIndex > b.resumeIndex);
  }
});

for (const file of readdirSync(new URL('data/csvs/', root))) {
  const year = /^mi_(\d{4})_official\.csv$/.exec(file)?.[1];
  if (!year) continue;
  test(year + ' swaps preserve team scores and winner', () => {
    const { app, teams } = field(Number(year));
    for (const [i, a] of teams.entries()) {
      for (const b of teams.slice(i + 1)) {
        const ab = score(app, a, b);
        const ba = score(app, b, a);
        const label = a.name + ' / ' + b.name;
        assert.equal(ab.left, ba.right, label);
        assert.equal(ab.right, ba.left, label);
        assert(ab.delta === -ba.delta, label);
        assert.equal(ab.winner, ba.winner, label);
      }
    }
  });
}

test('each field uses quadrant records for all three trust factors', () => {
  for (const file of readdirSync(new URL('data/csvs/', root))) {
    const year = /^mi_(\d{4})_official\.csv$/.exec(file)?.[1];
    if (!year) continue;
    const { app, teams } = field(year);
    for (const t of teams) {
      const d = t.resumeBreakdown;
      assert.equal(d.system, 'quadrant');
      assert.equal(d.qwvRaw, t.q1w + 0.60 * t.q2w);
      assert.equal(d.blr, -(0.45 * t.q3l + t.q4l));
      assert.equal(d.raw, 0.30 * d.zQwc + 0.20 * d.zQwvAdj + 0.25 * d.zBlr +
        0.15 * d.scheduleHardness + 0.10 * d.zWp);
      assert(Number.isFinite(t.resumeIndex));
      const tier = app.getResumeTierFromIndexV2(t.resumeIndex);
      assert.equal(t.resumeBaseTrust, app.getResumeBaseTrustFactorV2(tier));
      assert.equal(t.resumeIntTrust, app.getResumeInteractionFactorV2(tier));
      assert.equal(t.resumeConfidenceTrust, app.getResumeConfidenceFactorV2(tier));
    }
  }
});

test('the quadrant of a win matters with the same record and schedule in 2011', () => {
  const { app, teams: [a, b] } = field(2011);
  Object.assign(a, { q1w: 5, q1l: 2, q4w: 6, q4l: 1 });
  Object.assign(b, a, { name: b.name, q1w: 4, q1l: 3, q4w: 7, q4l: 0 });
  // Both teams have opponent mix and overall record identical.
  app.computeAllTeamLayers();
  assert(a.resumeBreakdown.qwc > b.resumeBreakdown.qwc);
  assert(a.resumeBreakdown.blr < b.resumeBreakdown.blr);
});
