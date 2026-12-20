import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { engine } from './engine.mjs';
import { bracket, evaluate, rounds } from './bracket.mjs';

const { values: { out, archive } } = parseArgs({
  options: { out: { type: 'string' }, archive: { type: 'string' } }
});
const here = import.meta.dirname;
const manifest = JSON.parse(readFileSync(join(here, 'manifest.json')));
const { commit, tree, tolerance } = manifest;
assert.equal(manifest.season, 2026);
assert.equal(manifest.resume, 'quadrant');
assert.equal(tolerance, 1e-9);
assert.equal(commit, '7b1f14512bec20ac4aafe49bdebbb74c7581d7ad');
const git = (...args) => execFileSync('git', ['-C', archive ? resolve(archive) : here, ...args]);
assert.equal(git('rev-parse', commit + '^{tree}').toString().trim(), tree);
if (archive) assert.equal(git('rev-parse', 'refs/tags/MI_CONTROL_2026^{commit}').toString().trim(), commit);

function verified(name, bytes) {
  const digest = createHash('sha256').update(bytes).digest('hex');
  assert.equal(digest, manifest.sha256[name], 'Hash mismatch for ' + name);
  return bytes.toString('utf8');
}
for (const file of ['engine.mjs', 'bracket.mjs', 'replay.mjs']) {
  verified(file, readFileSync(join(here, file)));
}
const source = {};
for (const name of ['index.html', 'madness_index.js', manifest.field, manifest.benchmarks]) {
  source[name] = verified(name, git('show', commit + ':' + name));
}
const save = (name, value) => {
  if (out) writeFileSync(join(out, name + '.json'), JSON.stringify(value) + '\n', { flag: 'wx' });
};
if (out) mkdirSync(out);

// Each challenger advances its own picks. Serialize both before opening the audit.
const freeze = games => Object.freeze(games.map(game => Object.freeze(game)));
const locked = freeze(bracket(engine(source, manifest), 'MI_pick'));
const baseline = freeze(bracket(engine(source, manifest), 'baseline_pick'));
save('predictions', { commit, locked, baseline });

const csv = verified('MI-2026-Audit.csv', readFileSync(join(here, 'MI-2026-Audit.csv')));
// This exact fixture contains no quoted fields. Reject a different schema.
assert(!csv.includes('"'));
const [header, ...lines] = csv.trimEnd().split(/\r?\n/);
const keys = header.split(',');
assert.equal(lines.length, 63);
assert.equal(new Set(keys).size, keys.length);
const audit = lines.map(line => {
  const cells = line.split(',');
  assert.equal(cells.length, keys.length);
  return Object.fromEntries(keys.map((key, i) => [key, cells[i]]));
});
const model = engine(source, manifest);
const actual = bracket(model, 'MI_pick', audit);
const modes = {
  actual: evaluate(actual, audit, false),
  actualBaseline: evaluate(actual.map(game => ({ ...game, pick: game.baseline_pick })), audit, false),
  locked: evaluate(locked, audit),
  lockedBaseline: evaluate(baseline, audit)
};

function check(value, expected, label) {
  if (typeof value === 'number') {
    assert(expected !== '' && Math.abs(value - Number(expected)) <= tolerance,
      `${label}: got ${value}, expected ${expected}`);
  } else assert.equal(value, expected, label);
}
for (const [i, game] of modes.actual.entries()) {
  const row = audit[i];
  const reversed = model.score(game.team_B, game.team_A, game.round);
  const projected = modes.locked[i];
  const { channels, ...record } = game;
  const observed = {
    ...record, reversed_pick: reversed.MI_pick, reversed_delta: reversed.delta_A_minus_B,
    bracket_A: projected.team_A, bracket_B: projected.team_B,
    bracket_baseline_gap: projected.baseline_gap, bracket_delta: projected.delta_A_minus_B,
    bracket_pick: projected.pick, bracket_correct: projected.correct,
    baseline_only_bracket_pick: modes.lockedBaseline[i].pick,
    commit, results_source: manifest.resultsSource
  };
  for (const [key, channel] of Object.entries(channels)) {
    for (const metric of ['contribution', 'aAdj', 'bAdj']) observed[key + '_' + metric] = channel[metric];
  }
  for (const key of keys) check(observed[key], row[key], game.slot + ' ' + key);
  assert.notEqual(game.margin_A_minus_B, 0);
  assert.equal(game.actual_winner, game.margin_A_minus_B > 0 ? game.team_A : game.team_B);
  // A round may change role labels. It cannot change model scoring.
  const alternate = model.score(game.team_A, game.team_B, game.round === 'Champ' ? 'R64' : 'Champ');
  for (const key of ['baseline_A', 'baseline_B', 'interaction_A', 'interaction_B',
    'final_A', 'final_B', 'delta_A_minus_B', 'MI_pick']) check(alternate[key], game[key], game.slot + ' ' + key);
}

function summarize(games) {
  const byRound = rounds.map(round => games.filter(g => g.round === round));
  assert.deepEqual(byRound.map(group => group.length), [32, 16, 8, 4, 2, 1]);
  return {
    correct: games.filter(g => g.correct).length,
    byRound: byRound.map(group => group.filter(g => g.correct).length),
    points: games[0].points === null ? null : games.reduce((total, g) => total + g.points, 0),
    mismatches: games.filter(g => g.opponent_mismatch).length,
    finalPick: games.at(-1).pick
  };
}
const summary = Object.fromEntries(Object.entries(modes).map(([name, games]) => [name, summarize(games)]));
assert.deepEqual(summary.actual.byRound, [26, 9, 6, 3, 2, 1]);
assert.deepEqual(summary.locked, { correct: 41, byRound: [26, 9, 5, 1, 0, 0],
  points: 72, mismatches: 17, finalPick: 'Virginia' });
assert.equal(summary.actual.finalPick, 'Michigan');
assert.equal(summary.lockedBaseline.correct, 41);
assert.equal(summary.lockedBaseline.finalPick, 'Duke');

// Preserve the known order defect. A repaired model belongs in another variant.
const scan = engine(source, manifest);
const pairs = [];
const flips = [];
let asymmetric = 0;
for (const [i, { name: a }] of scan.teams.entries()) {
  for (const { name: b } of scan.teams.slice(i + 1)) {
    const ab = scan.score(a, b, 'R64');
    const ba = scan.score(b, a, 'R64');
    if (Math.abs(ab.delta_A_minus_B + ba.delta_A_minus_B) > tolerance) asymmetric++;
    if (ab.MI_pick !== ba.MI_pick) flips.push({ a, b, ab: ab.delta_A_minus_B, ba: ba.delta_A_minus_B });
    pairs.push([ab, ba]);
  }
}
assert.equal(pairs.length, 2016);
assert.equal(asymmetric, 1615);
assert.deepEqual(flips.map(f => [f.a, f.b]), [['Nebraska', 'Idaho']]);
const order = { pairs: pairs.length, asymmetric, flips };
save('games', { commit, modes });
save('pairs', pairs);
save('summary', { summary, order });
console.log('MI_CONTROL_2026 • 63 audit rows matched • First Four excluded');
for (const [mode, result] of Object.entries(summary)) {
  const points = mode.startsWith('locked') ? ', ' + result.points + '/192 points' : '';
  console.log(mode + ': ' + result.correct + '/63 (' + result.byRound.join(', ') + ')' +
    points + ', final pick ' + result.finalPick);
}
console.log(order);
