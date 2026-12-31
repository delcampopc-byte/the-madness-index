'use strict';

// Render the selected pair in Courtside. Display the scoring terms from the
// same game as the results screen. Identity alone needs the selected round.
function createScorecard({ names, modelInfo, logo, button, icon, score, signed, modal, results, stats }) {
  const sections = ['Stats', 'Profiles', 'Résumé', 'Style'];
  const fmt = (v, d = 2) => (Number.isFinite(v) ? v.toFixed(d).replace('-', '−') : 'Unavailable');
  const pct = (v) => (Number.isFinite(v) ? fmt(100 * v, 1) + '%' : 'Unavailable');
  const record = (team, q) => team['q' + q + 'w'] + '–' + team['q' + q + 'l'];
  const note = (text) => '<p class="sheetNote">' + text + '</p>';
  const panel = (title, body, action = '') =>
    '<section class="panel scPanel"><div class="blockhead"><h2>' +
    title +
    '</h2>' +
    action +
    '</div>' +
    body +
    '</section>';
  const inspect = (action, label, symbol = 'next') =>
    button(action, label + icon(symbol), 'scInspect', 'aria-haspopup="dialog"');
  function table(teams, caption, rows) {
    const header = teams.map((t) => '<th scope="col">' + t.name + '</th>').join('');
    return (
      '<table class="scTable"><caption class="sr">' +
      caption +
      '</caption><thead><tr><th scope="col">' +
      caption +
      '</th>' +
      header +
      '</tr></thead><tbody>' +
      rows
        .map(
          ([label, value, highlight]) =>
            '<tr' +
            (highlight ? ' class="scTotal"' : '') +
            '><th scope="row">' +
            label +
            '</th>' +
            teams.map((t, i) => '<td>' + value(t, i) + '</td>').join('') +
            '</tr>'
        )
        .join('') +
      '</tbody></table>'
    );
  }
  const traitRows = [
    ['Offensive rebounding', 'orb'],
    ['Effective FG%', 'efg'],
    ['Turnover rate', 'to'],
    ['Free throws per 100 shots', 'ftr'],
    ['Opponent effective FG%', 'def_efg'],
    ['Defensive rebounding', 'drb'],
    ['Turnovers forced', 'otpp'],
    ['Opponent free throws per 100 shots', 'opp_ftr'],
  ];
  function overview(teams, g) {
    const core = table(
      teams,
      'Season rates',
      traitRows.map(([label, key], i) => [
        label,
        (t) => {
          const value = key.endsWith('ftr') ? fmt(100 * t[key], 1) : pct(t[key]);
          return value + '<small>' + t.coreDetails[i].tier + '</small>';
        },
      ])
    );
    const field = table(
      teams,
      'Field score',
      teams[0].coreDetails.map((row, i) => [
        row.label,
        (t) => {
          const trait = t.coreDetails[i];
          return signed(trait.value, 2) + '<small>' + signed(trait.points, 3) + ' impact</small>';
        },
      ])
    );
    const strength = table(teams, 'Raw values', [
      ['Offense', (t) => fmt(t.mi_off_eff, 3)],
      ['Defense', (t) => fmt(t.mi_def_eff, 3)],
      ['Offensive breadth', (t) => signed(t.offBreadth, 3)],
      ['Defensive breadth', (t) => signed(t.defBreadth, 3)],
      ['Résumé trust', (t) => fmt(t.baseTrustApplied, 2) + '×'],
      ['Baseline MI', (t) => fmt(t.mi_base, 4), true],
    ]);
    const totals = table(teams, 'Scoring term', [
      ['Weighted baseline', (_, i) => score(g.baselines[i])],
      ['Seed', (_, i) => score(g.components[i].seed)],
      ['Résumé', (_, i) => score(g.components[i].resume)],
      ['Final MI', (_, i) => score(g.scores[i]), true],
      ['Win probability', (_, i) => miFormatProbability(g.probabilities[i])],
    ]);
    const shooting = table(teams, 'Shot profile', [
      ['Points from twos', (t) => pct(t.pct_pts_2)],
      ['Points from threes', (t) => pct(t.pct_pts_3)],
      ['Points from free throws', (t) => pct(t.pct_pts_ft)],
      ['Three-point accuracy', (t) => pct(t.threepp)],
      ['Free throw accuracy', (t) => pct(t.ft_pct)],
    ]);
    return (
      '<div class="scGrid"><div>' +
      panel(
        'Core traits',
        core +
          '<details class="scFold"><summary>Field scores and baseline inputs' +
          icon('down') +
          '</summary>' +
          note(
            'Zero is the tournament average. Positive values favor the team, including for stats where lower is better. Impact is the raw contribution before breadth and résumé trust.'
          ) +
          field +
          strength +
          '</details>'
      ) +
      '</div><div>' +
      panel(
        'How the scores add up',
        totals +
          note(
            'MI calculates the gap before rounding each score. The gap measures the model’s advantage in MI units. It doesn’t predict the point margin.'
          ),
        button(
          'math',
          '<span class="wideText">Score math</span>' + icon('calc'),
          'scInspect',
          'aria-label="Score math" aria-haspopup="dialog"'
        )
      ) +
      panel('Shooting', shooting) +
      '</div></div>'
    );
  }
  function profiles(teams, roles, ids) {
    const sameSeed = teams[0].seed === teams[1].seed;
    const identities = {
      CIS: 'Cinderella credibility',
      FAS: 'Favorite authenticity',
      LCI: 'Live Cinderella profile',
      LFI: 'Live favorite profile',
    };
    const mirrors = {
      chalk_mirror: 'Both teams use the favorite profile.',
      chaos_mirror: 'Both teams use the Cinderella profile.',
      neutral_mirror: 'Both teams use the same identity measure.',
    };
    return (
      '<div class="scGrid">' +
      teams
        .map((t, i) => {
          const side = i ? 'B' : 'A',
            metric = roles['metric' + side];
          const marks = t.profileMarks
            .map((mark) => {
              const [label, level] = mark.split(' — ');
              return button(
                'mark',
                '<span>' +
                  miEscapeHtml(label) +
                  '</span><strong>' +
                  miEscapeHtml(level || '') +
                  '</strong>' +
                  icon('next'),
                'scMark',
                'aria-haspopup="dialog"'
              );
            })
            .join('');
          return (
            '<article class="panel scPanel"><div class="blockhead">' +
            logo(ids[i]) +
            '<h2>' +
            t.name +
            '</h2></div>' +
            '<div class="scProfile"><h3>Tournament Identity</h3><div><b>' +
            (sameSeed ? identities[metric] + ' · ' + metric : identities[metric]) +
            '</b><strong>' +
            fmt(roles['value' + side], 1) +
            ' / 100</strong></div>' +
            '<p>' +
            (sameSeed
              ? 'Both No. ' + t.seed + ' seeds use the same identity measure.'
              : mirrors[roles.mode] ||
                'The team with the smaller seed number gets the favorite profile. Its opponent gets the Cinderella profile.') +
            (metric.startsWith('L')
              ? ' This reading accounts for the round and opponent.'
              : ' This reading uses the team’s starting profile.') +
            '</p></div>' +
            '<div class="scProfile"><h3>Seed Fit</h3>' +
            fitText(t) +
            '</div>' +
            '<div class="scProfile"><h3>Profile Marks</h3>' +
            (marks || '<p>No risk flags for this team.</p>') +
            '</div></article>'
          );
        })
        .join('') +
      '</div>' +
      note(
        'These profiles describe each team’s strengths and risks. They don’t change the pick or win probability.'
      )
    );
  }
  function fitText(team) {
    const fit = team.seedDisplacement;
    if (!fit) return '<p>No earlier same-seed comparison is available for this field.</p>';
    return (
      '<div><b>' +
      fit.tier +
      '</b><strong>' +
      signed(fit.displacement_z, 2) +
      ' SD</strong></div>' +
      '<p>Baseline MI of ' +
      score(team.mi_base) +
      ' compared with ' +
      score(fit.mean) +
      ' for ' +
      fit.count +
      ' earlier No. ' +
      team.seed +
      ' seeds (' +
      fit.start_year +
      '–' +
      fit.end_year +
      '). SD measures distance from that average in standard deviations.</p>'
    );
  }
  function resume(teams, g) {
    return (
      '<div class="scGrid">' +
      panel(
        'Quadrant records',
        table(
          teams,
          'Wins–losses',
          [1, 2, 3, 4]
            .map((q) => ['Quadrant ' + q, (t) => record(t, q)])
            .concat([
              ['Win percentage', (t) => pct(t.wp)],
              ['Schedule rank', (t) => fmt(t.sos, 0)],
              ['Close-game win rate', (t) => pct(t.close_win_pct)],
            ])
        ) +
          note(
            'Q1 covers the toughest opponents. A smaller schedule rank means a tougher schedule. Historical schedule ranks before 2026 remain under review.'
          )
      ) +
      panel(
        'Résumé impact',
        table(teams, 'Model input', [
          ['Résumé index', (t) => fmt(t.resumeIndex, 3)],
          ['Tier', (t) => t.resumeTier],
          ['Baseline trust', (t) => fmt(t.baseTrustApplied, 2) + '×'],
          ['Résumé MI', (_, i) => score(g.components[i].resume), true],
        ]) +
          note(
            'The index rewards quality wins and accounts for losses to weaker opponents, schedule strength and overall win rate. The tier adjusts how far the baseline sits from the field average. Close-game win rate is shown for context.'
          ),
        inspect('metric2', 'See calculation')
      ) +
      '</div>'
    );
  }
  function style(teams, g, opened) {
    return (
      '<div class="scGrid scStyle">' +
      results.channels(g, opened) +
      '<div>' +
      panel(
        'Playing style',
        inputTable(5, teams[0].name, teams[1].name, stats) +
          table(teams, 'Team style', [
            [
              'Style volatility',
              (t) => (t.teamVolatility ? t.teamVolatility.score100 + ' / 100' : 'Unavailable'),
            ],
          ]) +
          note(
            'Style volatility describes a team’s playing tendencies. Matchup volatility describes uncertainty about the winner.'
          ),
        inspect('vol', 'Matchup volatility')
      ) +
      '</div></div>'
    );
  }

  let entries;
  async function glossary(term = '') {
    modal(
      term || 'Stat glossary',
      '<div class="scDictionary">' +
        (term
          ? ''
          : '<label>Find a term<input type="search" placeholder="Search the glossary" autofocus></label>') +
        '<p role="status">Loading definitions…</p><div class="scEntries"></div></div>',
      { symbol: 'book', kicker: 'Full scorecard', kind: 'glossary' }
    );
    const root = document.querySelector('.scDictionary'),
      status = root.querySelector('[role=status]'),
      field = root.querySelector('input');
    const normalize = (value) =>
      value
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '');
    try {
      if (!entries) {
        const response = await fetch('copy.json?v=' + MI_BUILD);
        if (!response.ok) throw Error();
        entries = (await response.json()).glossary.entries.filter((e) => e.term && e.definition);
      }
      function search() {
        const q = normalize(term || field.value.trim());
        const items = entries.filter((e) =>
          term
            ? normalize(e.term) === q
            : normalize([e.term, e.abbr, e.category, e.definition].join(' ')).includes(q)
        );
        status.textContent = term
          ? items.length
            ? ''
            : 'Definition unavailable.'
          : items.length
            ? items.length + (items.length === 1 ? ' term' : ' terms')
            : 'No terms found. Try another word.';
        root.querySelector('.scEntries').innerHTML = items
          .map(
            (e) =>
              '<section>' +
              (term
                ? ''
                : '<h3>' + miEscapeHtml(e.term) + (e.abbr ? ' · ' + miEscapeHtml(e.abbr) : '') + '</h3>') +
              '<p>' +
              miEscapeHtml(e.definition) +
              '</p></section>'
          )
          .join('');
      }
      field?.addEventListener('input', () => {
        search();
        root.closest('.dialogBody').scrollTop = 0;
        root.closest('#modal').scrollTop = 0;
      });
      search();
    } catch {
      status.textContent = 'Definitions could not load. Close the glossary and try again.';
    }
  }
  function mount(host, { g, round, context, scenario, saved, colors, section, opened, onSection }) {
    const ids = [g.a, g.b];
    const teams = ids.map((i) => TEAMS[names[i]]);
    const roles = resolveIdentityContext(teams[0], teams[1], round);
    const sides = teams
      .map(
        (t, i) =>
          '<div class="scSide" style="--club:' +
          colors[i].ink +
          '">' +
          logo(ids[i]) +
          '<div><small>No. ' +
          t.seed +
          ' · ' +
          t.region +
          '</small><strong>' +
          t.name +
          '</strong></div>' +
          '<div class="scNumber"><b>' +
          score(g.scores[i]) +
          '</b><small>Final MI</small></div></div>'
      )
      .join('');
    const pick =
      g.pick === null ? 'Push · 50% each' : 'MI picks ' + names[g.pick] + ' · ' + results.probability(g);
    host.innerHTML =
      '<div class="scActions">' +
      button(
        'returnMatch',
        icon('back') + '<span class="wideText">Back to matchup</span>',
        '',
        'aria-label="Back to matchup"'
      ) +
      button(
        'editSetup',
        icon('pencil') + '<span class="wideText">Edit matchup</span>',
        '',
        'aria-label="Edit matchup"'
      ) +
      button('glossary', icon('book') + 'Glossary', '', 'aria-haspopup="dialog"') +
      button(
        'save',
        icon('save', saved) + '<span class="wideText">' + (saved ? 'Saved' : 'Save') + '</span>',
        '',
        'aria-label="' + (saved ? 'Remove saved matchup' : 'Save matchup') + '" aria-pressed="' + saved + '"'
      ) +
      '</div>' +
      '<section class="panel scHero"><div class="scTitle"><h1 tabindex="-1">Full scorecard</h1><span>' +
      context +
      '</span></div>' +
      '<div class="scTeams">' +
      sides +
      '</div><div class="scDecision"><strong>' +
      pick +
      '</strong>' +
      inspect('vol', 'Volatility ' + g.vol + '/100 · ' + g.tier) +
      '</div></section>' +
      (scenario ? '<p class="scScenario">' + scenario + '</p>' : '') +
      '<div class="scSections" role="group" aria-label="Scorecard sections">' +
      sections
        .map(
          (name, i) =>
            '<button aria-controls="scBody" aria-pressed="' + (section === i) + '">' + name + '</button>'
        )
        .join('') +
      '</div><div id="scBody"></div>';
    const items = host.querySelectorAll('.scSections button');
    const renderers = [
      () => overview(teams, g),
      () => profiles(teams, roles, ids),
      () => resume(teams, g),
      () => style(teams, g, opened),
    ];
    function select(i) {
      items.forEach((btn, j) => btn.setAttribute('aria-pressed', i === j));
      host.querySelector('#scBody').innerHTML = renderers[i]();
      onSection(i);
    }
    items.forEach((btn, i) => (btn.onclick = () => select(i)));
    host.onclick = (e) => {
      const mark = e.target.closest('.scMark');
      if (!mark) return;
      glossary(mark.querySelector('span').textContent);
    };
    select(section);
  }
  // Render locally so saving a PNG also works offline and never depends on
  // the remote logo host permitting its images to be drawn on a canvas.
  async function download({ g, round, caption }) {
    const canvas = document.createElement('canvas');
    canvas.width = 1200;
    canvas.height = 630;
    const ctx = canvas.getContext('2d');
    // Use the same theme as the visible scorecard, including offline exports.
    const style = getComputedStyle(document.body);
    const color = (name) => style.getPropertyValue('--' + name).trim();
    const ink = color('text'),
      soft = color('soft');
    await document.fonts.ready;
    function fill(color, x, y, w, h) {
      ctx.fillStyle = color;
      ctx.fillRect(x, y, w, h);
    }
    function text(value, x, y, max, font, color, align = 'left') {
      ctx.font = font;
      ctx.fillStyle = color;
      ctx.textAlign = align;
      ctx.fillText(value, x, y, max);
    }
    fill(color('surface'), 0, 0, 1200, 630);
    fill(color('violet'), 0, 0, 1200, 84);
    fill(color('champagne'), 0, 0, 14, 84);
    const mark = document.querySelector('header .miMark');
    const loaded = mark?.complete && mark.naturalWidth > 0;
    if (loaded) ctx.drawImage(mark, 42, 23, 90, 38);
    text('THE MADNESS INDEX', loaded ? 151 : 44, 56, 450, 'italic 700 42px Barlow', '#fff');
    text(Courtside.year + '  /  ' + round, 1156, 54, 580, '700 26px Inter', '#fff', 'right');
    [g.a, g.b].forEach((id, i) => {
      const t = TEAMS[names[id]],
        x = 600 * i;
      const gradient = ctx.createLinearGradient(x, 84, x + 600, 354);
      gradient.addColorStop(0, palette(modelInfo[id], stats[t.name].third).ink);
      gradient.addColorStop(1, '#101a2b');
      fill(gradient, x, 84, 600, 270);
      text('NO. ' + t.seed + '   /   ' + t.region.toUpperCase(), x + 42, 140, 510, '700 22px Inter', '#fff');
      text(t.name.toUpperCase(), x + 42, 221, 510, 'italic 700 76px Barlow', '#fff');
      text(score(g.scores[i]) + '  FINAL MI', x + 42, 305, 510, '700 53px Barlow', '#fff');
      if (id === g.pick) fill(color('champagne'), x, 346, 600, 8);
    });
    const cells = [
      ['MI PICK', g.pick === null ? 'Push' : names[g.pick]],
      ['WIN PROBABILITY', results.probability(g)],
      ['VOLATILITY', g.vol + '/100 · ' + g.tier],
    ];
    cells.forEach(([name, value], i) => {
      const x = [42, 525, 835][i];
      text(name, x, 418, 300, '700 21px Inter', soft);
      text(value.toUpperCase(), x, 486, [444, 265, 330][i], '700 60px Barlow', ink);
    });
    fill(color('line'), 42, 535, 1116, 2);
    text(caption, 42, 592, 720, '700 25px Inter', soft);
    text('themadnessindex.com', 1158, 592, 374, '700 25px Inter', soft, 'right');
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
    const target = document.createElement('a');
    target.href = URL.createObjectURL(blob);
    target.download =
      'MI-' +
      Courtside.year +
      '-' +
      [g.a, g.b].map((id) => normalizeTeamKey(names[id])).join('-vs-') +
      '.png';
    target.click();
    setTimeout(() => URL.revokeObjectURL(target.href), 30000);
  }
  return { mount, glossary, download };
}
