'use strict';
// A team index identifies a school. A position identifies one of the 64
// main-bracket slots. An Opening Round pair shares that position.
function bracketLayout(slots, bids = new Map()) {
  const sources = [],
    positions = [],
    opening = [];
  const entrants = slots.map((occupants, position) => {
    for (const team of occupants) positions[team] = position;
    if (occupants.length === 1) return { team: occupants[0] };
    opening.push(position);
    return { winner: sources.push(occupants.map((team) => ({ team }))) - 1 };
  });
  const rounds = ['Round of 64', 'Round of 32', 'Sweet 16', 'Elite Eight', 'Final Four', 'Championship'];
  const starts = [];
  if (opening.length) {
    rounds.unshift('Opening Round');
    starts.push(0);
  }
  let field = entrants;
  while (field.length > 1) {
    starts.push(sources.length);
    const next = [];
    for (let i = 0; i < field.length; i += 2) {
      next.push({ winner: sources.push([field[i], field[i + 1]]) - 1 });
    }
    field = next;
  }
  const meeting = (a, b) => {
    const distance = positions[a] ^ positions[b];
    return distance === 0 ? 0 : Math.floor(Math.log2(distance)) + Number(opening.length > 0);
  };
  return { sources, starts, rounds, meeting, opening, bids };
}

function buildModel([teams, original, pairs, layout]) {
  const names = Object.keys(teams),
    info = Object.values(teams);
  const { sources, starts, rounds, meeting, opening, bids } =
    layout || bracketLayout(names.map((_, i) => [i]));
  const round = (i) => starts.findLastIndex((s) => s <= i);
  const channelNames = [
    'Perimeter variance',
    'Rim access',
    'Rebounding',
    'Turnover pressure',
    'Foul pressure',
  ];
  const byPair = (a, b) => pairs[Math.min(a, b) + '-' + Math.max(a, b)];
  function game(a, b) {
    const v = byPair(a, b);
    if (!v) throw Error('Unavailable matchup');
    const flip = a > b,
      sign = flip ? -1 : 1;
    const model = v.at(-1);
    const [left, right] = flip ? [model.b, model.a] : [model.a, model.b];
    const delta = left.total - right.total,
      gap = left.baseline - right.baseline;
    const seedGap = left.seed - right.seed,
      resumeGap = left.resume - right.resume;
    const probabilities = flip
      ? [model.probabilityB, model.probabilityA]
      : [model.probabilityA, model.probabilityB];
    const edges = v.slice(6, -1).map((e) => (e === 0 ? 0 : e * sign));
    const leader = (x) => (x > 0 ? a : x < 0 ? b : null);
    return {
      a,
      b,
      base: leader(gap),
      pick: leader(delta),
      components: [left, right],
      scores: [left.total, right.total],
      baselines: [left.baseline, right.baseline],
      gap,
      delta,
      seedGap,
      resumeGap,
      shift: seedGap + resumeGap,
      probabilities,
      vol: v[4],
      tier: v[5],
      edges,
    };
  }
  function branch(previous, changes, prior = {}) {
    const tree = [],
      dropped = [];
    const resolve = (source) => source.team ?? tree[source.winner][2];
    for (let i = 0; i < sources.length; i++) {
      const [left, right] = sources[i],
        a = resolve(left),
        b = resolve(right),
        choice = changes[i];
      if (choice !== undefined && choice !== a && choice !== b) dropped.push(i);
      const old = previous[i];
      if (old && old[0] === a && old[1] === b && prior[i] === choice) {
        tree.push(old);
        continue;
      }
      const p = choice !== undefined && (choice === a || choice === b) ? choice : game(a, b).pick;
      if (p === null) throw Error('An exact tie leaves the projected bracket unresolved.');
      tree.push(old && old[0] === a && old[1] === b && old[2] === p ? old : [a, b, p]);
    }
    return { tree, dropped };
  }
  const path = (tree, t) =>
    tree.flatMap(([a, b, p], i) =>
      a === t || b === t ? [{ i, other: a === t ? b : a, win: p === t, g: game(t, a === t ? b : a) }] : []
    );
  // Run just the preliminary games, without projecting or advancing a winner.
  function openingRound() {
    return opening.map((position, i) => {
      const [a, b] = sources[i].map((s) => s.team);
      const result = game(a, b);
      const [seed, region] = info[a];
      const bid = bids.get(region[0] + seed) ?? null;
      return {
        round: 'Opening',
        slot: i,
        position,
        nextSlot: opening.length + Math.floor(position / 2),
        region,
        seed,
        bid,
        teamA: names[a],
        teamB: names[b],
        winner: result.pick === null ? null : names[result.pick],
        delta: result.delta,
        volatility: result.vol,
      };
    });
  }
  const slotFor = (tree, a, b) => tree.findIndex(([x, y]) => (x === a && y === b) || (x === b && y === a));
  return {
    names,
    info,
    original,
    sources,
    rounds,
    starts,
    round,
    channelNames,
    game,
    branch,
    path,
    meeting,
    slotFor,
    openingRound,
  };
}
if (typeof module !== 'undefined') module.exports = buildModel;
