import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { engine, winner } from './engine.mjs';

export const read = (file) =>
  readFileSync(new URL(file, import.meta.url), 'utf8').replaceAll('\r\n', '\n');
export const hash = (value) => createHash('sha256').update(value).digest('hex');
export const pins = JSON.parse(read('pins.json'));
export const seasons = JSON.parse(read('seasons.json'));
export const rounds = ['R64', 'R32', 'S16', 'E8', 'F4', 'Champ'];
export const names = ['Turnovers', 'Rebounding', 'Foul pressure', 'Rim access', 'Perimeter'];
const seeds = [1, 16, 8, 9, 5, 12, 4, 13, 6, 11, 3, 14, 7, 10, 2, 15];
const weights = [1, 0.5, 0.5, 0.75, 0.95];
const gate = { floor: 0.2, midpoint: 1.75, slope: 1.4 };
export const models = {
  control: { name: 'Build 45', rule: 'original', weights, ...gate },
  patch: { name: 'Build 46', rule: 'mirrored', weights, ...gate },
  average: { name: 'Order average', rule: 'average', weights, ...gate },
  baseline: { name: 'Baseline MI', rule: 'baseline' },
  seed: { name: 'Higher seed', rule: 'seed' },
};
// The only change allowed by an external parameter file is an additional run.
export function experiment(obj) {
  assert.deepEqual(Object.keys(obj).sort(), [
    'cap',
    'floor',
    'midpoint',
    'name',
    'rule',
    'slope',
    'weights',
  ]);
  assert(/^[\w -]{1,32}$/.test(obj.name) && !Object.values(models).some((m) => m.name === obj.name));
  assert(['original', 'average', 'mirrored'].includes(obj.rule));
  assert(Number.isFinite(obj.floor) && obj.floor >= 0 && obj.floor <= 1);
  assert([obj.slope, obj.midpoint].every((x) => Number.isFinite(x) && x > 0));
  assert(obj.cap === null || (Number.isFinite(obj.cap) && obj.cap >= 0));
  assert(
    Array.isArray(obj.weights) &&
      obj.weights.length === 5 &&
      obj.weights.every((x) => Number.isFinite(x) && x >= 0),
  );
  return structuredClone(obj);
}
export function pinnedField(year) {
  const field = 'data/csvs/mi_' + year + '_official.csv';
  const benchmarks = 'data/metadata/seed_displacement_benchmarks.json';
  const source = {};
  for (const file of ['index.html', 'madness_index.js', field, benchmarks]) {
    let data;
    try {
      data = read('../' + file);
    } catch {
      /* Fall back to pinned git blob. */
    }
    if (data === undefined || hash(data) !== pins.files[file]) {
      data = execFileSync('git', ['show', pins.control + ':' + file], {
        cwd: new URL('../', import.meta.url),
        encoding: 'utf8',
      }).replaceAll('\r\n', '\n');
    }
    assert.equal(hash(data), pins.files[file], file + ' differs from control');
    source[file] = data;
  }
  return {
    source,
    config: {
      year,
      field,
      benchmarks,
      defaults: {
        useResumeBaseTrust: true,
        useResumeInteractionTrust: true,
        useResumeConfidenceTrust: true,
      },
    },
  };
}
export function openField(year) {
  const { source, config } = pinnedField(year);
  const e = engine(source, config);
  e.datasetHash = pins.files[config.field];
  return e;
}
export function order(teams, regions) {
  assert.equal(teams.length, 64);
  assert.equal(new Set(teams.map((t) => t.name)).size, 64, 'Duplicate name');
  assert.deepEqual([...regions].sort(), ['East', 'Midwest', 'South', 'West']);
  return regions.flatMap((r) =>
    seeds.map((s) => {
      const list = teams.filter((t) => t.seed === s && t.region === r);
      assert.equal(list.length, 1, 'Expected one ' + r + ' ' + s);
      return list[0].name;
    }),
  );
}
export function advance(a, b, delta) {
  const pick = winner(a, b, delta);
  assert.notEqual(pick, 'Push', a + ' vs ' + b + ' unresolved. No automatic tiebreak.');
  return pick;
}
export function predict(raw, config, mode) {
  const {
    team_A: a,
    team_B: b,
    seed_A: sa,
    seed_B: sb,
    baseline_gap: gap,
    baseline_A: ba,
    baseline_B: bb,
    trust_A: ta,
    trust_B: tb,
    volatility,
    tier,
    role_A,
    role_B,
  } = raw;
  const common = {
    a,
    b,
    sa,
    sb,
    ba,
    bb,
    gap,
    ta,
    tb,
    volatility,
    tier,
    role_A,
    role_B,
    archetype: 'Unassigned',
  };
  if (config.rule === 'seed') {
    return {
      ...common,
      pick: sa === sb ? (mode === 'actual' ? null : a) : sa < sb ? a : b,
      delta: null,
      shift: null,
      channels: null,
      reversal: null,
    };
  }
  const baseline = config.rule === 'baseline';
  const g = baseline
    ? 0
    : config.floor +
      (1 - config.floor) / (1 + Math.exp(config.slope * (Math.abs(gap) - config.midpoint)));
  const channels = Object.values(raw.channels).map((c, i) => {
    const { raw_edge, soft_edge } = c;
    const contribution = soft_edge * (config.weights?.[i] ?? 0) * g;
    const aGain = [1, 0.68, 0.72, 0.9, 1][i],
      bLoss = [0.85, 0.52, 0.55, 0.72, 0.8][i];
    const scale =
      config.rule === 'mirrored' ? 0.5 : config.rule === 'average' ? (aGain + bLoss) / 2 : null;
    const left = contribution * (scale ?? aGain),
      right = -contribution * (scale ?? bLoss);
    return { raw_edge, soft_edge, contribution, left, right };
  });
  const sum = (fn) => channels.reduce((v, c) => v + fn(c), 0);
  const before = sum((c) => c.left) * ta - sum((c) => c.right) * tb;
  const cap =
    config.cap != null && gap !== 0 && before !== 0
      ? Math.min(1, (config.cap * Math.abs(gap)) / Math.abs(before))
      : 1;
  for (const c of channels) {
    c.aAdj = c.left * cap;
    c.bAdj = c.right * cap;
    c.applied = c.aAdj * ta - c.bAdj * tb;
  }
  const finalA = ba + sum((c) => c.aAdj) * ta,
    finalB = bb + sum((c) => c.bAdj) * tb;
  const delta = finalA - finalB,
    shift = finalA - ba - (finalB - bb);
  assert(Math.abs(gap + sum((c) => c.applied) - delta) < 1e-9);
  if (config === models.control) assert(Math.abs(delta - raw.delta_A_minus_B) < 1e-9);
  const pick = advance(a, b, delta);
  return {
    ...common,
    pick,
    gate: g,
    before,
    cap,
    parity: gap === 0,
    channels,
    finalA,
    finalB,
    shift,
    delta,
    reversal: gap !== 0 && Math.sign(gap) !== Math.sign(delta),
  };
}
export function grade(p, obs, mode, weight) {
  const exact = p.a === obs.a && p.b === obs.b;
  const correct = p.pick && obs.win ? Number(p.pick === obs.win) : null;
  return {
    exact,
    correct,
    points: mode === 'locked' && correct !== null ? correct * weight : null,
    margin: exact ? obs.margin : null,
    eliminated: obs.win && p.pick ? ![obs.a, obs.b].includes(p.pick) : null,
    upset: p.pick && p.sa !== p.sb ? p.pick === (p.sa > p.sb ? p.a : p.b) : null,
  };
}
export function replay(year, e, registry = models) {
  const { regions, margins } = seasons[year];
  assert.equal(margins.length, 63);
  const field = order(e.teams, regions);
  const seed = new Map(e.teams.map((t) => [t.name, t.seed]));
  const records = [],
    cache = new Map();
  const score = (a, b, round) => {
    const key = JSON.stringify([a, b, round]);
    if (!cache.has(key)) cache.set(key, e.score(a, b, round));
    return cache.get(key);
  };
  const paths = new Map();
  // Resolve each locked path before reading outcomes. The actual pass supplies opponents.
  for (const mode of ['locked', 'actual']) {
    let entrants = Object.fromEntries(Object.keys(registry).map((k) => [k, field]));
    let observed = field;
    let n = 0;
    for (const [level, round] of rounds.entries()) {
      const next = Object.fromEntries(Object.keys(registry).map((k) => [k, []]));
      const actualNext = [];
      for (let j = 0; j < 32 / 2 ** level; j++, n++) {
        const slot = j + 1,
          id = year + '-' + round + '-' + slot;
        const region = level < 4 ? regions[Math.floor(j / (8 / 2 ** level))] : 'National';
        const predictions = {};
        for (const [key, m] of Object.entries(registry)) {
          const pool = mode === 'locked' ? entrants[key] : observed;
          const a = pool[j * 2],
            b = pool[j * 2 + 1];
          const p = predict(score(a, b, round), m, mode);
          predictions[key] = p;
          next[key].push(p.pick);
        }
        if (mode === 'locked') {
          paths.set(id, predictions);
          continue;
        }
        const a = observed[j * 2],
          b = observed[j * 2 + 1],
          margin = margins[n];
        const noContest = year === 2021 && round === 'R64' && slot === 7;
        if (noContest) assert.deepEqual([a, b, margin], ['Oregon', 'VCU', null]);
        else assert(Number.isInteger(margin) && margin !== 0, id);
        const win = noContest ? null : margin > 0 ? a : b;
        actualNext.push(win ?? 'Oregon');
        const obs = { a, b, win, margin, sa: seed.get(a), sb: seed.get(b), noContest };
        for (const [kind, picks] of [
          ['actual', predictions],
          ['locked', paths.get(id)],
        ]) {
          for (const p of Object.values(picks)) Object.assign(p, grade(p, obs, kind, 2 ** level));
          records.push({
            id,
            year,
            mode: kind,
            round,
            slot,
            weight: 2 ** level,
            region,
            predecessors: level
              ? [2 * j + 1, 2 * j + 2].map((i) => year + '-' + rounds[level - 1] + '-' + i)
              : [],
            obs,
            picks,
          });
        }
      }
      entrants = next;
      observed = actualNext;
    }
  }
  const trail = records
    .filter((r) => r.obs.win)
    .map((r) =>
      [
        r.round,
        r.slot,
        r.mode,
        r.obs.a,
        r.obs.b,
        r.obs.win,
        ...Object.keys(models).flatMap((k) => {
          const p = r.picks[k];
          return [p.a, p.b, p.pick];
        }),
      ].join('|'),
    );
  assert.equal(hash(trail.join('\n')), pins.picks[year], 'Historical slot mismatch in ' + year);
  return records;
}

export function audit(e) {
  let pairs = 0,
    asymmetric = 0,
    flips = 0,
    changed = 0,
    worst = 0;
  for (const [i, { name: a }] of e.teams.entries())
    for (const { name: b } of e.teams.slice(i + 1)) {
      const [ab, p] = e.diagnostic(a, b),
        [ba, q] = e.diagnostic(b, a);
      assert(Number.isFinite(ab + ba + p + q));
      pairs++;
      asymmetric += Math.abs(ab + ba) > 1e-9;
      flips += Math.sign(ab) === Math.sign(ba);
      changed += Math.sign(ab) !== Math.sign(p);
      worst = Math.max(worst, Math.abs(p + q));
      assert(Math.abs(p + q) < 1e-9 && Math.sign(p) === -Math.sign(q));
    }
  return { pairs, asymmetric, flips, changed, worst };
}
