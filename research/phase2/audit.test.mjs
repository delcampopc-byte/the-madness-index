import test from 'node:test';
import assert from 'node:assert/strict';
import { openField, replay } from '../replay.mjs';
import { inspect, trialEngine, runTest, reconstruct } from './checks.mjs';

test('2018 official bracket cross-check uses regional seed and pre-First Four record', () => {
  const a = inspect(2018, openField(2018));
  assert.equal(a.rows.filter((t) => t.flags.includes('Entry record conflict')).length, 63);
  assert.equal(a.rows.find((t) => t.name === 'West Virginia').record.wins, 24);
  assert.equal(a.rows.find((t) => t.name === 'Texas Southern').record.losses, 19);
});
test('2023 comma is stripped and the isolated candidate never alters the source', () => {
  const original = openField(2023);
  const get = (e) => e.snapshot().teams.find((t) => t.name === 'Tennessee').input.drb;
  assert.equal(get(original), 755);
  assert.equal(get(trialEngine(2023, 'decimal')), 0.755);
  assert.equal(get(original), 755);
});
test('2024 five missing model inputs and alternative schema', () => {
  const a = inspect(2024, openField(2024));
  assert(a.rows.every((t) => t.missing.length === 5 && t.z.efg === 0 && t.z.ftr === 0));
  const teams = trialEngine(2024, 'headers').snapshot().teams;
  for (const t of teams)
    for (const k of ['efg', 'ftr', 'wp', 'opp_3pp', 'ft_pct']) assert(Number.isFinite(t.input[k]));
  assert.equal(teams.find((t) => t.name === 'TCU').input.efg, 0.515);
  assert.equal(teams.find((t) => t.name === 'UConn').input.wp, 31 / 34);
});
test('2025 steals do not exceed opponent turnovers in sensitivity run', () => {
  const a = inspect(2025, openField(2025));
  assert.deepEqual(
    a.rows
      .filter((t) => t.input.spp > t.input.otpp)
      .map((t) => t.name)
      .sort(),
    ['Omaha', 'Wofford'],
  );
  assert(
    trialEngine(2025, 'steals')
      .snapshot()
      .teams.every((t) => t.input.spp <= t.input.otpp),
  );
});
test('direction test changes modern résumé only and has no legacy branch', () => {
  assert.throws(() => trialEngine(2019, 'rank'));
  const ref = openField(2026).snapshot().teams;
  const test = trialEngine(2026, 'rank').snapshot().teams;
  reconstruct(test, 2026, true);
  assert(test.some((r, i) => r.tier !== ref[i].tier));
  assert(test.every((r, i) => r.raw === ref[i].raw));
});
test('turnover lookup is zero in matchup only, no baseline drift', () => {
  const e = openField(2026),
    teams = e.snapshot().teams;
  assert(teams.every((t) => t.turnoverRead === 0 && t.z.opp_to === t.turnoverSource));
  assert(teams.some((t) => t.turnoverSource !== 0));
  const ref = replay(2026, e),
    t = runTest(2026, 'turnover', ref);
  assert(t.ledger.filter((r) => r.model === 'baseline').every((r) => r.old.delta === r.trial.delta));
  assert.equal(
    t.ledger.filter((r) => r.model === 'control' && r.mode === 'locked' && r.trial.pick !== r.old.pick)
      .length,
    8,
  );
});
