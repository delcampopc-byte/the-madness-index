'use strict';

// The results view consumes the same unrounded comparison as the bracket.
// Gap magnitudes identify the school each term helps. Arithmetic is from
// the pick's perspective, or the first team's perspective on an exact tie.
function createResults({ model, button, icon, logo, gauge, disclosures, signed, stats, upset }) {
  const { names, info, channelNames, game, round, rounds } = model;
  const label = (text) => '<span class="micro">' + text + '</span>';
  const magnitude = (value) => signed(Math.abs(value) * 100, 1).replace(/^\+/, '');
  const probability = (g) =>
    g.pick === null ? '50%' : miFormatProbability(g.probabilities[g.pick === g.a ? 0 : 1]);

  function reason(g) {
    if (g.pick === null) return '<strong>Push.</strong> The full scores are tied. MI makes no pick.';
    const w = g.pick,
      other = w === g.a ? g.b : g.a;
    const terms = [g.gap, g.seedGap, g.resumeGap].map((v) => (w === g.a ? v : -v));
    const lead = g.vol === 100 ? 'Almost a toss-up' : Readout.tilt(g.delta);
    const same = info[g.a][0] === info[g.b][0] ? 'Both teams are No. ' + info[g.a][0] + ' seeds. ' : '';
    const largest = Math.max(...terms),
      first = terms.indexOf(largest);
    const factors = ['weighted baseline', 'seed', 'résumé'];
    const advantages = factors.filter((_, i) => terms[i] > 0);
    const list = (items) => (items.length === 3 ? 'weighted baseline, seed and résumé' : items.join(' and '));
    let why;
    if (terms[0] < 0) {
      why =
        names[w] +
        '’s ' +
        list(advantages) +
        ' ' +
        (advantages.length > 1 ? 'overcome' : 'overcomes') +
        ' ' +
        names[other] +
        '’s baseline lead.';
    } else if (advantages.length === 1) {
      why = names[w] + ' has the edge in ' + advantages[0] + '.';
    } else if (first !== terms.lastIndexOf(largest)) {
      why =
        names[w] +
        ' has matching advantages in ' +
        list(factors.filter((_, i) => terms[i] === largest)) +
        '.';
    } else {
      why =
        names[w] +
        '’s biggest edge comes from its ' +
        factors[first] +
        ' (' +
        Readout.amount(largest) +
        ' MI).';
    }
    return '<strong>' + lead + '.</strong> ' + same + why;
  }

  function forecast(g, cue = '') {
    const pick = g.pick === null ? 'Push' : names[g.pick];
    const hint = 'Higher means a closer call';
    return (
      '<div class="summary forecast">' +
      button(
        'metric3',
        (g.pick === null ? '' : logo(g.pick)) + '<span>' + label('MI pick') + ' <b>' + pick + '</b></span>',
        'forecastWinner',
        'aria-description="Inspect the final gap"'
      ) +
      '<div class="forecastPct">' +
      label('Win probability') +
      '<b>' +
      probability(g) +
      '</b></div>' +
      '<div class="forecastReason">' +
      reason(g) +
      cue +
      '</div>' +
      button(
        'vol',
        gauge(g.vol) +
          '<span>' +
          label('Volatility') +
          '<b>' +
          g.tier +
          '</b>' +
          '<span class="sr">' +
          g.vol +
          ' of 100.</span><small>' +
          hint +
          '</small></span>' +
          icon('next'),
        'forecastGauge',
        'aria-description="Uncertainty about the winner. Learn more"'
      ) +
      '</div>'
    );
  }

  function breakdown(g) {
    const heading = g.pick === null ? 'Why MI calls a push' : 'How MI picked ' + names[g.pick];
    const rows = [
      ['Weighted baseline', g.gap, 0],
      ['Seed', g.seedGap, 1],
      ['Résumé', g.resumeGap, 2],
      ['Final Delta', g.delta, 3],
    ];
    const parts = rows
      .map(([term, value, tab], i) => {
        const t = value > 0 ? g.a : value < 0 ? g.b : null;
        const side = t === null ? 'Even' : names[t];
        const negative = t !== null && t !== (g.pick ?? g.a);
        const symbol = i === 3 ? '=' : negative ? '−' : i === 0 ? '' : '+';
        const op = symbol && i ? '<span class="operator" aria-hidden="true">' + symbol + '</span>' : '';
        const minus = negative ? '<span' + (i ? ' class="mobileMinus"' : '') + '>−</span>' : '';
        return button(
          'metric' + tab,
          op +
            label(term + icon('next')) +
            '<b>' +
            minus +
            magnitude(value) +
            ' <em>MI</em></b>' +
            '<span class="towho">' +
            (t === null ? '' : logo(t)) +
            side +
            '</span>',
          'part' + (i === 3 ? ' totalPart' : ''),
          'aria-description="' + (negative ? 'Reduces the lead. ' : '') + 'Show ' + term + ' details"'
        );
      })
      .join('');
    return (
      '<section class="panel how"><div class="blockhead"><h2>' +
      heading +
      '</h2>' +
      button(
        'math',
        icon('calc') + '<span class="wideText">Score math</span>',
        'mathTrigger',
        'aria-label="Score math" data-tip="Score math" aria-haspopup="dialog"'
      ) +
      '</div><div class="parts">' +
      parts +
      '</div></section>'
    );
  }

  function scoreMath(g) {
    const precise = (v) => (v * 100).toFixed(4).replace('-', '−');
    const rows = [
      ['Weighted Baseline MI', 'baseline'],
      ['Seed', 'seed'],
      ['Résumé', 'resume'],
      ['Final MI', 'total'],
    ];
    const table =
      '<table class="componentTable"><thead><tr><th scope="col">Score component</th>' +
      [g.a, g.b].map((t) => '<th scope="col">' + names[t] + '</th>').join('') +
      '</tr></thead><tbody>' +
      rows
        .map(
          ([name, key]) =>
            '<tr><th scope="row">' +
            name +
            '</th>' +
            g.components.map((side) => '<td>' + precise(side[key]) + '</td>').join('') +
            '</tr>'
        )
        .join('') +
      '</tbody></table>';
    const shown = g.scores.map((s) => Number((s * 100).toFixed(1)));
    const diff = Math.abs(shown[0] - shown[1]).toFixed(1);
    const delta = magnitude(g.delta);
    const changed = diff !== delta;
    const title =
      diff === '0.0' && g.pick !== null
        ? 'Why is there a pick if the scores look tied?'
        : changed
          ? 'Why ' + delta + ' MI instead of ' + diff + '?'
          : 'How MI calculates Delta';
    const gap = Math.abs(g.delta);
    let note = 'The full scores are tied. MI makes no pick.';
    if (g.pick !== null) {
      const exact = gap < 0.0000005 ? 'less than 0.0001' : precise(gap);
      note =
        'MI subtracts the full scores before rounding. The gap is ' +
        exact +
        ' MI' +
        (gap < 0.0005
          ? ', so ' + names[g.pick] + ' leads by less than 0.1 MI.'
          : ', which rounds to <strong>' + delta + ' MI</strong>.') +
        (changed && diff !== '0.0' ? ' The rounded scores differ by ' + diff + ' MI.' : '');
    }
    return (
      '<div class="mathTop">' +
      (g.pick === null ? '' : logo(g.pick)) +
      '<div>' +
      label('MI pick') +
      '<b>' +
      (g.pick === null ? 'Push' : names[g.pick]) +
      '</b></div><div>' +
      label('Final Delta') +
      '<b>' +
      delta +
      ' MI</b></div></div>' +
      table +
      '<div class="mathNote"><h3>' +
      title +
      '</h3><p>' +
      note +
      '</p></div>' +
      '<p class="mathLast">' +
      icon('info') +
      'Delta measures the gap between MI scores. It doesn’t predict the margin on the court.</p>'
    );
  }

  function styleSummary(g) {
    const counts = [g.edges.filter((v) => v > 0).length, g.edges.filter((v) => v < 0).length];
    if (counts[0] === counts[1])
      return counts[0]
        ? 'Each team leads in ' + counts[0] + ' of five areas.'
        : 'All five comparisons are even.';
    const leader = counts[0] > counts[1] ? g.a : g.b;
    const desc = [
      'on the perimeter',
      'in rim access',
      'in rebounding',
      'in turnover pressure',
      'in foul pressure',
    ];
    const count = ['zero', 'one', 'two', 'three', 'four', 'five'][Math.max(...counts)];
    const best = Readout.biggest(g, leader);
    const unique = g.edges.filter((v) => v === g.edges[best]).length === 1;
    return (
      names[leader] +
      ' leads in ' +
      count +
      ' of five areas' +
      (unique ? ', with its biggest edge ' + desc[best] : '') +
      '.'
    );
  }

  function evidence(g, i) {
    if (i === 0 && g.edges[i] !== 0) {
      const [leader, other] = g.edges[i] > 0 ? [names[g.a], names[g.b]] : [names[g.b], names[g.a]];
      const left = stats[leader],
        right = stats[other];
      if (left.three > right.three && right.oppThree > left.oppThree) {
        return (
          '<strong>' +
          leader +
          ' takes more of its shots from three.</strong> ' +
          other +
          ' also allows a higher share of three-point attempts than ' +
          leader +
          ' does.'
        );
      }
    }
    return Readout.evidence(g, i, names, stats);
  }

  function channels(g, opened, cue) {
    // The full scorecard has no forecast row. Keep the single cue here.
    if (cue === undefined) {
      const comparison = upset?.inspect(g);
      cue = comparison ? upset.cue(comparison, g.pick) : '';
    }
    const x = names[g.a],
      y = names[g.b];
    const scale = Math.max(1.75, ...g.edges.map(Math.abs));
    const order = channelNames.map((_, i) => i).sort((i, j) => Math.abs(g.edges[j]) - Math.abs(g.edges[i]));
    const items = order
      .map((i) => {
        const e = g.edges[i],
          who = e > 0 ? x : e < 0 ? y : 'Even';
        const bar = (side, f) =>
          '<span data-bar="' +
          i +
          side +
          '" class="bar ' +
          side +
          '" style="width:' +
          Math.max(0, (50 * e * f) / scale) +
          '%"></span>';
        const proof =
          '<div class="evidence"><p>' +
          evidence(g, i) +
          '</p>' +
          inputTable(i, x, y, stats) +
          disclosures([
            [
              'What MI compares',
              '<p>' +
                channelMeanings[i] +
                '</p><p class="raw">' +
                Readout.edge(e) +
                ' · <b>' +
                signed(e, 3) +
                ' raw diagnostic edge</b> from ' +
                x +
                '’s perspective. The displayed reading equals this value × 100. It adds no points to either score.</p>',
            ],
          ]) +
          '</div>';
        return (
          button(
            'explain' + i,
            '<span>' +
              channelNames[i] +
              '</span><span class="diagbar" aria-hidden="true">' +
              bar('left', 1) +
              bar('right', -1) +
              '</span>' +
              '<span class="diagside">' +
              who +
              '</span><b>' +
              magnitude(e) +
              '</b>' +
              icon('down'),
            'channel diagrow',
            'aria-description="' +
              Readout.edge(e) +
              ' in diagnostic units. Show comparison" aria-expanded="' +
              opened.has(i) +
              '" aria-controls="why' +
              i +
              '"'
          ) +
          '<div class="detail" id="why' +
          i +
          '" ' +
          (opened.has(i) ? '' : 'hidden') +
          '>' +
          proof +
          '</div>'
        );
      })
      .join('');
    return (
      '<section class="panel diag"><div class="blockhead"><h2>Style matchups</h2><span class="nonScore">' +
      icon('info') +
      'No effect on the pick</span></div><div class="diaghead"><span>Playing style</span><div><b>' +
      x +
      '</b><b>' +
      y +
      '</b></div><span>Edge</span><span>Units</span></div>' +
      items +
      '<p class="diagfoot">' +
      styleSummary(g) +
      cue +
      '</p></section>'
    );
  }

  // Look one slot ahead without editing a scenario, or projecting over a user's pick.
  function alternative(tree, changes, slot, alt, warning) {
    const current = tree[slot][2];
    const next = tree.findIndex(([a, b], i) => i > slot && (a === current || b === current));
    if (next < 0) return names[alt] + ' would be your champion.';
    const [a, b, pick] = tree[next],
      opponent = current === a ? b : a;
    const nextGame = game(alt, opponent);
    const side = warning?.sameSeed
      ? warning.sides.find((s) => s.team === alt)
      : warning?.dog === alt
        ? warning
        : null;
    // Only call out a change if an actual advantage disappears. In nextGame
    // the possible winner is always team A. This never advances either team.
    let intro = names[alt] + ' would face ' + names[opponent] + ' next. ';
    if (side?.elevated) {
      const { channel } = side.paths[0],
        edge = nextGame.edges[channel];
      if (edge < 0) intro += names[opponent] + ' would have the edge in ' + upset.areas[channel] + '. ';
      if (edge === 0) intro += 'The teams would be even at ' + upset.areas[channel] + '. ';
    }
    if (changes[next] === current)
      return intro + 'Your ' + rounds[round(next)] + ' pick would have to change.';
    if (changes[next] === opponent) return intro + 'Your pick of ' + names[opponent] + ' can stand.';
    const forecast = nextGame.pick;
    if (forecast === null) return intro + 'MI has no pick for that game.';
    if (forecast === pick) return intro + 'MI still picks ' + names[pick] + ', so all later picks can stand.';
    return intro + 'MI would pick ' + names[forecast] + '. Review the affected games before applying.';
  }

  function journey({ tree, follow, changes, slot, route, special, warning }) {
    const last = route.at(-1);
    const reversal = (x) => x.win && x.g.base === x.other && x.g.pick === follow;
    const flips = route.filter(reversal);
    const favorable = names.filter((_, i) => i !== follow && game(follow, i).pick === follow).length;
    const notes = [];
    if (favorable === names.length - 1)
      notes.push('MI favors ' + names[follow] + ' against all ' + favorable + ' opponents.');
    if (flips.length === 1) {
      const m = flips[0].g;
      const factors = m.seedGap <= 0 ? 'résumé' : m.resumeGap <= 0 ? 'seed' : 'seed and résumé';
      notes.push(names[follow] + ' overtakes ' + names[flips[0].other] + ' on ' + factors + '.');
    } else if (flips.length > 1) {
      const larger = flips.filter((x) => x.g.seedGap > x.g.resumeGap).length;
      const smaller = flips.filter((x) => x.g.resumeGap > x.g.seedGap).length;
      const high = Math.max(larger, smaller);
      notes.push(
        'MI favors ' +
          names[follow] +
          ' despite a lower baseline in ' +
          flips.length +
          ' games.' +
          (larger !== smaller
            ? ' ' +
              (larger > smaller ? 'Seed' : 'Résumé') +
              ' gives the bigger boost in ' +
              high +
              ' of them.'
            : '')
      );
    }
    if (!last.win) {
      const opponent = names[last.other];
      if (changes[last.i] !== undefined) notes.push('You picked ' + opponent + ' to advance.');
      else if (last.g.base === last.other) notes.push(opponent + ' holds its baseline lead.');
      else
        notes.push(
          'MI favors ' + opponent + (last.g.seedGap === 0 ? ' on résumé.' : ' after seed and résumé.')
        );
    } else notes.push(names[follow] + ' advances through all ' + route.length + ' rounds on this path.');
    const rows = route
      .map((x) => {
        const { i, other, win, g } = x;
        const picked = changes[i] !== undefined;
        const delta = signed(g.delta * 100, 1);
        const stage = round(i) === rounds.length - 1 ? 'Title game' : rounds[round(i)];
        return button(
          'route' + i,
          '<span class="routeRound">' +
            stage +
            '</span>' +
            '<span class="routeTeam">' +
            logo(other) +
            '<span>' +
            names[other] +
            (reversal(x) ? '<small>Baseline lead flips</small>' : '') +
            '</span></span>' +
            '<b>' +
            (picked ? (win ? 'Picked' : 'Out') : delta) +
            '</b>' +
            icon('next'),
          'routeLine' + (slot === i ? ' selected' : ''),
          (slot === i ? 'aria-current="step" ' : '') +
            'aria-description="' +
            names[follow] +
            (win ? ' advances' : ' is eliminated') +
            (picked ? ' by your pick. MI gap ' + delta : '') +
            (reversal(x) ? '. ' + names[other] + ' led on Baseline MI before seed and résumé' : '') +
            '"'
        );
      })
      .join('');
    const alt = slot < 0 ? null : tree[slot][0] === tree[slot][2] ? tree[slot][1] : tree[slot][0];
    const next =
      alt === null
        ? '<p>' +
          (special
            ? 'This comparison is separate from the projected bracket.'
            : 'These teams don’t meet on this path. Open a projected game to try a different winner.') +
          '</p>' +
          button('bracket', icon('bracket') + 'View projected games', 'cta')
        : '<h3>What if ' +
          names[alt] +
          ' wins?</h3><p>' +
          alternative(tree, changes, slot, alt, warning) +
          '</p>' +
          button('try', icon('route') + 'Try ' + names[alt] + ' instead', 'cta');
    return (
      '<section class="panel path journey" id="titlePath" tabindex="-1" aria-label="Path to the title for ' +
      names[follow] +
      '">' +
      '<div class="blockhead"><h2>Path to the title</h2>' +
      button(
        'follow',
        logo(follow) + '<span>' + names[follow] + '</span>' + icon('down'),
        '',
        'aria-label="Follow a team, currently ' + names[follow] + '"'
      ) +
      '</div><div class="pathCols"><span>Round</span><span>Opponent</span><span>MI gap</span></div><div>' +
      rows +
      '</div>' +
      '<div class="whatNext"><div>' +
      label(last.win ? 'Projected champion' : 'Projected exit') +
      '<b>' +
      (last.win ? names[follow] : rounds[round(last.i)]) +
      '</b><p>' +
      notes.join(' ') +
      '</p></div><div class="alt">' +
      next +
      '</div></div></section>'
    );
  }

  // Use one tab order at all widths. Only the secondary actions move into the dialog.
  const secondary = [
    ['editSetup', 'people', 'Edit matchup'],
    ['log', 'undo', 'Matchup log'],
    ['home', 'bracket', 'New matchup'],
  ];
  function toolsMenu() {
    return secondary
      .map(([act, symbol, text]) =>
        button(
          act,
          icon(symbol, false, act === 'editSetup' ? 'pencil' : symbol) +
            '<span>' +
            text +
            '</span>' +
            icon('next'),
          'menuLine',
          act === 'log' ? 'aria-haspopup="dialog"' : ''
        )
      )
      .join('');
  }

  function tools() {
    const action = ([act, symbol, text]) =>
      button(
        act,
        icon(act === 'editSetup' ? 'pencil' : act === 'log' ? 'history' : symbol) + text,
        'secondaryTool',
        act === 'log' ? 'aria-haspopup="dialog"' : ''
      );
    return (
      '<nav class="resultTools" aria-label="Matchup tools">' +
      button(
        'seePath',
        icon('route') + '<span class="longLabel">See the path</span><span class="shortLabel">Path</span>',
        'pathJump',
        'aria-label="See the path" data-tip="See the path" aria-controls="titlePath"'
      ) +
      action(secondary[0]) +
      button(
        'scorecard',
        icon('chart') +
          '<span class="longLabel">Full scorecard</span><span class="shortLabel">Scorecard</span>',
        'scorecardTool',
        'aria-label="Full scorecard" data-tip="Full scorecard"'
      ) +
      secondary.slice(1).map(action).join('') +
      button(
        'extraTools',
        '<svg aria-hidden="true" viewBox="0 0 24 24" fill="currentColor"><circle cx="4" cy="12" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="20" cy="12" r="2"/></svg>',
        'extraTools',
        'aria-label="More matchup tools" data-tip="More matchup tools" aria-haspopup="dialog"'
      ) +
      '</nav>'
    );
  }

  function context({ year, side, stage, special, mode, scenario, saved, canUndo }) {
    const region =
      side === 'Quick comparison' ? 'Quick<span class="comparisonLabel"> comparison</span>' : side;
    const location = special ? '' : icon('next') + '<span class="regionName">' + region + '</span>';
    const crumb = button(
      'bracket',
      icon('bracket') +
        '<span class="fieldLabel">' +
        year +
        ' ' +
        location +
        '</span>' +
        icon('next') +
        '<span class="stageLabel">' +
        stage +
        '</span>' +
        icon('down'),
      'crumb',
      'aria-description="Open the bracket"'
    );
    const save = button(
      'save',
      icon('save', saved) + '<span class="saveText">' + (saved ? 'Saved' : 'Save') + '</span>',
      saved ? 'isSaved' : '',
      'data-tip="' +
        (saved ? 'Remove bookmark' : 'Save this matchup') +
        '" aria-label="' +
        (saved ? 'Remove saved matchup' : 'Save matchup') +
        '" aria-pressed="' +
        saved +
        '"'
    );
    const undo = canUndo
      ? button(
          'undo',
          icon('undo', false, 'returnArrow') + '<span>Undo</span>',
          '',
          'aria-label="Undo last bracket change"'
        )
      : '';
    const reset = button('reset', icon('lock') + 'Restore MI', '', 'aria-label="Restore MI forecast"');
    const state = scenario ? '' : undo + (mode ? '<span>' + icon('lock') + mode + '</span>' : '');
    return (
      '<div class="context matchupBar">' +
      crumb +
      tools() +
      '<div class="actions">' +
      state +
      save +
      '</div></div>' +
      (scenario
        ? '<div class="status"><span>' +
          scenario +
          '</span><div class="actions">' +
          undo +
          reset +
          '</div></div>'
        : '')
    );
  }
  return { forecast, breakdown, channels, journey, context, toolsMenu, scoreMath, probability };
}
