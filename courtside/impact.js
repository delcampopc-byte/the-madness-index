'use strict';
// An impact comparison changes one Opening Round game at a time. All opponents
// arriving from other branches come from the same working bracket.
function buildImpact({ original, sources, starts, round, game, openingRound }) {
  const games = openingRound();
  const parent = new Map();
  sources.forEach((pair, i) => {
    for (const source of pair) if (source.winner !== undefined) parent.set(source.winner, i);
  });
  const feeders = (i) => sources[i].flatMap((s) => (s.winner === undefined ? [] : [s.winner]));
  const byTeam = new Map();
  for (const { slot, nextSlot } of games) {
    for (const { team } of sources[slot]) byTeam.set(team, slot);
    for (const { team } of sources[nextSlot]) if (team !== undefined) byTeam.set(team, slot);
  }
  function linked(a, b, stage) {
    const slot = byTeam.get(a);
    if (slot === undefined) return [];
    if (b === undefined) return [slot];
    if (
      stage === 0 &&
      byTeam.get(b) === slot &&
      original[slot].slice(0, 2).includes(a) &&
      original[slot].slice(0, 2).includes(b)
    )
      return [slot];
    const next = games[slot].nextSlot;
    return stage === 1 && games[byTeam.get(b)]?.nextSlot === next ? feeders(next) : [];
  }
  // The two MI paths deliberately ignore overrides *on* this path. A model
  // recommendation changing and a person's pick becoming impossible differ.
  function compare(tree, slot) {
    const [a, b, current] = tree[slot];
    const rows = [];
    let winners = [a, b],
      from = slot;
    while (parent.has(from)) {
      const i = parent.get(from);
      const side = sources[i][0].winner === from ? 0 : 1;
      const opponent = tree[i][1 - side];
      const pairs = winners.map((t) => (side ? [opponent, t] : [t, opponent]));
      const picks = pairs.map((pair) => game(...pair).pick);
      const status = picks.includes(null) ? 'push' : picks[0] === picks[1] ? 'same' : 'dependent';
      rows.push({ i, opponent, pairs, picks, status });
      if (status !== 'dependent') break;
      winners = picks;
      from = i;
    }
    return { slot, a, b, current, other: current === a ? b : a, rows };
  }
  // Only follow changed winners. Preserve every viable pick by default, even
  // when it originally came from MI. Reproduce the copy using ordinary edits.
  function preview(tree, changes, outcomes, choices = {}) {
    const copy = tree.slice(),
      edits = { ...changes },
      affected = [],
      pending = new Set();
    const setWinner = (i, x, y, pick, mi) => {
      if (pick === mi && changes[i] !== pick) delete edits[i];
      else edits[i] = pick;
      copy[i] = [x, y, pick];
      if (pick !== tree[i][2] && parent.has(i)) pending.add(parent.get(i));
    };
    const changed = [];
    for (const [key, pick] of Object.entries(outcomes)) {
      const i = Number(key);
      if (!games[i] || !tree[i].slice(0, 2).includes(pick)) throw Error('Invalid Opening Round winner');
      const [x, y, old] = tree[i];
      if (old === pick) continue;
      changed.push({ i, old, pick });
      setWinner(i, x, y, pick, game(x, y).pick);
    }
    const resolve = (s) => s.team ?? copy[s.winner][2];
    // Slot order is topological, including where multiple results converge.
    for (let i = starts[1]; i < tree.length; i++) {
      if (!pending.has(i)) continue;
      const [x, y] = sources[i].map(resolve);
      const [a, b, old] = tree[i],
        mi = game(x, y).pick;
      const valid = old === x || old === y;
      const choice = choices[i];
      const pick = [x, y].includes(choice) ? choice : valid && (mi !== null || changes[i] === old) ? old : mi;
      const status = !valid
        ? 'invalid'
        : mi === null
          ? 'push'
          : mi !== old && game(a, b).pick !== mi
            ? 'review'
            : 'same';
      affected.push({ i, x, y, old, mi, pick, status });
      if (pick === null) break; // No automatic advancement through an exact tie.
      setWinner(i, x, y, pick, mi);
    }
    const blocked = affected.some((row) => row.pick === null);
    const count = changed.length + affected.filter((row) => row.pick !== row.old).length;
    return { copy, edits, affected, changed, blocked, count };
  }
  function report(tree, changes) {
    return games.map(({ slot }) => {
      const result = compare(tree, slot);
      const { affected } = preview(tree, changes, { [slot]: result.other });
      const invalid = affected.some((row) => row.status === 'invalid');
      const review = affected.some((row) => row.status === 'review');
      const status = invalid ? 'invalid' : result.rows[0].status;
      return { ...result, affected, invalid, review, status, attention: status !== 'same' || review };
    });
  }
  // Provide reverse links only for a changed recommendation or a personal
  // pick requiring attention. Do not flag the game where the paths rejoin.
  function downstream(rows, i) {
    return rows.flatMap(({ slot, rows: path, affected }) => {
      const proposed = affected.find((step) => step.i === i);
      const forecast = path.find((step) => step.i === i);
      const status = proposed && proposed.status !== 'same' ? proposed.status : forecast?.status;
      return !status || status === 'same' ? [] : [{ slot, status, forecast, proposed }];
    });
  }
  function counts(rows) {
    return starts
      .slice(1)
      .map(
        (_, index) =>
          rows.filter((item) =>
            item.rows.some((row) => round(row.i) === index + 1 && row.status === 'dependent')
          ).length
      );
  }
  return { games, linked, compare, preview, report, downstream, counts, feeders };
}
if (typeof module !== 'undefined') module.exports = buildImpact;
