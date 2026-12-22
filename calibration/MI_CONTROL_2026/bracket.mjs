import assert from 'node:assert/strict';

export const rounds = ['R64', 'R32', 'S16', 'E8', 'F4', 'Champ'];
const regions = ['East', 'South', 'Midwest', 'West'];
const seeds = [1, 16, 8, 9, 5, 12, 4, 13, 6, 11, 3, 14, 7, 10, 2, 15];

export function fieldOrder(teams) {
  assert.equal(teams.length, 64);
  assert.equal(new Set(teams.map(t => t.name)).size, 64, 'Duplicate team');
  return regions.flatMap(region => seeds.map(seed => {
    const entry = teams.filter(t => t.seed === seed && t.region === region);
    assert.equal(entry.length, 1, `Expected one ${region} ${seed}`);
    return entry[0].name;
  }));
}

export function bracket({ teams, score }, pickKey, actual = null) {
  let field = fieldOrder(teams);
  const games = [];
  for (const [index, round] of rounds.entries()) {
    const next = [];
    for (let i = 0; i < field.length; i += 2) {
      const a = field[i], b = field[i + 1];
      const slot = `${round}-${i / 2 + 1}`;
      const game = {
        slot, round, region: index < 4 ? regions[Math.floor(i * 4 / field.length)] : 'National',
        predecessors: index ? [i + 1, i + 2].map(n => `${rounds[index - 1]}-${n}`) : [],
        ...score(a, b, round)
      };
      game.pick = game[pickKey];
      if (actual) {
        const row = actual[games.length];
        assert.deepEqual([row.round, row.team_A, row.team_B], [round, a, b], slot);
        assert([a, b].includes(row.actual_winner), slot);
        next.push(row.actual_winner);
      } else {
        assert.notEqual(game.pick, 'Push', `${slot}: Push, bracket unresolved. No tiebreak selected.`);
        next.push(game.pick);
      }
      games.push(game);
    }
    field = next;
  }
  return games;
}

export function evaluate(games, actual, locked = true) {
  assert.equal(games.length, 63);
  return games.map((game, i) => {
    const row = actual[i];
    const correct = Number(game.pick === row.actual_winner);
    const mismatch = row.team_A !== game.team_A || row.team_B !== game.team_B;
    return {
      ...game, actual_A: row.team_A, actual_B: row.team_B, actual_winner: row.actual_winner,
      opponent_mismatch: mismatch, margin_A_minus_B: mismatch ? null : Number(row.margin_A_minus_B),
      correct, points: locked ? correct * 2 ** rounds.indexOf(game.round) : null
    };
  });
}
