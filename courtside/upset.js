'use strict';

// Read-only scouting rules. Rank the entire loaded field once, including
// Opening Round entrants. A tie at a cutoff qualifies on either side.
const UPSET_THRESHOLD = 20;
function createUpsetWatch({ names, info }, stats) {
  const quarter = names.length / 4,
    half = names.length / 2;
  const ranks = names.map(() => ({}));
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
    const column = names.map((name) => stats[name]?.[key]);
    if (!column.every(Number.isFinite)) continue; // Skip rules needing an incomplete column.
    column.forEach((v, i) => {
      ranks[i][key] = {
        high: 1 + column.filter((x) => x > v).length,
        low: 1 + column.filter((x) => x < v).length,
      };
    });
  }

  // Only ranks are team properties. All paths and their signed support belong
  // to the current pair, never to a winner or to a slot in the bracket.
  function pathsFor(g, team, opponent) {
    const d = ranks[team],
      f = ranks[opponent];
    const [perimeter, rim, boards, pressure] = g.edges.map((e) => e * (team === g.a ? 100 : -100));
    const paths = [];
    const add = (id, family, channel, units) => {
      if (Number.isFinite(units)) paths.push({ id, family, channel, units });
    };
    // Channel indices follow buildModel. Only the corresponding edge counts.
    // The poor-shooting rule already requires pressure at the elevated level.
    if (d.oppTo?.high <= quarter) {
      if (f.threePct?.low <= quarter && pressure >= UPSET_THRESHOLD) add('F', 'pressure', 3, pressure);
      if (f.to?.high <= half) add('P', 'pressure', 3, pressure);
    }
    if (d.oppEfg?.low <= quarter && d.blocks?.high <= half && f.threePoints?.low <= half)
      add('D', 'defense', 1, rim);
    if (f.oppThree?.high <= half) {
      if (d.threePct?.high <= quarter && d.three?.high <= half) add('T', 'threes', 0, perimeter);
      if (d.three?.high <= quarter && d.threePct?.high <= half) add('V', 'threes', 0, perimeter);
    }
    if (d.extra?.high <= quarter && f.extra?.low <= half)
      add('E', 'chances', pressure >= boards ? 3 : 2, Math.max(pressure, boards));
    return paths.sort((x, y) => y.units - x.units);
  }
  function inspect(g) {
    const a = info[g.a]?.[0],
      b = info[g.b]?.[0];
    if (
      !Number.isInteger(a) ||
      !Number.isInteger(b) ||
      g.a === g.b ||
      !g.edges ||
      g.edges.length !== 5 ||
      !g.edges.every(Number.isFinite)
    )
      return null;
    if (a === b) {
      // A common seed has no underdog. Evaluate both directions independently,
      // including when neither meets a path rule. Order is purely alphabetical.
      const sides = [g.a, g.b]
        .sort((x, y) => names[x].localeCompare(names[y]))
        .map((team) => {
          const paths = pathsFor(g, team, team === g.a ? g.b : g.a);
          return { team, paths, elevated: paths[0]?.units >= UPSET_THRESHOLD };
        });
      return { sameSeed: true, sides, elevated: sides.some((side) => side.elevated) };
    }
    if (g.pick == null) return null;
    // Seed order defines the upset, even when MI already picks the worse seed.
    const [dog, favorite] = a > b ? [g.a, g.b] : [g.b, g.a];
    const paths = pathsFor(g, dog, favorite);
    return paths.length ? { dog, favorite, paths, elevated: paths[0].units >= UPSET_THRESHOLD } : null;
  }
  // Share the existing field ranks with the explanation without reranking.
  inspect.rank = (team, key) => ranks[team][key].high;
  return inspect;
}

// Keep the cue in its existing location. Only the wording depends on the pick.
function createUpsetView({ model, stats, button, icon, modal, disclosures }) {
  const inspect = createUpsetWatch(model, stats);
  const { names, info } = model;
  const areas = [
    'three-point shooting',
    'scoring inside',
    'rebounding',
    'forcing turnovers',
    'getting to the line',
  ];
  const actions = [
    'Find open threes',
    'Protect the rim',
    'Win the rebounding battle',
    'Pressure the ball',
    'Get to the line',
  ];
  const ordinals = new Intl.PluralRules('en', { type: 'ordinal' });
  function rank(t, key) {
    const n = inspect.rank(t, key);
    const suffix = { one: 'st', two: 'nd', few: 'rd', other: 'th' };
    return n + suffix[ordinals.select(n)];
  }
  function cue(w, pick) {
    let text, label;
    if (w.sameSeed) {
      text = 'Keys to the matchup';
      label = text + ' for ' + w.sides.map((s) => names[s.team]).join(' and ');
    } else if (pick === w.dog) {
      text = 'MI picks the upset';
      label = text + ', ' + names[w.dog] + ' over ' + names[w.favorite];
    } else if (w.elevated) {
      text = 'Upset watch';
      label = text + ' for ' + names[w.dog];
    } else {
      text = 'How ' + names[w.dog] + ' could win';
      label = text;
    }
    return button(
      'upset',
      icon(w.sameSeed ? 'chart' : 'route') + '<span>' + text + '</span>' + icon('next'),
      'upsetCue',
      'aria-haspopup="dialog" aria-label="' + label + '"'
    );
  }

  function forecast(g) {
    const tied = g.pick === null;
    const pick = tied ? 'MI makes no pick' : 'MI picks ' + names[g.pick];
    const chance = tied
      ? 'Each team has a 50% chance to win'
      : miFormatProbability(g.probabilities[g.pick === g.a ? 0 : 1]) + ' chance to win';
    return '<p class="upsetPick"><strong>' + pick + '</strong><span>' + chance + '</span></p>';
  }

  function comparison(team, other, { channel, units }) {
    const area = areas[channel];
    if (!units) return 'MI rates the teams even at ' + area + '.';
    const amount =
      Math.abs(units) < UPSET_THRESHOLD && Number(Math.abs(units).toFixed(1)) === UPSET_THRESHOLD
        ? 'just under ' + UPSET_THRESHOLD
        : Readout.amount(units / 100);
    return (
      'MI gives ' +
      names[units > 0 ? team : other] +
      ' the edge in ' +
      area +
      ' (<strong>' +
      amount +
      '</strong> on MI’s scale).'
    );
  }

  // Each story pairs a play to watch with the supporting numbers on demand.
  // A strong season statistic can still meet a tougher opponent in this game.
  function story(g, team, other, paths, p) {
    const x = names[team],
      y = names[other];
    const a = (key) => valueText(key, stats[x][key]),
      b = (key) => valueText(key, stats[y][key]);
    const has = (id) => paths.some((path) => path.id === id);
    const chances = () =>
      x +
      ' averaged <strong>' +
      a('extra') +
      ' extra scoring chances per game</strong>' +
      (stats[y].extra < 0
        ? '. ' +
          y +
          ' averaged <strong>' +
          (stats[y].extra > -0.05 ? 'less than 0.1' : valueText('extra', -stats[y].extra)) +
          ' fewer</strong> than its opponents.'
        : ', compared with <strong>' + b('extra') + ' for ' + y + '</strong>.');
    const chanceRanks = () =>
      x +
      ' ranked ' +
      rank(team, 'extra') +
      ' of ' +
      names.length +
      ' in extra scoring chances. ' +
      y +
      ' ranked ' +
      rank(other, 'extra') +
      '.';
    const counter = p.units < 0 ? ' MI gives ' + y + ' the edge in ' + areas[p.channel] + '.' : '';
    let heading, body, numbers;
    const extra = [];
    switch (p.family) {
      case 'pressure':
        heading = 'Force ' + y + ' into turnovers';
        body =
          x +
          ' forced turnovers on <strong>' +
          a('oppTo') +
          ' of opposing possessions</strong>. ' +
          (has('F')
            ? 'If ' + x + ' turns those stops into a lead, ' + y + ' may struggle to catch up from three.'
            : y +
              ' gave the ball away on <strong>' +
              b('to') +
              '</strong> of its possessions. A steal could start a fast break.') +
          counter;
        numbers =
          x +
          ' ranked ' +
          rank(team, 'oppTo') +
          ' of ' +
          names.length +
          ' in forcing turnovers.' +
          (has('F')
            ? ' ' +
              y +
              ' made <strong>' +
              b('threePct') +
              '</strong> of its threes, in the bottom quarter of the field.'
            : '') +
          (has('P')
            ? ' ' +
              y +
              ' ranked in the bottom half for protecting the ball' +
              (has('F') ? ' (turnovers on ' + b('to') + ' of its possessions).' : '.')
            : '');
        if (paths.some((path) => path.id === 'E' && path.channel === p.channel))
          extra.push(chances() + ' ' + chanceRanks());
        break;
      case 'defense':
        heading = 'Make ' + y + ' work inside';
        body =
          x +
          ' ranked <strong>' +
          rank(team, 'blocks') +
          ' of ' +
          names.length +
          ' in block rate</strong>. ' +
          y +
          ' got <strong>' +
          b('threePoints') +
          ' of its points from threes</strong>. Forcing ' +
          y +
          ' to shoot from outside could help.' +
          counter;
        numbers =
          x +
          ' had a block rate of ' +
          a('blocks') +
          '. Opponents had an effective shooting percentage of ' +
          a('oppEfg') +
          ', which gives extra credit for made threes. That put ' +
          x +
          ' in the top quarter for defending shots.';
        break;
      case 'threes':
        heading = 'Get good looks from three';
        body =
          x +
          ' made <strong>' +
          a('threePct') +
          ' of its threes</strong>. Against ' +
          y +
          ', opponents took <strong>' +
          b('oppThree') +
          ' of their shots</strong> from three. That could give ' +
          x +
          ' room to shoot.' +
          counter;
        numbers =
          x +
          ' took ' +
          a('three') +
          ' of its shots from three. Among ' +
          names.length +
          ' teams, it ranked ' +
          rank(team, 'three') +
          ' in how often it shot threes and ' +
          rank(team, 'threePct') +
          ' in accuracy.';
        break;
      case 'chances': {
        const turnovers = p.channel === 3;
        const boards = g.edges[2] * (team === g.a ? 1 : -1);
        heading =
          p.units <= 0
            ? 'Find extra shots'
            : turnovers
              ? 'Force ' + y + ' into turnovers'
              : 'Win the rebounding battle';
        body = chances() + ' ';
        if (p.units <= 0)
          body +=
            p.units < 0
              ? y + ' has the edge in both rebounding and forcing turnovers.'
              : 'A steal or an offensive rebound could make the difference.';
        else if (turnovers)
          body +=
            boards < 0
              ? y +
                ' has the edge on the boards, so ' +
                x +
                ' may need to force turnovers to get those extra shots.'
              : 'A steal could deny ' + y + ' a shot and give ' + x + ' a fast break.';
        else body += 'An offensive rebound could give ' + x + ' a second shot after a miss.';
        numbers =
          chanceRanks() +
          ' ' +
          (turnovers
            ? x +
              ' forced turnovers on ' +
              a('oppTo') +
              ' of opposing possessions, compared with ' +
              b('oppTo') +
              ' for ' +
              y +
              '.'
            : x + ' grabbed ' + a('orb') + ' of its own misses. ' + y + ' grabbed ' + b('orb') + '.');
        break;
      }
    }
    return { heading, body, numbers: [numbers, ...extra] };
  }

  function equalSeeds(g, w, stage) {
    // When the same matchup comes up twice, show the other team's best counter.
    const [left, right] = w.sides.map((side) => side.paths[0]);
    const shared = left && right && left.channel === right.channel;
    const details = [];
    const sections = w.sides
      .map(({ team, paths }) => {
        const other = team === g.a ? g.b : g.a,
          lead = paths[0];
        let heading, body;
        if (lead && (!shared || lead.units > 0)) {
          const play = story(g, team, other, paths, lead);
          heading = actions[lead.channel];
          body = play.body;
          details.push(...play.numbers, comparison(team, other, lead));
        } else {
          const i = Readout.biggest(g, team);
          if (i < 0) {
            heading = 'Keep it close';
            body = 'MI sees no advantage for ' + names[team] + ' in the five areas it compares.';
          } else {
            const x = names[team],
              y = names[other];
            const a = (key) => valueText(key, stats[x][key]),
              b = (key) => valueText(key, stats[y][key]);
            heading = i === 1 ? 'Attack the basket' : actions[i];
            body = [
              x +
                ' made ' +
                a('threePct') +
                ' of its threes. Opponents shot ' +
                b('oppPct') +
                ' from three against ' +
                y +
                '.',
              x +
                ' scored ' +
                a('twoPoints') +
                ' of its points on two-pointers. Finishing inside could be crucial.',
              x + ' grabbed ' + a('orb') + ' of its own misses. Those rebounds could lead to second shots.',
              x +
                ' forced turnovers on ' +
                a('oppTo') +
                ' of opposing possessions. A steal could start a fast break.',
              x +
                ' took ' +
                a('ft') +
                ' free throws per 100 shots. Drawing fouls could help when shots aren’t falling.',
            ][i];
            const edge = comparison(team, other, { channel: i, units: Math.abs(g.edges[i]) * 100 });
            details.push(Readout.evidence(g, i, names, stats, edge));
          }
        }
        return (
          '<section class="upsetStory equalSide"><h3>' +
          names[team] +
          ' · ' +
          heading +
          '</h3><p>' +
          body +
          '</p></section>'
        );
      })
      .join('');
    if (!details.length) details.push('The teams are even in all five areas.');
    modal(
      'Keys to the matchup',
      sections +
        forecast(g) +
        disclosures([['See the numbers', details.map((text) => '<p>' + text + '</p>').join('')]]),
      {
        kind: 'upset',
        kicker: stage + ' · No. ' + info[g.a][0] + ' seeds',
        symbol: 'chart',
        foot: button('close', 'Done', 'solid'),
      }
    );
  }

  function open(g, stage) {
    const w = inspect(g);
    if (!w) return;
    if (w.sameSeed) return equalSeeds(g, w, stage);
    const { dog, favorite, paths } = w;
    const picked = g.pick === dog;
    const title =
      picked && paths[0].units > 0
        ? 'Where ' + names[dog] + ' has an edge'
        : 'How ' + names[dog] + ' could beat ' + names[favorite];
    // Several rules can point to the same play. Keep all their evidence together.
    const distinct = paths.filter((p, i, list) => list.findIndex((x) => x.channel === p.channel) === i);
    const plays = distinct.map((p) => story(g, dog, favorite, paths, p));
    const [lead, ...others] = plays;
    const folds = others.map(({ heading, body }) => [heading, '<p>' + body + '</p>']);
    const readings = distinct.map((p) => comparison(dog, favorite, p));
    const threshold = picked
      ? 'MI highlights advantages of ' + UPSET_THRESHOLD + ' or more beside the pick.'
      : 'Upset watch starts at ' + UPSET_THRESHOLD + ' in favor of ' + names[dog] + '.';
    folds.push([
      'See the numbers',
      [...plays.flatMap((s) => s.numbers), ...readings, threshold]
        .map((text) => '<p>' + text + '</p>')
        .join(''),
    ]);
    const matchup =
      'No. ' +
      info[dog][0] +
      ' vs No. ' +
      info[favorite][0] +
      (picked && paths[0].units > 0 ? ' ' + names[favorite] : '');
    modal(
      title,
      '<div class="upsetStory"><h3>' +
        lead.heading +
        '</h3><p>' +
        lead.body +
        '</p></div>' +
        forecast(g) +
        disclosures(folds),
      {
        kind: 'upset',
        kicker: stage + ' · ' + matchup,
        symbol: 'route',
        foot: button('close', 'Done', 'solid'),
      }
    );
  }
  return { inspect, cue, open, areas };
}
