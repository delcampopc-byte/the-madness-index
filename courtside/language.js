'use strict';
// Presentation only. Keep the five diagnostic edges separate from the forecast.
const Readout = (() => {
  const leanBands = [
    [0.25, 'Minimal lean'],
    [0.5, 'Very slight lean'],
    [0.75, 'Narrow lean'],
    [1, 'Slim lean'],
    [2, 'Modest lean'],
    [4, 'Clear lean'],
    [Infinity, 'Strong lean'],
  ];
  const edgeBands = [
    [0.1, 'Nearly even'],
    [0.2, 'Slight edge'],
    [0.45, 'Moderate edge'],
    [1, 'Clear edge'],
    [Infinity, 'Strong edge'],
  ];
  const classify = (v, bands, tie) =>
    !Number.isFinite(v) ? 'Unavailable' : v === 0 ? tie : bands.find(([limit]) => Math.abs(v) < limit)[1];
  const lean = (v) => classify(v, leanBands, 'Push'),
    edge = (v) => classify(v, edgeBands, 'Even');
  const subjects = ['perimeter play', 'rim access', 'rebounding', 'turnover pressure', 'foul pressure'];
  const strengths = [
    'shooting from deep',
    'finishing inside',
    'creating second chances',
    'forcing turnovers',
    'getting to the line',
  ];
  const amount = (v) =>
    Math.abs(v) > 0 && Math.abs(v) < 0.0005 ? 'less than 0.1' : (100 * Math.abs(v)).toFixed(1);
  function biggest(g, t) {
    const edges = g.edges.map((v) => v * (g.a === t ? 1 : -1));
    const max = Math.max(...edges);
    return max > 0 ? edges.indexOf(max) : -1;
  }
  function channel(g, i, n) {
    const v = g.edges[i],
      t = n[v > 0 ? g.a : g.b],
      subject = subjects[i];
    if (v === 0) return 'Both teams are even on ' + subject + '.';
    if (Math.abs(v) < 0.1)
      return (
        'The teams are nearly even on ' + subject + '. ' + t + ' has a diagnostic edge of ' + amount(v) + '.'
      );
    return (
      t + ' has a ' + edge(v).toLowerCase() + ' in ' + subject + ' (' + amount(v) + ' diagnostic units).'
    );
  }
  // Explain the three weighted terms using unrounded values.
  function scoringStory(g, n) {
    const before =
      g.base === null
        ? 'The weighted baselines are even.'
        : n[g.base] + ' leads by ' + amount(g.gap) + ' MI on the weighted baseline.';
    if (g.pick === null) return [before, 'The final scores are tied. MI makes no pick.'];
    if (g.shift === 0) return [before, 'Seed and résumé leave that gap unchanged.'];
    const target = g.shift > 0 ? g.a : g.b;
    const effect =
      g.base === null
        ? 'put ' + n[g.pick] + ' ahead'
        : g.base !== g.pick
          ? 'flip the pick to ' + n[g.pick]
          : target === g.pick
            ? 'extend that lead'
            : 'narrow that lead';
    return [before, 'Seed and résumé ' + effect + '.'];
  }
  function summary(g, n) {
    if (g.pick === null) return 'Both teams have a 50% chance to win. MI makes no pick.';
    const w = g.pick,
      sign = w === g.a ? 1 : -1;
    const gaps = [g.gap, g.seedGap, g.resumeGap].map((v) => v * sign);
    const largest = Math.max(...gaps);
    const main = ['weighted baseline', 'tournament seed', 'résumé'][gaps.indexOf(largest)];
    const rounded = (100 * Math.max(...g.probabilities)).toFixed(1);
    const probability = rounded === '50.0' ? 'just over 50%' : rounded + '%';
    const reason =
      gaps.indexOf(largest) === gaps.lastIndexOf(largest)
        ? 'Its largest advantage comes from its ' + main + '.'
        : 'The largest contributions to the lead are tied.';
    return (
      n[w] + ' leads by ' + amount(g.delta) + ' MI with a win probability of ' + probability + '. ' + reason
    );
  }
  function inputDifference(key, x, y) {
    if (!Number.isFinite(x) || !Number.isFinite(y)) return 'Unavailable';
    const d = Math.abs(Math.round(x * 1000) - Math.round(y * 1000)) / 10;
    if (!d) return 'Equal';
    const suffix = ['ft', 'oppFt'].includes(key)
      ? ' per 100 shots'
      : ' percentage point' + (d === 1 ? '' : 's');
    return d.toFixed(1) + suffix;
  }
  function evidence(g, i, n, stats, intro = channel(g, i, n)) {
    if (g.edges[i] === 0) return channel(g, i, n);
    const w = g.edges[i] > 0 ? g.a : g.b,
      other = w === g.a ? g.b : g.a;
    const keys = [
      ['three', 'threePoints', 'oppThree', 'oppPct'],
      ['two', 'blocks', 'twoPoints', 'efg', 'oppEfg'],
      ['orb', 'drb'],
      ['to', 'oppTo', 'steal'],
      ['ft', 'oppFt', 'ftPoints'],
    ][i];
    const down = ['oppThree', 'oppPct', 'oppEfg', 'to', 'oppFt'];
    const descriptions = {
      three: 'share of shots taken from three',
      threePoints: 'share of points from threes',
      oppThree: 'share of opponent shots from deep',
      oppPct: 'opponent three-point accuracy',
      two: 'accuracy on unblocked twos',
      blocks: 'block rate',
      twoPoints: 'share of points on twos',
      efg: 'effective field goal percentage',
      oppEfg: 'opponent effective field goal percentage',
      orb: 'offensive rebound rate',
      drb: 'defensive rebound rate',
      to: 'turnover rate',
      oppTo: 'rate of turnovers forced',
      steal: 'steals per possession',
      ft: 'free throw attempts',
      oppFt: 'opponent free throw attempts',
      ftPoints: 'share of points from the line',
    };
    const x = stats[n[w]],
      y = stats[n[other]],
      key = keys.find((k) => (x[k] - y[k]) * (down.includes(k) ? -1 : 1) > 0);
    if (!key) return intro + ' This reading reflects both teams’ offensive and defensive rates together.';
    const gap = inputDifference(key, x[key], y[key]);
    if (key === 'ft' || key === 'oppFt')
      return (
        intro +
        ' ' +
        (key === 'oppFt' ? n[w] + ' allowed ' : n[w] + ' attempted ') +
        gap.split(' ')[0] +
        (key === 'oppFt' ? ' fewer' : ' more') +
        ' free throws per 100 shots than ' +
        n[other] +
        '.'
      );
    const direction = down.includes(key) ? 'lower' : 'higher';
    const barely = Math.abs(x[key] - y[key]) < 0.00999 ? 'only ' : '';
    return (
      intro +
      ' ' +
      n[w] +
      '’s ' +
      descriptions[key] +
      ' ' +
      (key === 'steal' ? 'were' : 'was') +
      ' ' +
      barely +
      gap +
      ' ' +
      direction +
      ' than ' +
      n[other] +
      '’s.'
    );
  }
  return {
    leanBands,
    edgeBands,
    lean,
    edge,
    channel,
    summary,
    scoringStory,
    evidence,
    inputDifference,
    biggest,
    amount,
    subjects,
    strengths,
  };
})();
if (typeof module !== 'undefined') module.exports = Readout;
