import test from 'node:test';
import assert from 'node:assert/strict';
import { bracket, evaluate, fieldOrder } from './bracket.mjs';
import { selectSeason, winner } from './engine.mjs';

const teams = ['East', 'South', 'Midwest', 'West'].flatMap(region =>
  Array.from({ length: 16 }, (_, n) => ({ name: region + (n + 1), seed: n + 1, region })));
const top = (a, b) => ({ team_A: a, team_B: b, pick: a });

test('season selection cannot fall back to another year', () => {
  assert.throws(() => selectSeason('', 'field.csv'), /datasetSelect/);
  assert.throws(() => selectSeason('<select id="datasetSelect"><option value="field.csv" data-filename="a">2025 Official</option></select>', 'field.csv'));
});

test('require exactly one team at every regional seed', () => {
  assert.throws(() => fieldOrder(teams.slice(1)));
  assert.throws(() => fieldOrder([{ ...teams[0], seed: 2 }, ...teams.slice(1)]), /East 1/);
  assert.throws(() => fieldOrder([teams[1], ...teams.slice(1)]), /Duplicate/);
});

test('an exact Push blocks advancement and near-zero scores keep their sign', () => {
  assert.equal(winner('A', 'B', 1e-14), 'A');
  assert.equal(winner('A', 'B', -1e-14), 'B');
  assert.equal(winner('A', 'B', 0), 'Push');
  assert.throws(() => winner('A', 'B', NaN));
  assert.throws(() => bracket({ teams, score: () => ({ pick: 'Push' }) }, 'pick'), /unresolved/);
});

test('seed order and semifinal mapping do not depend on CSV order', () => {
  const picks = bracket({ teams: teams.toReversed(), score: top }, 'pick');
  assert.deepEqual(picks.slice(0, 8).flatMap(g => [g.team_A, g.team_B]),
    [1,16,8,9,5,12,4,13,6,11,3,14,7,10,2,15].map(n => 'East' + n));
  assert.deepEqual(picks.slice(-3).map(g => [g.team_A, g.team_B]),
    [['East1', 'South1'], ['Midwest1', 'West1'], ['East1', 'Midwest1']]);
});

test('changed opponent keeps slot credit but has no observed margin', () => {
  const picks = bracket({ teams, score: top }, 'pick');
  const outcomes = picks.map(g => ({ ...g, actual_winner: g.pick, margin_A_minus_B: 3 }));
  outcomes.at(-1).team_B = 'West2';
  const result = evaluate(picks, outcomes);
  assert.equal(result.at(-1).points, 32);
  assert.equal(result.at(-1).margin_A_minus_B, null);
  assert.equal(result.at(-1).opponent_mismatch, true);
  assert.equal(result.reduce((total, g) => total + g.points, 0), 192);
});
