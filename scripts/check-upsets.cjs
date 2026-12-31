// Run with node scripts/check-upsets.cjs. No tournament outcomes are needed.
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const source = fs.readFileSync(path.join(__dirname, '../courtside/upset.js'), 'utf8');
const createWatch = vm.runInNewContext(source + '\ncreateUpsetWatch');

// Give the two teams exact ranks, with all other columns unfavorable.
// A positive rank counts from the highest value, a negative from the lowest.
function fixture(dog = {}, favorite = {}, size = 64) {
  const names = Array.from({ length: size }, (_, i) => 'Team ' + i);
  const info = names.map((_, i) => [i === 0 ? 16 : 1]);
  const stats = Object.fromEntries(names.map((name) => [name, {}]));
  for (const key of [
    'oppTo',
    'to',
    'threePct',
    'three',
    'oppThree',
    'extra',
    'oppEfg',
    'blocks',
    'threePoints',
  ]) {
    const values = Array.from({ length: size }, (_, i) => size - i);
    const value = (rank) => (rank > 0 ? size + 1 - rank : -rank);
    const d = value(dog[key] ?? (key === 'oppEfg' ? 1 : size));
    const f = value(
      favorite[key] ?? (key === 'extra' ? size / 2 : key === 'threePct' || key === 'threePoints' ? 1 : size)
    );
    const rest = values.filter((x) => x !== d && x !== f);
    names.forEach((name, i) => (stats[name][key] = i === 0 ? d : i === 1 ? f : rest[i - 2]));
  }
  return { names, info, stats };
}
function check(field, edges, ids, elevated = false) {
  const inspect = createWatch(field, field.stats);
  const game = Object.freeze({ a: 0, b: 1, pick: 1, edges: Object.freeze(edges) });
  const result = inspect(game);
  assert.equal(result?.paths.map((p) => p.id).join('') ?? '', ids);
  assert.equal(!!result?.elevated, elevated);
  assert.deepEqual(inspect({ a: 1, b: 0, pick: 1, edges: edges.map((x) => -x) }), result);
  assert.deepEqual(inspect({ ...game, pick: 0 }), result);
  assert.equal(inspect({ ...game, pick: null }), null);
  return result;
}
const pressure = fixture({ oppTo: 16 }, { to: 32 });
check(pressure, [1, 1, 1, 0.19999, 1], 'P'); // Displays as 20.0. No unrelated boost.
check(pressure, [0, 0, 0, 0.2, 0], 'P', true);
check(pressure, [0, 0, 0, -0.8, 0], 'P');
check(fixture({ oppTo: 16 }, { threePct: -16 }), [0, 0, 0, 0.19999, 0], '');
check(fixture({ oppTo: 16 }, { threePct: -16, to: 32 }), [0, 0, 0, 0.2, 0], 'FP', true);
check(fixture({ oppEfg: -16, blocks: 32 }, { threePoints: -32 }), [1, 0.2, 0, 0, 0], 'D', true);
check(fixture({ threePct: 16, three: 32 }, { oppThree: 32 }), [0.2, 0, 0, 0, 0], 'T', true);
check(fixture({ threePct: 32, three: 16 }, { oppThree: 32 }), [0.2, 0, 0, 0, 0], 'V', true);
check(fixture({ threePct: 16, three: 16 }, { oppThree: 33 }), [1, 1, 1, 1, 1], '');
const extra = fixture({ extra: 16 }, { extra: -32 });
assert.equal(check(extra, [0, 0, 0.2, -0.9, 0], 'E', true).paths[0].channel, 2);
assert.equal(check(extra, [0, 0, -0.9, 0.2, 0], 'E', true).paths[0].channel, 3);
check(extra, [1, 1, -0.9, -0.8, 1], 'E');
check(fixture({ threePct: 2, three: 2, oppTo: 1 }, { to: 3, oppThree: 2 }), [0.5, 0, 0, 0.1, 0], 'TVP', true);
check(fixture({ oppTo: 19 }, { to: 38 }, 76), [0, 0, 0, 0.2, 0], 'P', true);
check(fixture({ oppTo: 20 }, { to: 38 }, 76), [0, 0, 0, 0.2, 0], '');
const tied = fixture({ oppTo: 17 }, { to: 32 });
tied.stats['Team 0'].oppTo = 49; // Tie for 16th place.
check(tied, [0, 0, 0, 0.2, 0], 'P', true);
tied.info[1][0] = 16;
function peers(field, edges) {
  field.info[1][0] = field.info[0][0];
  const inspect = createWatch(field, field.stats);
  const pair = inspect({ a: 0, b: 1, pick: 0, edges });
  assert(pair.sameSeed && !('dog' in pair) && !('favorite' in pair));
  for (const pick of [0, 1, null]) {
    assert.deepEqual(inspect({ a: 1, b: 0, pick, edges: edges.map((x) => -x) }), pair);
  }
  return pair;
}
assert.equal(peers(tied, [0, 0, 0, 0.2, 0]).sides[0].elevated, true);
const none = peers(fixture(), [1, -1, 1, -1, 1]);
assert(none.sides.every((s) => !s.paths.length && !s.elevated));
const dual = fixture({ oppTo: 19, oppThree: 38 }, { to: 38, three: 19, threePct: 38 }, 76);
const both = peers(dual, [-0.2, 0, 0, 0.2, 0]);
assert(both.sides.every((s) => s.elevated));
assert.equal(both.sides[0].paths[0].id, 'P');
assert.equal(both.sides[1].paths[0].id, 'V');
const one = peers(dual, [-0.19999, 0, 0, 0.2, 0]);
assert(one.sides[0].elevated && !one.sides[1].elevated);
assert(!peers(dual, [0.9, 1, 1, -0.9, 1]).elevated);
delete pressure.stats['Team 42'].oppTo;
check(pressure, [0, 0, 0, 0.2, 0], '');
console.log('Six paths, equal seeds, signed thresholds, team order and field cutoffs passed.');

// Exercise the words independently of the rules above. The same comparison
// can be a warning or an MI pick. A rounded number must never upgrade it.
const createView = vm.runInNewContext(source + '\ncreateUpsetView', {
  valueText: (_, v) => String(v),
  miFormatProbability: (p) => (100 * p).toFixed(1) + '%',
  Readout: require('../courtside/language.js'),
});
function render(field, edges, pick = 1) {
  let sheet;
  const view = createView({
    model: field,
    stats: field.stats,
    button: (_, text) => text,
    icon: () => '',
    modal: (title, body) => {
      sheet = { title, body };
    },
    disclosures: (items) => items.flat().join(' '),
  });
  const g = {
    a: 0,
    b: 1,
    pick,
    edges,
    probabilities: pick === null ? [0.5, 0.5] : pick === 1 ? [0.4, 0.6] : [0.6, 0.4],
  };
  const cue = view.cue(view.inspect(g), pick);
  view.open(g, 'Test');
  return { ...sheet, cue };
}
const combined = fixture({ oppTo: 1, extra: 2 }, { to: 1, extra: -3 });
const below = render(combined, [0, 0, 0, 0.19999, 0]);
assert.match(below.cue, /How Team 0 could win/);
assert.match(below.body, /just under 20/);
const watch = render(combined, [0, 0, 0, 0.2, 0]);
assert.match(watch.cue, /Upset watch/);
assert.equal(watch.body.match(/Force Team 1 into turnovers/g).length, 1);
assert.match(watch.body, /See the numbers.*extra scoring chances/);
assert.doesNotMatch(watch.body, /diagnostic|style edge|before rounding|probability stays/);
const picked = render(combined, [0, 0, 0, 0.2, 0], 0);
assert.match(picked.cue, /MI picks the upset/);
assert.match(picked.body, /MI picks Team 0.*60.0% chance to win/);
const push = render(dual, [-0.2, 0, 0, 0.2, 0], null);
assert.equal(push.title, 'Keys to the matchup');
assert.match(push.body, /MI makes no pick.*50% chance to win/);
assert.doesNotMatch(push.body, /underdog|upset watch/i);
console.log('Warning copy, shared evidence, underdog picks and equal-seed ties passed.');
