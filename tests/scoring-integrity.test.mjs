// Test the live script on both sides of every official pairing, independently
// of the historical cleanup parity test. No outcomes are used here.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import vm from 'node:vm';
import { field, read, root } from '../scripts/official-field.mjs';
import { seedHistory } from '../scripts/seed-history.mjs';
import Readout from '../courtside/language.js';


const benchmarks = JSON.parse(read('data/metadata/seed_displacement_benchmarks.json'));
const copy = JSON.parse(read('copy.json'));

// Independent signed-gap reference for the frozen 2011–2025 model.
function expectedDelta(a, b) {
  return 0.3505685639858073 * (b.seed - a.seed) / 5
    + 0.20946347345061975 * (a.mi_base - b.mi_base)
    + 0.3128080424890043 * (a.resumeIndex - b.resumeIndex);
}

test('only seed, baseline and continuous résumé can change the forecast', () => {
  const { app, teams: [a, b] } = field(2026);
  const reference = app.miEvaluatePair(a, b, 'R64');
  const forecast = x => [x.miA_raw, x.miB_raw, x.final_delta, x.predicted,
    x.scoring.probabilityA, x.scoring.probabilityB, x.volatility.score01, x.volatility.score100];
  assert.equal(Object.keys(reference.interactions.channels).length, 5);
  // Hold the three inputs fixed, then perturb each diagnostic separately.
  const original = app.computeInteractions;
  for (const key of Object.keys(reference.interactions.channels)) {
    app.computeInteractions = (left, right) => {
      const edges = original(left, right);
      edges.channels[key].aAdj += 100;
      edges.a += 100;
      return edges;
    };
    const changed = app.miEvaluatePair({ ...a }, { ...b }, 'R64');
    assert.notEqual(changed.int_diff, reference.int_diff);
    assert.deepEqual(forecast(changed), forecast(reference), key);
  }
  app.computeInteractions = original;
  const style = app.miEvaluatePair({ ...a, tempo: 120, epr: 0, scpg: 50, threepr: 1 }, b, 'R64');
  assert.notEqual(style.volatility.quarters.tempo.norm, reference.volatility.quarters.tempo.norm);
  assert.deepEqual(forecast(style), forecast(reference));
  assert.equal(app.computeFinalMI(a, -100), app.computeFinalMI(a, 100));
});

test('outcome uncertainty peaks at a tie and falls symmetrically to the floor', () => {
  const { app, teams: [a, b] } = field(2026);
  for (const [odds, expected] of [[1, 100], [3, 75], [9, 37], [1e6, 1]]) {
    const other = { ...a, name: b.name, mi_base: a.mi_base - Math.log(odds) / 0.20946347345061975 };
    for (const [l, r] of [[a, other], [other, a]]) {
      const match = app.miEvaluatePair(l, r, 'R64');
      assert.equal(match.volatility.score100, expected);
      assert.equal(app.computeMatchupVolatility(l, r).score100, expected);
      if (odds === 1) {
        assert.equal(match.predicted, 'Push');
        assert.equal(match.scoring.probabilityA, 0.5);
      }
    }
  }
});

test('channel multipliers follow the advantaged team, including a neutral edge', () => {
  const { app } = field(2026);
  for (const direction of [-1, 0, 1]) {
    const h = app.resolveInteractionChannel({
      key: 'turnover_pressure', a_on_b: direction, b_on_a: 0, gate: 1
    });
    assert.equal(h.winner, direction > 0 ? 'A' : direction < 0 ? 'B' : null);
    assert(h.aAdj === h.contribution * (direction < 0 ? 0.85 : 1));
    assert(h.bAdj === -h.contribution * (direction > 0 ? 0.85 : 1));
  }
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
    const { app, teams } = field(Number(year), benchmarks);
    for (const [i, a] of teams.entries()) {
      for (const b of teams.slice(i + 1)) {
        const label = year + ' ' + a.name + ' / ' + b.name;
        const ab = app.miEvaluatePair(a, b, 'R64');
        const ba = app.miEvaluatePair(b, a, 'R64');
        assert.equal(ab.miA_raw, ba.miB_raw, label);
        assert.equal(ab.miB_raw, ba.miA_raw, label);
        assert(ab.final_delta === -ba.final_delta, label);
        assert(ab.base_diff === -ba.base_diff && ab.int_diff === -ba.int_diff, label);
        const delta = expectedDelta(a, b);
        const p = 1 / (1 + Math.exp(-delta));
        assert(Math.abs(ab.final_delta - delta) < 1e-12, label);
        assert(Math.abs(ab.scoring.probabilityA - p) < 1e-12, label);
        assert.equal(ab.scoring.probabilityA, ba.scoring.probabilityB, label);
        assert.equal(ab.scoring.probabilityB, ba.scoring.probabilityA, label);
        assert.equal(ab.scoring.probabilityA + ab.scoring.probabilityB, 1, label);
        assert(Math.abs(ab.volatility.score01 - 4 * p * (1 - p)) < 1e-12, label);
        assert.equal(ab.volatility.score100, Math.round(1 + 396 * p * (1 - p)), label);
        const diagnostic = ab.interactions.a * a.resumeIntTrust - ab.interactions.b * b.resumeIntTrust;
        assert(Math.abs(ab.int_diff - diagnostic) < 1e-12, label);
        assert.equal(ab.predicted, ba.predicted, label);
        assert.equal(ab.predicted, ab.final_delta > 0 ? a.name : ab.final_delta < 0 ? b.name : 'Push', label);
        assert.equal(ab.volatility.score01, ba.volatility.score01, label);
        assert.equal(ab.volatility.chaos.liveSide, ba.volatility.chaos.liveSide, label);
        assert.equal(ab.volatility.chaos.thresholdScore, ba.volatility.chaos.thresholdScore, label);
        assert.equal(ab.seedDisplacementA?.displacement_z, ba.seedDisplacementB?.displacement_z, label);
        assert.equal(ab.seedDisplacementB?.displacement_z, ba.seedDisplacementA?.displacement_z, label);
        assert.deepEqual(ab.seedMeta.possible, ba.seedMeta.possible, label);
        for (const [k, x] of Object.entries(ab.interactions.channels)) {
          const y = ba.interactions.channels[k];
          assert(x.aAdj === y.bAdj && x.bAdj === y.aAdj && x.contribution === -y.contribution, label + k);
        }
        for (const round of ['First4', 'R64', 'R32', 'S16', 'E8', 'F4', 'Champ']) {
          const x = app.resolveIdentityContext(a, b, round);
          const y = app.resolveIdentityContext(b, a, round);
          assert.equal(x.mode, y.mode, label);
          for (const key of ['role', 'metric', 'value']) {
            assert.equal(x[key + 'A'], y[key + 'B'], label + round);
            assert.equal(x[key + 'B'], y[key + 'A'], label + round);
          }
        }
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

test('Seed Fit history is current, strictly earlier and never zero-filled', () => {
  assert.deepEqual(seedHistory(), benchmarks, 'Regenerate with node scripts/seed-history.mjs');
  const { app } = field(2026, benchmarks);
  assert.equal(app.getSeedDisplacementBenchmark(1, 2011), null);
  assert.equal(app.getSeedDisplacementBenchmark(1, 2012).count, 4);
  assert.equal(app.getSeedDisplacementBenchmark(1, 2027).count, 60);
  for (const year of Object.keys(benchmarks.seasons)) {
    const prior = Object.keys(benchmarks.seasons).filter(y => y < year);
    for (let seed = 1; seed <= 16; seed++) {
      const ref = app.getSeedDisplacementBenchmark(seed, Number(year));
      if (!prior.length) { assert.equal(ref, null); continue; }
      const values = prior.flatMap(y => benchmarks.seasons[y][seed]);
      assert.equal(ref.count, values.length);
      assert.equal(ref.mean, values.reduce((a, b) => a + b) / values.length);
      assert(ref.end_year < Number(year));
    }
  }
  const bad = structuredClone(benchmarks);
  bad.seasons[2011][1] = [1, 1, 1, 1];
  const early = field(2012, bad);
  assert.equal(early.app.getSeedDisplacementBenchmark(1), null);
  assert.equal(early.app.getSeedDisplacementTier(null), 'Unavailable');
});

test('identity counts eight traits, ties share rank, and diagnostics do not move scores', () => {
  const { app, teams: [a, b] } = field(2026, benchmarks);
  assert.equal(a.coreDetails.length, 8);
  assert.equal(a.coreStrongCount, a.coreDetails.filter(row => row.value >= 0.8).length);
  assert.equal(a.coreWeakCount, a.coreDetails.filter(row => row.value < 0.5).length);
  const before = app.miEvaluatePair(a, b, 'R64');
  Object.assign(a, { cisStatic: 100, fasStatic: 0, profileMarks: [], seedDisplacement: null });
  const after = app.miEvaluatePair(a, b, 'Champ');
  assert.equal(before.final_delta, after.final_delta);
  assert.equal(before.miA_raw, after.miA_raw);
  b.mi_base = a.mi_base;
  app.computeStaticIdentities();
  assert.equal(a.performancePercentile, b.performancePercentile);
});

test('profile marks handle decimal cutoffs and both severities have matching explanations', () => {
  const { app, teams: [a] } = field(2026);
  for (const [rate, accuracy, severity] of [[0.41, 0.35, 'Moderate'], [0.42, 0.32, 'Severe'], [0.399, 0.28, null]]) {
    Object.assign(a, { threepr: rate, threepp: accuracy });
    app.computeProfileMarks(a);
    const mark = a.profileMarks.find(m => m.startsWith('Unstable Perimeter'));
    assert.equal(mark, severity ? 'Unstable Perimeter — ' + severity : undefined);
  }
  for (const name of Object.keys(copy.marks.descriptions)) {
    for (const level of ['moderate', 'severe']) assert(copy.marks.back[name][level]);
  }
});

// Historical snapshot and narrative contracts are still tested, without loading
// retired browser code in the engine, field tools or production pages.
function presentationField(...args) {
  const data = field(...args);
  Object.assign(data.app, {window: {}, document: {getElementById: () => null}});
  for (const file of ['courtside/branding.js', 'courtside/format.js', 'courtside/history.js',
                      'tests/fixtures/legacy-forecast.js']) {
    vm.runInContext(read(file), data.app, {filename: file});
  }
  return data;
}

test('Tilt labels use the unrounded final gap in either team order', () => {
  const { app } = presentationField(2026, benchmarks);
  const bands = [
    [0, 'Push'], [1e-14, 'Minimal Tilt'], [0.25, 'Very Slight Tilt'],
    [0.5, 'Narrow Tilt'], [0.75, 'Slim Tilt'], [1, 'Modest Tilt'],
    [2, 'Clear Tilt'], [4, 'Strong Tilt']
  ];
  for (const [i, [gap, label]] of bands.entries()) {
    for (const sign of [-1, 1]) {
      assert.equal(Readout.tilt(sign * gap), label);
      assert.equal(copy.summary_phrases[app.getSummaryGapKey(sign * gap)].label, label);
      if (i > 1) assert.equal(Readout.tilt(sign * (gap - 1e-6)), bands[i - 1][1]);
    }
  }
  assert.equal(Readout.tilt(NaN), 'Unavailable');
});

test('a style advantage keeps its edge label and diagnostic units', () => {
  const matchup = { a: 0, b: 1, edges: [1.059, 0, 0, -0.398, 0] };
  assert.equal(Readout.channel(matchup, 3, ['Creighton', 'Louisiana']),
    'Louisiana has a moderate edge in turnover pressure (39.8 diagnostic units).');
});

test('shares, logs and verdicts agree at exact ties, tiny gaps and every Tilt boundary', () => {
  const { app, teams: [a, b] } = presentationField(2026, benchmarks);
  app.window.MI_COPY = copy;
  const clone = { ...a, name: b.name };
  for (const [left, right] of [[a, clone], [clone, a]]) {
    const match = app.miEvaluatePair(left, right, 'E8');
    const snap = app.miBuildSnapPayload(match);
    assert.equal(match.predicted, 'Push');
    assert.equal(snap.verdict.winnerSide, null);
    assert.equal(snap.verdict.winnerName, null);
    assert.equal(snap.branding.winner.logo, '');
    assert.match(snap.export.shareText, /Push/);
  }
  for (const d of [0.00001, 0.25, 0.50, 0.75, 1, 2, 4]) {
    const ab = app.miBuildSnapPayload({ a, b, miA_raw: d, miB_raw: 0 });
    const ba = app.miBuildSnapPayload({ a: b, b: a, miA_raw: 0, miB_raw: d });
    assert.equal(ab.verdict.winnerName, a.name);
    assert.equal(ba.verdict.winnerName, a.name);
    assert.equal(ab.verdict.edgeLabel, copy.summary_phrases[app.getSummaryGapKey(-d)].label);
    assert.equal(ab.verdict.subline, ba.verdict.subline);
    assert.equal(ab.metrics.teamA.matchupMiDisplay, app.miFormatMI(d));
    assert.notEqual(ab.metrics.delta.display, '0.0');
  }
});

test('the same named teams receive the same channel narratives in either slot', () => {
  const { app, teams } = presentationField(2026, benchmarks);
  app.window.MI_COPY = copy;
  const node = () => ({
    children: [], dataset: {}, classList: { add() {} },
    appendChild(child) { this.children.push(child); }
  });
  app.document.createElement = node;
  const narrative = (a, b) => {
    const result = app.miEvaluatePair(a, b, 'E8');
    const host = node();
    const original = app.document.getElementById;
    app.document.getElementById = id => id === 'interactionsNarrativeHost' ? host : original(id);
    app.renderInteractionsConsole(result);
    app.document.getElementById = original;
    return host.children.map(card => [card.dataset.intKey, card.children[0].children[1].textContent,
      card.children[1].textContent]);
  };
  for (const b of teams.slice(1)) {
    const forward = narrative(teams[0], b);
    assert.equal(forward.length, 5);
    assert(forward.every(([, , text]) => text && text !== '—' && !text.includes('{{')));
    assert.deepEqual(forward, narrative(b, teams[0]));
  }
});

test('the release notes and model guide describe only the active forecast', () => {
  const { app } = presentationField(2026);
  const build = vm.runInContext('MI_BUILD', app);
  assert.deepEqual(copy.patch_notes.items.map(entry => entry.build), ['Build ' + build]);
  assert(copy.patch_notes.badge.endsWith('(Build ' + build + ')'));
  const keys = vm.runInContext('Object.values(INT_CONSOLE_KEYMAP)', app);
  assert.equal(keys.length, 5);
  assert.deepEqual(Object.keys(copy.interactions_console.channels).sort(), [...keys].sort());
  const guide = read('courtside/app.js');
  assert.match(guide, /five channels are diagnostics/i);
  for (const text of [guide, JSON.stringify(copy.glossary)]) {
    assert.match(text, /1 \+ 396 × p × \(1 − p\)/);
  }
  assert.doesNotMatch(JSON.stringify(copy), /interaction_led|interaction leverage is added|rather than committee seeding|chaos line|four measures equally/i);
});

test('verdict, card backs and sharing follow the model even when diagnostics disagree', () => {
  const { app, teams } = presentationField(2026, benchmarks);
  app.window.MI_COPY = copy;
  const [a, b] = teams;
  const ab = app.miEvaluatePair(a, b, 'R64');
  const ba = app.miEvaluatePair(b, a, 'R64');
  const describe = match => app.miDescribeForecast(match, copy.verdict.metrics);
  const verdict = describe(ab);
  const p = app.miFormatProbability(Math.max(ab.scoring.probabilityA, ab.scoring.probabilityB));
  assert.deepEqual(describe(ba), verdict);
  assert.deepEqual(describe({ ...ab, interactions: null, intA: -100, intB: 100 }), verdict);
  assert(verdict.headline.includes(ab.predicted));
  assert(verdict.explanation.includes(p));
  const card = app.buildMadnessBackTextForTeam('A', ab, copy);
  assert(card.includes(app.miFormatMI(ab.miA_raw)));
  assert(card.includes(app.miFormatProbability(ab.scoring.probabilityA)));
  const share = app.miBuildSnapPayload(ab).export.shareText;
  assert(share.includes(p) && share.includes(ab.volatility.score100 + '/100'));
  const tied = app.miEvaluatePair(a, { ...a, name: b.name }, 'R64');
  assert.equal(describe(tied).headline, 'Push');
  assert.match(describe(tied).explanation, /50%/);
  assert.match(app.miBuildSnapPayload(tied).export.shareText, /100\/100/);
  assert.match(app.miFormatProbability(0.500001), /over 50%/);
  assert.match(app.miFormatProbability(0.499999), /under 50%/);
});

test('saved pairings display fresh scores only with a matching field', () => {
  const { app, teams: [a, b] } = presentationField(2026);
  const match = app.miEvaluatePair(a, b, 'R64');
  const saved = Object.freeze({ teamA:a.name, teamB:b.name, season:2026, miA:999, miB:-999 });
  const current = app.miLogForecast(saved);
  assert.equal(current.miA, match.miA_raw);
  assert.equal(current.miB, match.miB_raw);
  assert.equal(current.leanSide, app.miWinnerSide(match.final_delta));
  assert.equal(app.miLogForecast({ ...saved, season:2025 }), null);
  assert.equal(app.miLogForecast({ ...saved, teamB:'Missing' }), null);
});
