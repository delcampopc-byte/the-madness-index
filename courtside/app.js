'use strict';
(() => {
  const year = Courtside.year;
  const building = document.body.hasAttribute('data-home');
  let setup;
  const release = year + ' field · Build ' + MI_BUILD;
  function fallbackMark(name) {
    const brand = getTeamBranding(name);
    const short = brand.shortName || name;
    const color = /^#[0-9a-f]{6}$/i.test(brand.primary) ? brand.primary : '#152640';
    const ink = contrast(color, '#ffffff') >= 4.5 ? 'white' : 'black';
    const letters = name
      .replace(/[^A-Za-z0-9 ]/g, '')
      .split(' ')
      .map((v) => v[0])
      .join('')
      .slice(0, 3);
    // Small crests need a legible monogram when remote art is unavailable.
    const text = short.length <= 4 ? short : letters.toUpperCase();
    const svg =
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><circle cx="50" cy="50" r="46" fill="' +
      color +
      '" stroke="white" stroke-width="3"/><text fill="' +
      ink +
      '" text-anchor="middle" x="50" y="64" font-family="sans-serif" font-size="' +
      Math.min(49, 115 / text.length) +
      '" font-weight="bold">' +
      miEscapeHtml(text) +
      '</text></svg>';
    return 'data:image/svg+xml,' + encodeURIComponent(svg);
  }
  document.addEventListener(
    'error',
    (e) => {
      const img = e.target;
      if (img.matches?.('img[data-school]') && !img.src.startsWith('data:'))
        img.src = fallbackMark(img.dataset.school);
    },
    true
  );
  const $ = (s) => document.querySelector(s),
    dlg = $('dialog');
  const icons = {
    moon: 'M20.8 14.2A9 9 0 0 1 9.8 3.2a9 9 0 1 0 11 11Z',
    sun: 'M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0 M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5',
    down: 'M6 9l6 6 6-6',
    next: 'M9 6l6 6-6 6',
    close: 'M6 6l12 12M18 6L6 18',
    share: 'M12 15V3m-5 5 5-5 5 5M5 12H3v9h18v-9h-2',
    info: 'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M12 11v5M12 7.5v.5',
    guide: 'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M9 9a3 3 0 1 1 4.8 2.4Q12 12.5 12 14M12 17v.2',
    bracket: 'M3 4h5v6H3m5-3h5v10H8m-5-3h5v6H3m10-8h8',
    lock: 'M6 10h12q2 0 2 2v7q0 2-2 2H6q-2 0-2-2v-7q0-2 2-2M8 10V7a4 4 0 0 1 8 0v3M12 14v3',
    save: 'M6 3h12v18l-6-4-6 4Z',
    undo: 'M4 6v6h6M4 12a8 8 0 1 1 3 7',
    calc: 'M3 7h8M7 3v8M14 7h7M4 15l6 6M4 21l6-6M14 16h7M14 20h7',
    check: 'M4 12l5 5L20 6',
    copy: 'M8 8h13v13H8ZM4 16H3V3h13v1',
  };
  // The narrow toolbars use an undo arrow distinct from the history clock.
  const touchPaths = {
    undo: 'M3 4v6h6M3 10a9 9 0 1 1 2 8M12 7v5l3 2',
    returnArrow: 'M9 5l-6 6 6 6M3 11h11a7 7 0 0 1 7 7v1',
    pencil: 'M4 15 16 3l5 5-12 12-6 1zM13 6l5 5',
    download: 'M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5',
  };
  Object.assign(icons, {
    pencil: touchPaths.pencil,
    history: touchPaths.undo,
    download: touchPaths.download,
  });
  const icon = (id, fill = false, touch = id) =>
    '<svg aria-hidden="true" viewBox="0 0 24 24" fill="' +
    (fill ? 'currentColor' : 'none') +
    '" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="' +
    icons[id] +
    '"/>' +
    (touchPaths[touch] ? '<path class="touchPath" display="none" d="' + touchPaths[touch] + '"/>' : '') +
    '</svg>';

  const button = (act, title, cl = '', other = '') =>
    '<button class="' + cl + '" data-act="' + act + '" ' + other + '>' + title + '</button>';
  const signed = (n, d = 3) =>
    Math.abs(n) < 0.5 * 10 ** -d && n !== 0
      ? (n > 0 ? '+' : '−') + '<' + (10 ** -d).toFixed(d)
      : (n > 0 ? '+' : n < 0 ? '−' : '') + Math.abs(n).toFixed(d);
  const score = (n) => (Math.abs(n) < 0.0005 ? '0.0' : (100 * n).toFixed(1).replace('-', '−')),
    unit = (n) => signed(100 * n, 1);
  const line = (a, b) => '<div class="gridline"><span>' + a + '</span><b>' + b + '</b></div>';

  CourtsideTheme.bind($('[data-act=theme]'), icon);

  Object.assign(icons, {
    back: 'M15 5l-7 7 7 7',
    search: 'M17 10A7 7 0 1 1 3 10a7 7 0 0 1 14 0m-2 5 6 6',
    chart: 'M3 20h18M6 16V9m6 7V4m6 12v-5',
    trophy: 'M7 3h10v7a5 5 0 0 1-10 0zM7 5H3v2q0 5 4 5m10-7h4v2q0 5-4 5m-5 3v5m-5 1h10',
    gauge: 'M3 17a10 10 0 1 1 18 0M12 14l4-5M4 17h16',
    link: 'M10 13a4.5 4.5 0 0 0 7 0l3-3a4.5 4.5 0 0 0-6-7l-2 2M14 11a4.5 4.5 0 0 0-7 0l-3 3a4.5 4.5 0 0 0 6 7l2-2',
    trash: 'M3 6h18M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7',
    route: 'M5 5h11a4 4 0 0 1 0 8H8a3 3 0 0 0 0 6h11M4 3v4m15 10v4',
    book: 'M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14',
    people: 'M14 8a4 4 0 1 1-8 0 4 4 0 0 1 8 0M3 20a7 6 0 0 1 14 0m1-15q5 3 0 7m1 3q3 1 3 5',
    plus: 'M12 5v14M5 12h14',
    minus: 'M5 12h14',
    alert: 'M12 3 2 21h20ZM12 9v5m0 3v.1',
    filters: 'M4 6h16M4 12h16M4 18h16M8 4v4m8 2v4m-7 2v4',
  });
  let timer;
  function toast(s, type = 'check') {
    const box = $('#toast');
    clearTimeout(timer);
    box.innerHTML =
      icon(type) + '<span></span>' + button('clearToast', icon('close'), '', 'aria-label="Dismiss message"');
    box.querySelector('span').textContent = s;
    timer = setTimeout(() => box.replaceChildren(), 3600);
  }
  const tips = createQuickGuide({ button, icon, dlg });
  const stack = [];
  const dialogBody = () => $('#modal .dialogBody');
  function modal(
    title,
    body,
    {
      kicker = year + ' tournament',
      kind = 'standard',
      symbol = 'chart',
      foot = '',
      push = true,
      about = false,
      focus = '',
    } = {}
  ) {
    const host = $('#modal'),
      transition = dlg.open;
    if (!transition) {
      stack.length = 0;
      $('#toast').replaceChildren();
    }
    if (transition && push)
      stack.push({
        nodes: [...host.childNodes],
        kind: dlg.dataset.kind,
        outerScroll: host.scrollTop,
        scroll: dialogBody().scrollTop,
        focus: document.activeElement,
      });
    dlg.getAnimations().forEach((x) => x.cancel());
    dlg.dataset.kind = kind;
    const left = stack.length
      ? button('back', icon('back'), 'circle', 'aria-label="Back"')
      : '<span class="symbol">' + icon(symbol) + '</span>';
    host.innerHTML =
      '<div class="sheetHead">' +
      left +
      '<div><span class="eyebrow">' +
      kicker +
      '</span><h2 id="title">' +
      title +
      '</h2></div>' +
      button('close', icon('close'), 'circle', 'aria-label="Close"') +
      '</div><div class="dialogBody">' +
      body +
      (about
        ? '<a class="menuLine" href="about.html" target="_blank" rel="noopener noreferrer" aria-label="About and privacy (opens in a new tab)">' +
          icon('book') +
          '<span>About &amp; privacy</span>' +
          icon('next') +
          '</a>'
        : '') +
      '</div>' +
      (foot ? '<div class="sheetFoot">' + foot + '</div>' : '');
    host.scrollTop = 0;
    const search = host.querySelector('input[type=search]');
    if (search) prepareCompactSearch(search, icon);
    if (!transition) dlg.showModal();
    if (!reduced.matches)
      host.animate(
        [
          { opacity: 0.25, transform: transition ? 'translateX(9px)' : 'translateY(10px)' },
          { opacity: 1, transform: 'none' },
        ],
        { duration: 155, easing: 'ease-out' }
      );
    const target =
      (focus && host.querySelector(focus)) ||
      host.querySelector('[autofocus]') ||
      host.querySelector('[data-act=close]');
    target.focus({ preventScroll: true });
  }
  function popSheet() {
    const prev = stack.pop();
    if (!prev) return dismissDialog(dlg);
    dlg.dataset.kind = prev.kind;
    $('#modal').replaceChildren(...prev.nodes);
    $('#modal').scrollTop = prev.outerScroll;
    dialogBody().scrollTop = prev.scroll;
    prev.focus?.focus({ preventScroll: true });
    if (!reduced.matches)
      $('#modal').animate(
        [
          { transform: 'translateX(-8px)', opacity: 0.6 },
          { transform: 'none', opacity: 1 },
        ],
        { duration: 115 }
      );
  }
  dlg.addEventListener('close', () => {
    if (!dlg.open) {
      stack.length = 0;
      $('#modal').replaceChildren();
    }
  });
  function disclosures(items) {
    return (
      '<div class="folds">' +
      items
        .map(
          ([title, contents, open]) =>
            '<details ' +
            (open ? 'open' : '') +
            '><summary>' +
            title +
            icon('down') +
            '</summary><div>' +
            contents +
            '</div></details>'
        )
        .join('') +
      '</div>'
    );
  }
  function segments(items, active, label, kind) {
    return (
      '<div class="segments" role="group" aria-label="' +
      label +
      '">' +
      items.map((item, i) => button(kind + i, item, '', 'aria-pressed="' + (active === i) + '"')).join('') +
      '</div>'
    );
  }

  function gauge(v) {
    return (
      '<svg class="gauge" viewBox="0 0 120 72" aria-hidden="true">' +
      ['#5d819f', '#77b5b6', '#f3b52b', '#ef762b', '#ce3823']
        .map((color, i) => {
          const ticks = [0, 30, 50, 70, 85, 100];
          return (
            '<path d="M8 58a52 52 0 0 1 104 0" fill="none" stroke="' +
            color +
            '" stroke-width="12" pathLength="100" stroke-dasharray="' +
            (ticks[i + 1] - ticks[i] - 0.95) +
            ' 100" stroke-dashoffset="-' +
            ticks[i] +
            '"/>'
          );
        })
        .join('') +
      '<path class="needle" d="M60 -1l-5 18h10Z" fill="#101a2b" stroke="white" stroke-width="1.6" style="transform:rotate(' +
      (v * 1.8 - 90) +
      'deg)"/><text x="59" y="61" text-anchor="middle" font-family="Barlow" font-size="34" font-weight="700" fill="#101a2b">' +
      v +
      '<tspan font-size="18" fill="#526179"> /100</tspan></text></svg>'
    );
  }
  function start([data, stats, warnings]) {
    const opened = new Set();
    setupHints();
    const model = buildModel(data);
    const { names: n, info, original, rounds, starts, round, game, branch, path, meeting, slotFor } = model;
    const main = $('main'),
      seed = (t) => info[t][0],
      region = (t) => info[t][1],
      color = (t) => info[t][2];
    const expanded = Courtside.format.expanded;
    const nicknames = n.map((name, i) => {
      const brand = getTeamBranding(name) || {},
        school = brand.team || name;
      const full = (brand.aliases || []).find((v) => v.startsWith(school + ' ') && v !== name);
      return full ? miEscapeHtml(full.slice(school.length + 1)) : region(i) + ' Region';
    });
    const logo = (t, cl = '') =>
      '<img alt="" class="' +
      cl +
      '" data-school="' +
      n[t] +
      '" src="' +
      (info[t][4] || fallbackMark(n[t])) +
      '">';
    const upset = building ? null : createUpsetView({ model, stats, button, icon, modal, disclosures });
    const results = building
      ? null
      : createResults({ model, button, icon, logo, gauge, disclosures, signed, stats, upset });
    // A result always starts from a real selection, bracket game or validated link.
    // Keep the saved-link format independent of the scoring release.
    const params = new URLSearchParams(location.search);
    const card = building
      ? null
      : createScorecard({
          names: n,
          modelInfo: info,
          logo,
          button,
          icon,
          score,
          signed,
          modal,
          results,
          stats,
        });
    let viewingCard = !building && params.get('view') === 'scorecard',
      cardSection = 0;
    const fixtureBuild = 51;
    let special = '',
      a,
      b,
      follow,
      changes = {},
      tree = original,
      undo = [],
      g,
      slot = -1,
      route,
      plan,
      editSide,
      r = 0,
      saved = [],
      storeOK = true;
    const key = 'mi-matchup.v2.' + year + '.' + fixtureBuild,
      serial = (s) => JSON.stringify(s);
    const snapshot = () => ({
      year,
      build: fixtureBuild,
      a,
      b,
      follow,
      changes,
      ...(special ? { special } : {}),
      ...(special === 'sandbox' || (!special && r !== meeting(a, b)) ? { round: r } : {}),
    });
    const eligible = (x, y, z) =>
      Number.isInteger(z) &&
      z >= 0 &&
      z < rounds.length &&
      (z === meeting(x, y) ||
        getPossibleRoundsForSeeds(seed(x), seed(y), region(x), region(y)).includes(Courtside.rounds[z]));
    const validTeam = (t) => Number.isInteger(t) && t >= 0 && t < n.length;
    const isRound = (z) => Number.isInteger(z) && z >= 0 && z < Courtside.rounds.length;
    const specialName = (kind) => (kind === 'playin' ? 'First Four' : kind === 'sandbox' ? 'Sandbox' : '');
    const permitted = (kind, x, y, z) => {
      if (kind === 'sandbox') return isRound(z) && Courtside.rounds[z] !== 'Opening';
      if (kind === 'playin') return !expanded && isFirstFourSeedPlayIn(seed(x), seed(y));
      return !kind && eligible(x, y, z);
    };
    function recordPair(x, y, z, kind) {
      const result =
        kind === 'playin'
          ? miEvaluatePair({ ...TEAMS[n[x]] }, { ...TEAMS[n[y]] }, 'First4')
          : Courtside.evaluate(n[x], n[y], z);
      miPushLogFromResult(result, kind === 'sandbox');
    }
    function valid(s) {
      if (!s || (s.special !== undefined && typeof s.special !== 'string')) return false;
      if (
        s.year !== year ||
        s.build !== fixtureBuild ||
        !validTeam(s.a) ||
        !validTeam(s.b) ||
        s.a === s.b ||
        !permitted(s.special, s.a, s.b, s.round ?? meeting(s.a, s.b)) ||
        (s.special === 'playin' && s.round !== undefined) ||
        ![s.a, s.b].includes(s.follow) ||
        !s.changes ||
        Object.getPrototypeOf(s.changes) !== Object.prototype
      )
        return false;
      return (
        Object.entries(s.changes).every(
          ([i, p]) =>
            String(+i) === i && Number.isInteger(+i) && +i >= 0 && +i < original.length && validTeam(p)
        ) && !branch(original, s.changes).dropped.length
      );
    }
    function restore(s) {
      special = s.special || '';
      a = s.a;
      b = s.b;
      follow = s.follow;
      r = s.round ?? meeting(a, b);
      changes = s.changes;
      tree = branch(original, changes).tree;
    }
    function write() {
      try {
        localStorage.setItem(key, serial(saved));
        storeOK = true;
      } catch {
        storeOK = false;
        window.miMonitor?.record('storage_error');
      }
    }
    try {
      saved = JSON.parse(localStorage.getItem(key) || '[]').filter(valid);
    } catch {
      saved = [];
      storeOK = false;
    }
    const impact = expanded
      ? createImpactUI({
          model,
          year,
          button,
          icon,
          logo,
          modal,
          dlg,
          popSheet,
          getState: () => ({ tree, changes }),
          compare: (x, y) => (building ? setup.setPair(x, y) : openPair(x, y, x)),
          apply: applyImpact,
        })
      : null;
    function applyImpact(plan, i) {
      const [x, y, pick] = plan.copy[i];
      if (building) {
        // Drafts never have scenario edits. Carry only the new copy to the results
        // page and give it a one-step undo back to the forecast.
        const s = { year, build: fixtureBuild, a: x, b: y, follow: pick, changes: plan.edits };
        return location.assign(
          'matchup.html?year=' + year + '&fromForecast=1#mi=' + encodeURIComponent(serial(s))
        );
      }
      if (hasPair()) undo.push(snapshot());
      tree = plan.copy;
      changes = plan.edits;
      openPair(x, y, pick, 'undo');
      window.miMonitor?.record('apply');
      toast('Scenario updated. Save to keep this copy.');
    }
    const hasPair = () => validTeam(a) && validTeam(b) && a !== b;
    const home = () => location.assign('index.html?year=' + year);
    const link = (cardActive = viewingCard) =>
      new URL('matchup.html?year=' + year + (cardActive ? '&view=scorecard' : ''), location.href).href +
      '#mi=' +
      encodeURIComponent(serial(snapshot()));
    let invalidLink = false;
    let fromCompare = false;
    if (!building && location.hash.startsWith('#mi=')) {
      try {
        const state = JSON.parse(decodeURIComponent(location.hash.slice(4)));
        if (!valid(state)) throw Error();
        restore(state);
        if (expanded && params.get('fromForecast') === '1' && meeting(a, b) === 0) {
          undo.push({ ...state, changes: {}, follow: original[slotFor(original, a, b)][2] });
        }
      } catch {
        invalidLink = true;
      }
    } else if (!building && (params.has('a') || params.has('b'))) {
      const x = n.indexOf(params.get('a')),
        y = n.indexOf(params.get('b')),
        z = Courtside.rounds.indexOf(params.get('round'));
      const request =
        params.get('special') ||
        (params.get('sandbox') === '1' ? 'sandbox' : params.get('round') === 'First4' ? 'playin' : '');
      const stage = request === 'sandbox' && !params.has('round') ? Courtside.rounds.indexOf('R64') : z;
      if (validTeam(x) && validTeam(y) && x !== y && permitted(request, x, y, stage)) {
        a = x;
        b = y;
        r = request === 'playin' ? meeting(x, y) : stage;
        follow = a;
        special = request;
        if (!viewingCard && params.get('run') === '1') {
          recordPair(a, b, r, special);
          fromCompare = true;
        }
      } else invalidLink = true;
    }
    function team(t, i) {
      const { ink } = palette(info[t], stats[n[t]].third);
      const stripe = ink === color(t) && contrast(ink, info[t][3]) >= 2 ? info[t][3] : color(t);
      return button(
        'team' + i,
        logo(t, 'crest') +
          '<span class="nameblock"><span class="seed">Seed ' +
          seed(t) +
          icon('down') +
          '</span><span class="school">' +
          n[t] +
          '</span><span class="nick">' +
          nicknames[t] +
          '</span></span><span class="score"><strong>' +
          score(g.scores[i]) +
          '</strong><span class="label">Final MI</span></span>',
        'team ' + (i ? 'b ' : '') + (n[t].length > 9 ? 'long' : ''),
        'style="--team:' + stripe + ';--ink:' + ink + '" aria-description="Change team"'
      );
    }
    function explanation() {
      return (
        (seed(a) === seed(b) ? 'Both teams are No. ' + seed(a) + ' seeds. ' : '') + Readout.summary(g, n)
      );
    }
    const edgeName = (v) => (v === 0 ? 'Even' : n[v > 0 ? a : b]);
    const gameContext = () =>
      special
        ? specialName(special)
        : slot === -1
          ? 'Quick comparison'
          : (r < rounds.length - 2 ? region(a) + ' · ' : '') + rounds[r];
    const pickLabel = (m) => (m.pick === null ? 'Push' : n[m.pick]);
    function badge(t, detail = '', classes = '') {
      return (
        '<span class="teamID ' +
        classes +
        '">' +
        logo(t) +
        '<span><b>' +
        n[t] +
        '</b><small>' +
        detail +
        '</small></span></span>'
      );
    }
    function boardlet(x = a, y = b, m = game(x, y), labels = ['', '']) {
      return (
        '<div class="miniBoard">' +
        [x, y]
          .map(
            (t, i) =>
              '<div style="--stripe:' +
              color(t) +
              '">' +
              logo(t) +
              '<span><small>Seed ' +
              seed(t) +
              '</small><strong>' +
              n[t] +
              '</strong><span>' +
              (labels[i] || score(m.scores[i]) + ' MI') +
              '</span></span></div>'
          )
          .join('') +
        '</div>'
      );
    }
    function metric(i = 4) {
      const titles = [
        'Weighted baseline',
        'Seed contribution',
        'Résumé contribution',
        'Final Delta',
        'Score math',
      ];
      const tabs = segments(['Baseline', 'Seed', 'Résumé', 'Delta', 'Math'], i, 'Calculation view', 'calc');
      const rawValues = (rows, caption = '') =>
        disclosures([
          [
            i === 4 ? 'Raw MI values and rounding' : 'Raw MI values',
            '<p>Display MI = raw MI × 100.' +
              caption +
              '</p>' +
              rows.map(([label, value]) => line(label, value)).join(''),
          ],
        ]);
      const starting = () => [a, b].map((t) => [n[t], baseline(t).toFixed(6)]);
      const rawShift = () => [
        ['Seed', signed(g.seedGap, 6)],
        ['Résumé', signed(g.resumeGap, 6)],
      ];
      const signedNote =
        ' Signed values use ' +
        n[a] +
        '’s perspective. MI calculates totals before rounding each displayed value.';
      let body = '',
        raw = '';
      if (i === 0) {
        body =
          '<p class="copy">Baseline MI compares each team with its tournament field. These scores include the baseline weight, before seed and résumé enter the calculation.</p><div class="scoreList">' +
          [a, b]
            .map((t) => '<div>' + badge(t, 'Seed ' + seed(t)) + '<b>' + score(baseline(t)) + ' MI</b></div>')
            .join('') +
          '</div>';
        raw = rawValues(
          starting(),
          ' The values below already include the baseline weight of ' + MI_SCORE_WEIGHTS.baseline + '.'
        );
      } else if (i === 1 || i === 2) {
        const isSeed = i === 1,
          term = isSeed ? 'seed' : 'resume',
          gap = isSeed ? g.seedGap : g.resumeGap;
        const teams = [TEAMS[n[a]], TEAMS[n[b]]];
        const input = (t, j) =>
          isSeed
            ? 'No. ' + seed(t) + ' seed · ' + region(t)
            : teams[j].resumeTier + ' · Index ' + teams[j].resumeIndex.toFixed(3);
        const why = isSeed
          ? 'Each step toward No. 1 adds about ' +
            ((100 * MI_SCORE_WEIGHTS.seed) / 5).toFixed(1) +
            ' MI relative to the other team. Seed Fit is a separate comparison with earlier fields.'
          : 'MI weighs quality wins, losses to weaker opponents, schedule strength and win rate. The continuous index sets this contribution. The tier also affects Baseline MI.';
        body =
          '<div class="resultBox">' +
          (gap === 0 ? '' : logo(gap > 0 ? a : b)) +
          '<div><span class="eyebrow">' +
          (isSeed ? 'Seed' : 'Résumé') +
          ' edge</span><strong>' +
          (gap === 0 ? 'Even' : Readout.amount(gap) + ' MI for ' + edgeName(gap)) +
          '</strong></div></div>' +
          '<div class="scoreList">' +
          [a, b]
            .map(
              (t, j) =>
                '<div>' + badge(t, input(t, j)) + '<b>' + unit(g.components[j][term]) + ' MI</b></div>'
            )
            .join('') +
          '</div>' +
          '<p class="copy">' +
          (isSeed && gap === 0
            ? 'Both teams are No. ' + seed(a) + ' seeds. Their equal contributions cancel out of the gap. '
            : '') +
          why +
          '</p>';
        if (!isSeed)
          body +=
            '<table class="stats"><thead><tr><th scope="col">Record</th>' +
            teams.map((t) => '<th scope="col">' + t.name + '</th>').join('') +
            '</tr></thead><tbody>' +
            [1, 2, 3, 4]
              .map(
                (q) =>
                  '<tr><th scope="row">Q' +
                  q +
                  '</th>' +
                  teams.map((t) => '<td>' + t['q' + q + 'w'] + '–' + t['q' + q + 'l'] + '</td>').join('') +
                  '</tr>'
              )
              .join('') +
            '</tbody></table>';
        raw = rawValues(
          [
            [n[a], signed(g.components[0][term], 6)],
            [n[b], signed(g.components[1][term], 6)],
            ['Gap', signed(gap, 6)],
          ],
          signedNote
        );
      } else if (i === 3) {
        const tied = g.pick === null;
        body =
          '<div class="deltaResult">' +
          (tied ? '' : logo(g.pick)) +
          '<div><span class="eyebrow">' +
          (tied ? 'No pick' : Readout.tilt(g.delta)) +
          '</span><strong>' +
          pickLabel(g) +
          '</strong></div><b>' +
          (tied ? '0.0' : unit(Math.abs(g.delta))) +
          ' <small>MI</small></b></div>';
        body +=
          '<p class="copy">' +
          Readout.scoringStory(g, n).join(' ') +
          ' Delta is the gap between final MI scores, measured before rounding.</p>';
        raw = rawValues([[tied ? 'Tie' : n[g.pick] + ' lead', Math.abs(g.delta).toFixed(6)]]);
      } else {
        body = results.scoreMath(g);
        raw = rawValues(
          [
            ...starting().map(([label, v]) => [label + ' weighted baseline', v]),
            ['Weighted baseline gap', signed(g.gap, 6)],
            ...rawShift(),
            ['Net shift', signed(g.shift, 6)],
            [n[a] + ' final', g.scores[0].toFixed(6)],
            [n[b] + ' final', g.scores[1].toFixed(6)],
            ['Final Delta', signed(g.delta, 6)],
          ],
          signedNote
        );
      }
      const replace = dlg.open && dlg.dataset.kind === 'calculation';
      modal(titles[i], tabs + body + raw, {
        kind: 'calculation',
        symbol: 'calc',
        kicker: gameContext(),
        push: !replace,
        focus: replace ? '[data-act=calc' + i + ']' : '',
        foot: button('guide', icon('book') + 'Model guide', 'quiet') + button('close', 'Done', 'solid'),
      });
    }
    function baseline(t) {
      return g.baselines[t === a ? 0 : 1];
    }
    function vol() {
      const levels = ['Stable', 'Low', 'Moderate', 'High', 'Extreme'];
      const chances = [a, b].map((t, i) => n[t] + ' ' + miFormatProbability(g.probabilities[i])).join(' · ');
      const scale =
        '<div class="volScale">' +
        levels
          .map(
            (t, i) =>
              '<span class="' +
              (g.tier === t ? 'marked' : '') +
              '"><b>' +
              t +
              '</b><small>' +
              ['1–29', '30–49', '50–69', '70–84', '85–100'][i] +
              '</small></span>'
          )
          .join('') +
        '</div>';
      const body =
        '<div class="volHero">' +
        gauge(g.vol) +
        '<div><strong>' +
        g.tier +
        '</strong><p>' +
        chances +
        '</p></div></div>' +
        scale +
        '<p class="copy">Volatility measures uncertainty about the winner. A 50/50 matchup scores 100. A 90/10 matchup scores 37.</p>' +
        disclosures([
          [
            'Playing style',
            inputTable(5, n[a], n[b], stats) +
              '<p>These four style readings are separate from the win probabilities and the volatility meter.</p>',
          ],
          [
            'How the rating works',
            '<p>Use either team’s unrounded win probability p, from 0 to 1. Round 1 + 396 × p × (1 − p) to the nearest whole number. Swapping teams leaves volatility unchanged.</p>',
          ],
        ]);
      modal('Matchup volatility', body, {
        symbol: 'gauge',
        kicker: n[a] + ' vs ' + n[b],
        kind: 'volatility',
        foot: button('guide', icon('book') + 'Model guide', 'quiet') + button('close', 'Done', 'solid'),
      });
    }
    function guide() {
      const bands = (list, tie) =>
        '<div class="rules">' +
        line(tie, 'Exactly 0') +
        list
          .map(([val, label], i) =>
            line(
              label,
              (i === 0 ? 'Above 0' : Math.round(list[i - 1][0] * 100)) +
                (val === Infinity ? ' and up' : ' to under ' + Math.round(val * 100))
            )
          )
          .join('') +
        '</div>';
      modal(
        'Model guide',
        disclosures([
          [
            'How to read the pick',
            '<p>MI starts with how each team compares with its tournament field, then factors in seed and résumé. A lower seed number helps. The higher unrounded score wins the pick. An exact tie is a Push.</p><p>The breakdown names the team each term helps. The signs show how those advantages combine for the pick. In Score math, the signed raw gaps use the first team’s perspective.</p><p>The raw score is approximately ' +
              MI_SCORE_WEIGHTS.baseline.toFixed(6) +
              ' × raw Baseline MI + ' +
              MI_SCORE_WEIGHTS.resume.toFixed(6) +
              ' × résumé index − ' +
              MI_SCORE_WEIGHTS.seed.toFixed(6) +
              ' × seed / 5. The model uses full precision and displays scores multiplied by 100.</p>',
          ],
          [
            'Win probability and volatility',
            '<p>Win probability estimates each team’s chance of winning. The closer those chances are to 50%, the more uncertain the pick.</p><p>Let L be the first team’s raw score minus the second team’s. Its win probability is 1 / (1 + exp(−L)). The other team gets the remaining probability.</p><p>Volatility measures uncertainty about the winner. With either win probability p, round 1 + 396 × p × (1 − p). A 50/50 matchup scores 100. Team style readings are separate.</p>',
          ],
          [
            'Tilt and the final pick',
            '<p>Tilt describes how strongly MI favors its pick. A larger gap between the final MI scores means a stronger Tilt. MI uses the unrounded gap to choose the label. The ranges below are in MI units and don’t predict the point margin.</p>' +
              bands(Readout.tiltBands, 'Push'),
          ],
          [
            'Interaction strength',
            '<p>All five channels are diagnostics. They compare playing styles and never change the pick, win probabilities or volatility. Each side of the scale spans 175 diagnostic units and expands equally for larger edges.</p>' +
              bands(Readout.edgeBands, 'Even') +
              '<p>Labels use full precision. An edge can round to a boundary without reaching it. Exact zero alone is even.</p>',
          ],
          [
            'Upset watch',
            '<p>The underdog is the team with the larger seed number. MI checks six ways it could win. Two involve forcing turnovers, two involve three-point shooting, and the others cover defending the basket and creating extra shots.</p><p><strong>How a team could win</strong> appears below the five comparisons when the season stats suggest an opening. If the underdog also has an advantage of at least 20 on MI’s scale in that area, <strong>Upset watch</strong> appears beside the pick. If MI already favors the underdog, the link reads <strong>MI picks the upset</strong>.</p><p>Open <strong>See the numbers</strong> for team stats and the size of each advantage on MI’s scale. A bigger number means a stronger advantage in that part of the game. These comparisons never change scores, win probabilities, volatility or bracket picks. MI checks each new opponent separately.</p>',
          ],
          [
            'When the seeds match',
            '<p>Neither team gets a seed advantage. MI uses the teams’ weighted baselines and résumés to make the pick.</p><p><strong>Keys to the matchup</strong> shows what each team could do to win. MI checks both sides and shows the link beside the pick if either team has a matching advantage of 20 or more. Otherwise, look below the five comparisons.</p>',
          ],
          [
            'Reading the title path',
            '<p>The linked rounds show projected opponents. A positive MI gap favors the team you follow. A negative gap favors the opponent. “Baseline lead flips” means the opponent led on weighted baseline before seed or résumé changed the pick. An advantage in one game can disappear against the next opponent.</p>',
          ],
          [
            'Scenarios and saved picks',
            '<p>Try the other team to preview changes to later games. The model’s bracket stays intact. Undo reverses the last change. Save keeps the matchup and its picks in this browser. Saved matchups and shared links keep the tournament year, teams and your choices. The current model supplies the forecast.</p>',
          ],
          [
            'Field and limitations',
            '<p>' +
              release +
              ' uses fixed weights estimated from 2011–2025 tournaments. Historical forecasts can overlap the training data. Some season cutoff dates remain unverified. The bracket shows projections.</p>',
          ],
        ]),
        { symbol: 'book', kicker: release, kind: 'guide', foot: button('close', 'Done', 'solid') }
      );
    }

    const savedIndex = () => saved.findIndex((s) => serial(s) === serial(snapshot()));
    const isScenario = () => Object.keys(changes).length > 0;
    const mode = () =>
      special
        ? specialName(special)
        : isScenario()
          ? 'My scenario'
          : hasPair() && slot < 0
            ? 'Quick comparison'
            : 'MI forecast';
    function render(focus, announce = true) {
      if (building) {
        setup.draw(focus);
        window.miMonitor?.record('setup');
        return;
      }
      $('.share').disabled = !hasPair();
      if (!hasPair()) {
        viewingCard = false;
        main.innerHTML =
          '<section class="panel recover"><h1>' +
          year +
          ' tournament</h1>' +
          (invalidLink
            ? '<p role="alert">This link could not be opened. Choose a matchup or open a saved one.</p>'
            : '') +
          button('home', 'Set up a matchup', 'solid') +
          button('bracket', 'View bracket', 'quiet') +
          button('saved', 'Saved matchups', 'quiet') +
          '</section>';
        return;
      }
      // Refresh preserves the selected teams and round. Only Compare writes a new log entry.
      history.replaceState(viewingCard ? history.state : null, '', link());
      g = game(a, b);
      slot = !special && r === meeting(a, b) ? slotFor(tree, a, b) : -1;
      route = path(tree, follow);
      const isSaved = savedIndex() >= 0,
        old = Object.fromEntries(
          [...main.querySelectorAll('.bar')].map((el) => [el.dataset.bar, el.style.width])
        ),
        prev = main.querySelector('.needle')?.style.transform;
      const side = slot < 0 ? 'Quick comparison' : r < rounds.length - 2 ? region(a) : 'National';
      const school = (id) => ({ name: n[id], colors: palette(info[id], stats[n[id]].third).colors });
      const [left, right] = styleColors(school(a), school(b));
      for (const [key, colors] of [
        ['left', left],
        ['right', right],
      ]) {
        main.style.setProperty('--' + key + '-light', colors.bar);
        main.style.setProperty('--' + key + '-dark', colors.darkBar);
      }
      main.classList.toggle(
        'pattern',
        needsBarPattern(left.bar, right.bar) || needsBarPattern(left.darkBar, right.darkBar)
      );
      const scenario = isScenario()
        ? 'My scenario · ' +
          n[tree.at(-1)[2]] +
          ' wins the title' +
          (slot >= 0 && changes[slot] !== undefined ? ' · You picked ' + n[tree[slot][2]] : '')
        : '';
      const notice = warnings.length
        ? '<p class="note" role="status">' + warnings.map(miEscapeHtml).join(' · ') + '</p>'
        : '';
      if (viewingCard) {
        main.innerHTML = notice + '<div class="scView"></div>';
        card.mount(main.querySelector('.scView'), {
          g,
          round: special === 'playin' ? 'First4' : Courtside.rounds[r],
          context: [year, special ? specialName(special) : side, special === 'playin' ? '' : rounds[r]]
            .filter(Boolean)
            .join(' · '),
          colors: [left, right],
          scenario,
          saved: isSaved,
          section: cardSection,
          opened,
          onSection: (i) => (cardSection = i),
        });
        document.title = n[a] + ' vs ' + n[b] + ' | Full scorecard';
        window.miMonitor?.record('scorecard');
        if (focus) main.querySelector('[data-act="' + focus + '"]')?.focus({ preventScroll: true });
        return;
      }
      const warning = upset.inspect(g);
      // The breadcrumb already identifies quick comparisons.
      const visibleMode = slot < 0 && !special && !scenario ? '' : mode();
      main.innerHTML =
        notice +
        '<h1 class="sr">' +
        n[a] +
        ' versus ' +
        n[b] +
        '</h1>' +
        results.context({
          year,
          side,
          stage: special ? specialName(special) : rounds[r],
          special,
          mode: visibleMode,
          scenario,
          saved: isSaved,
          canUndo: undo.length > 0,
        }) +
        '<section class="board panel"><div class="arena">' +
        team(a, 0) +
        team(b, 1) +
        '</div>' +
        results.forecast(g, warning?.elevated ? upset.cue(warning, g.pick) : '') +
        '</section>' +
        (impact && !special && r === meeting(a, b) ? impact.notice(a, b, r) : '') +
        '<div class="dashboard"><div class="analysisColumn">' +
        results.breakdown(g) +
        results.channels(g, opened, warning && !warning.elevated ? upset.cue(warning, g.pick) : '') +
        '</div>' +
        results.journey({ tree, follow, changes, slot, route, special, warning }) +
        '</div><div class="foot"><span>' +
        release +
        (visibleMode ? ' &nbsp;·&nbsp; ' + visibleMode : '') +
        '</span></div>';
      fitTeamNames();
      // Stage all changes before one layout read so the needle and bars move together.
      if (!reduced.matches) {
        const updates = [];
        function stage(el, prop, before) {
          if (!before || before === el.style[prop]) return;
          const after = el.style[prop];
          el.style[prop] = before;
          updates.push(() => {
            el.style[prop] = after;
          });
        }
        main.querySelectorAll('.bar').forEach((el) => stage(el, 'width', old[el.dataset.bar]));
        stage(main.querySelector('.needle'), 'transform', prev);
        if (updates.length) {
          void main.offsetWidth;
          updates.forEach((commit) => commit());
        }
      }
      if (focus) main.querySelector('[data-act="' + focus + '"]')?.focus({ preventScroll: true });
      if (announce)
        $('#announce').textContent =
          n[a] +
          ' versus ' +
          n[b] +
          '. MI pick ' +
          pickLabel(g) +
          '. Win probability ' +
          results.probability(g) +
          '. Matchup volatility ' +
          g.vol +
          ' out of 100, ' +
          g.tier +
          '. ' +
          mode() +
          '.';
      main.querySelectorAll('button').forEach((el) => {
        if (/^(team[01]|follow|guide|try|share|bracket|vol|metric[0-3]|math)$/.test(el.dataset.act))
          el.setAttribute('aria-haspopup', 'dialog');
      });
      tips.result({
        matchup: [a, b, r, special].join('/'),
        onPath: slot >= 0,
        opening: expanded && r === 0,
        championship: r === rounds.length - 1,
        push: g.pick === null,
        changed: focus === 'undo',
      });
      document.title = n[a] + ' vs ' + n[b] + ' | Madness Index';
      window.miMonitor?.record('forecast');
      if (fromCompare) {
        fromCompare = false;
        window.miMonitor?.completeComparison();
      }
    }

    function picker(i) {
      editSide = i;
      openTeamPicker(i, [a, b]);
    }

    // Keep setup edits in the draft. Result edits still use the existing select action.
    function openTeamPicker(i, slots, onPick) {
      const initial = slots[i],
        other = slots[1 - i],
        esc = miEscapeHtml;
      const pair = onPick
        ? ''
        : '<div class="selectPair">' +
          slots
            .map((t, j) =>
              button(
                'edit' + j,
                badge(t, 'Seed ' + seed(t) + ' · ' + region(t)) + icon('down'),
                'pickSide',
                'aria-pressed="' + (i === j) + '"'
              )
            )
            .join('') +
          '</div>';
      const regions = ['East', 'Midwest', 'South', 'West'];
      const browse = matchMedia('(pointer:coarse)').matches || navigator.maxTouchPoints > 0;
      const searchBox =
        '<label class="find">' +
        icon('search') +
        '<input type="search" id="search" placeholder="School or seed" aria-label="Search by school, nickname or seed" title="Search by school, nickname or seed" autocomplete="off" autocorrect="off" spellcheck="false" enterkeyhint="search"' +
        (browse ? '' : ' autofocus') +
        '></label>';
      const filterBox =
        '<label class="regionFilter"><select id="teamRegion" aria-label="Filter by region"><option value="">All regions</option>' +
        regions.map((name) => '<option>' + name + '</option>').join('') +
        '</select>' +
        icon('down') +
        '</label>';
      const title = validTeam(initial)
        ? 'Change ' + esc(n[initial])
        : validTeam(other)
          ? 'Choose opponent'
          : 'Choose a team';
      modal(
        title,
        pair +
          '<div class="teamSearch">' +
          searchBox +
          filterBox +
          '</div><div id="count" class="listHead" role="status"></div><div id="options" class="optionList"></div>',
        {
          kind: 'picker',
          symbol: 'people',
          kicker: year + (validTeam(other) ? ' · Against ' + esc(n[other]) : ' tournament'),
          push: !dlg.open,
        }
      );
      const search = $('#search'),
        filter = $('#teamRegion'),
        list = $('#options');
      const normalize = (value) =>
        value
          .toLowerCase()
          .replace(/[.’']/g, '')
          .replace(/[-\s]+/g, ' ')
          .trim();
      const teams = n
        .map((name, t) => ({
          t,
          name,
          terms: [name, nicknames[t], region(t), ...(getTeamBranding(name)?.aliases || [])].map(normalize),
        }))
        .sort((x, y) => x.name.localeCompare(y.name));
      function rows() {
        const q = normalize(search.value),
          number = q.match(/^#?(\d{1,2})$/);
        const matches = teams.filter(
          ({ t, terms }) =>
            (!filter.value || region(t) === filter.value) &&
            (number ? seed(t) === +number[1] : terms.some((term) => term.includes(q)))
        );
        if (q)
          matches.sort(
            (x, y) => Number(normalize(y.name).startsWith(q)) - Number(normalize(x.name).startsWith(q))
          );
        $('#count').textContent = matches.length + ' ' + (matches.length === 1 ? 'team' : 'teams');
        list.innerHTML =
          matches
            .map(({ t, name }) => {
              const current = t === initial,
                blocked = t === other;
              const status = current ? 'Selected' : blocked ? 'Opponent' : '';
              const label =
                '<span class="optName">' +
                esc(name) +
                '<small class="optMeta">Seed ' +
                seed(t) +
                ' · ' +
                esc(region(t)) +
                '</small></span>';
              return button(
                (onPick ? 'selectHome' : 'select') + t,
                logo(t) +
                  label +
                  (status ? '<small>' + status + '</small>' : '') +
                  icon(current ? 'check' : blocked ? 'lock' : onPick ? 'plus' : 'next'),
                'teamOption' + (current ? ' current' : ''),
                status ? 'disabled' : ''
              );
            })
            .join('') ||
          '<div class="empty"><b>No matching teams</b><p>Try a school name, nickname or seed number, or clear the region filter.</p>' +
            button('allTeams', 'Show all teams', 'quiet') +
            '</div>';
        list.scrollTop = 0;
      }
      list.onclick = (e) => {
        const btn = e.target.closest('button:enabled');
        if (!btn) return;
        if (btn.dataset.act === 'allTeams') {
          search.value = '';
          filter.value = '';
          rows();
          if (!browse) search.focus();
        } else if (onPick) onPick(Number(btn.dataset.act.slice('selectHome'.length)), i);
      };
      search.oninput = filter.onchange = rows;
      rows();
      search.onkeydown = (e) => {
        if (e.isComposing || !['ArrowDown', 'Enter'].includes(e.key)) return;
        e.preventDefault();
        const first = list.querySelector('button:enabled');
        if (e.key === 'Enter') first?.click();
        else first?.focus();
      };
      list.onkeydown = (e) => {
        if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(e.key)) return;
        const opts = [...list.querySelectorAll('button:enabled')],
          pos = opts.indexOf(e.target);
        e.preventDefault();
        (e.key === 'Home'
          ? opts[0]
          : e.key === 'End'
            ? opts.at(-1)
            : e.key === 'ArrowUp'
              ? opts[pos - 1] || search
              : opts[pos + 1] || e.target
        )?.focus();
      };
    }
    function gamesCard(x, y, p, i, z, rows) {
      const match = game(x, y),
        override = changes[i] !== undefined;
      return button(
        'game' + i,
        '<span class="gameCardHeader"><span>' +
          (z < rounds.length - 2 ? region(x) : rounds[z]) +
          '</span><span>' +
          Readout.tilt(match.delta) +
          ' · ' +
          Readout.amount(match.delta) +
          ' MI</span></span>' +
          [x, y]
            .map(
              (t) =>
                '<span class="gameTeam"><span class="seedNo">' +
                seed(t) +
                '</span>' +
                logo(t) +
                '<span>' +
                n[t] +
                '</span>' +
                (t === p ? '<b>' + icon('check') + (override ? 'Your pick' : 'MI pick') + '</b>' : '') +
                '</span>'
            )
            .join('') +
          (impact ? impact.card(i, rows) : ''),
        'gameCard' + (i === slot ? ' current' : ''),
        i === slot ? 'aria-current="true"' : ''
      );
    }

    function bracket() {
      window.miMonitor?.record('bracket');
      let z = impact && !hasPair() ? impact.firstRound() : r;
      const rows = impact?.data();
      const report = impact
        ? button(
            'dependencies',
            icon('route') + 'Bracket dependency report' + icon('next'),
            'impactLink',
            'aria-haspopup="dialog"'
          )
        : '';
      const labels = ['R64', 'R32', 'S16', 'E8', 'F4', 'Title'];
      if (expanded) labels.unshift('OR');
      const tabs = labels
        .map((label, i) =>
          button(
            'round' + i,
            label,
            'round',
            'aria-label="' + label + ' · ' + rounds[i] + '" aria-pressed="' + (i === z) + '"'
          )
        )
        .join('');
      modal(
        year + ' bracket',
        '<div class="champion">' +
          badge(tree.at(-1)[2], 'Projected champion') +
          icon('trophy') +
          '</div>' +
          report +
          '<div id="rounds"  role="group" aria-label="Choose a round" style="--pos:' +
          z +
          '">' +
          tabs +
          '</div><div id="gamesTitle" aria-live="polite"></div><div id="games"></div>',
        { kind: 'bracket', kicker: mode(), symbol: 'bracket' }
      );
      const strip = $('#rounds'),
        buttons = [...strip.querySelectorAll('button')],
        last = buttons.length - 1;
      if (expanded) strip.style.setProperty('--round-count', buttons.length);
      function games(next) {
        z = next;
        strip.style.setProperty('--pos', z);
        buttons.forEach((b, i) => {
          b.setAttribute('aria-pressed', i === z);
          b.tabIndex = i === z ? 0 : -1;
        });
        const count = (starts[z + 1] ?? tree.length) - starts[z];
        $('#gamesTitle').textContent = rounds[z] + ' · ' + count + (count === 1 ? ' game' : ' games');
        $('#games').innerHTML = tree
          .map(([x, y, p], i) => (round(i) !== z ? '' : gamesCard(x, y, p, i, z, rows)))
          .join('');
        $('#games').scrollTop = 0;
      }
      games(z);
      buttons.forEach((b, i) => (b.onclick = () => games(i)));
      strip.onkeydown = (e) => {
        const target = {
          ArrowRight: Math.min(last, z + 1),
          ArrowLeft: Math.max(0, z - 1),
          Home: 0,
          End: last,
        }[e.key];
        if (typeof target !== 'number') return;
        e.preventDefault();
        games(target);
        buttons[target].focus();
      };
      let startX = null,
        dragging = false,
        skip = false;
      const nearest = (x) =>
        Math.max(
          0,
          Math.min(
            last,
            Math.floor((buttons.length * (x - strip.getBoundingClientRect().left)) / strip.clientWidth)
          )
        );
      strip.onpointerdown = (e) => {
        if (e.button === 0) {
          startX = e.clientX;
          skip = false;
        }
      };
      strip.onpointermove = (e) => {
        if (startX === null || (!dragging && Math.abs(e.clientX - startX) < 6)) return;
        dragging = true;
        strip.setPointerCapture(e.pointerId);
        strip.style.setProperty('--pos', nearest(e.clientX));
      };
      strip.onpointerup = (e) => {
        if (dragging) {
          games(nearest(e.clientX));
          buttons[z].focus();
          skip = true;
        }
        dragging = false;
        startX = null;
      };
      strip.onpointercancel = () => {
        dragging = false;
        startX = null;
        strip.style.setProperty('--pos', z);
      };
      strip.addEventListener(
        'click',
        (e) => {
          if (skip && e.detail) {
            e.stopImmediatePropagation();
            skip = false;
          }
        },
        true
      );
    }

    function attempt() {
      const current = tree[slot][2],
        next = current === a ? b : a,
        edits = { ...changes, [slot]: next };
      if (g.pick === next) delete edits[slot];
      if (impact && round(slot) === 0) return impact.preview({ [slot]: next });
      const { tree: copy, dropped } = branch(tree, edits, changes);
      dropped.forEach((i) => delete edits[i]);
      plan = { copy, edits };
      const diffs = copy.flatMap(([x, y, p], i) =>
        copy[i] === tree[i]
          ? []
          : [
              '<div class="changeStep"><span class="stepRound">' +
                rounds[round(i)] +
                '</span>' +
                badge(p, n[x] + ' vs ' + n[y]) +
                '<span class="stepMeta">' +
                (i === slot
                  ? 'Your choice'
                  : edits[i] !== undefined
                    ? 'Your pick'
                    : tree[i][2] === p
                      ? 'Pick holds'
                      : 'MI pick') +
                '</span></div>',
            ]
      );
      const before = tree.at(-1)[2],
        after = copy.at(-1)[2];
      const champ =
        before === after
          ? '<div class="champion">' +
            badge(after, 'Projected champion unchanged') +
            icon('trophy') +
            '</div>'
          : '<h3 class="previewTitle">Projected champion</h3><div class="beforeAfter"><div><small>Before</small>' +
            badge(before) +
            '</div><div><small>After</small>' +
            badge(after) +
            '</div></div>';
      const warning = dropped.length
        ? '<div class="notice">' +
          icon('alert') +
          '<div><b>These picks would be removed</b><p>' +
          dropped.map((i) => rounds[round(i)] + ' · ' + n[changes[i]]).join('<br>') +
          '</p>These teams can no longer advance.</div></div>'
        : '';
      const compactPreview =
        diffs.length > 3 ||
        (diffs.length > 1 && matchMedia('(max-width:660px) and (max-height:700px)').matches);
      modal(
        'Advance ' + n[next] + '?',
        champ +
          (compactPreview
            ? disclosures([[diffs.length + ' games affected', diffs.join('')]])
            : '<div class="listHead">' +
              diffs.length +
              ' of ' +
              tree.length +
              ' games affected</div>' +
              diffs.join('')) +
          warning +
          '<p class="caption">' +
          (Object.keys(edits).length
            ? 'This changes only your bracket. Undo restores your previous picks.'
            : 'This restores the MI forecast.') +
          '</p>',
        {
          symbol: 'route',
          kind: 'scenario',
          kicker: 'Scenario preview · ' + rounds[r],
          foot: button('close', 'Cancel', 'quiet') + button('apply', 'Apply changes', 'solid'),
        }
      );
    }
    function followSheet() {
      modal(
        'Follow a team',
        '<p class="copy">Choose a team to see its projected opponents. A positive MI gap favors the team you follow.</p>' +
          [a, b]
            .map((t) => {
              const trail = path(tree, t),
                last = trail.at(-1),
                wins = trail.filter((x) => x.win).length;
              return button(
                'track' + t,
                badge(
                  t,
                  wins +
                    ' ' +
                    (wins === 1 ? 'win' : 'wins') +
                    ' · ' +
                    (last.win ? 'Projected champion' : 'Out in the ' + rounds[round(last.i)])
                ) + icon(follow === t ? 'check' : 'next'),
                'followChoice' + (follow === t ? ' current' : ''),
                'aria-pressed="' + (follow === t) + '"'
              );
            })
            .join(''),
        { symbol: 'route', kicker: 'Path to the title', kind: 'follow' }
      );
    }
    function removeSheet(i) {
      const s = saved[i];
      if (!s) return;
      modal(
        'Remove saved matchup?',
        boardlet(s.a, s.b) +
          '<p class="copy">This removes the saved copy from this browser. Your open matchup and the model forecast stay intact.</p>',
        {
          symbol: 'trash',
          kicker: 'Saved matchups',
          kind: 'remove',
          foot:
            button(stack.length || dlg.open ? 'back' : 'close', 'Cancel', 'quiet') +
            button('remove' + i, icon('trash') + 'Remove', 'danger'),
        }
      );
    }
    function save() {
      const at = savedIndex();
      if (at >= 0) return removeSheet(at);
      saved.unshift(snapshot());
      write();
      render('save', false);
      if (storeOK) window.miMonitor?.record('save');
      toast(
        storeOK ? 'Matchup saved in this browser.' : 'Storage unavailable. Saved for this session only.',
        storeOK ? 'save' : 'alert'
      );
    }
    function savedSheet() {
      const cards = saved
        .map((s, i) => {
          const match = game(s.a, s.b),
            scenario = Object.keys(s.changes).length > 0;
          const projection = branch(original, s.changes).tree;
          const actual = meeting(s.a, s.b);
          const index = !s.special && (s.round ?? actual) === actual ? slotFor(projection, s.a, s.b) : -1;
          const choice = s.changes[index],
            kind = specialName(s.special);
          const details =
            '<b>' +
            n[s.a] +
            ' vs ' +
            n[s.b] +
            '</b>' +
            '<small>' +
            (kind ? kind + ' · ' : '') +
            'MI pick · ' +
            pickLabel(match) +
            ' · ' +
            Readout.tilt(match.delta) +
            '</small>' +
            (choice !== undefined ? '<small class="savedPick">Your pick · ' + n[choice] + '</small>' : '') +
            '<small>' +
            (scenario ? 'Scenario champion' : 'Projected champion') +
            ' · ' +
            n[projection.at(-1)[2]] +
            '</small>';
          return (
            '<div class="savedRow">' +
            button(
              'load' + i,
              '<span class="savedTeams">' +
                logo(s.a) +
                logo(s.b) +
                '</span>' +
                '<span class="savedText">' +
                details +
                '</span>' +
                icon('next'),
              'savedItem'
            ) +
            button(
              'forget' + i,
              icon('trash'),
              'circle',
              'aria-label="Remove ' + n[s.a] + ' vs ' + n[s.b] + '"'
            ) +
            '</div>'
          );
        })
        .join('');
      modal(
        'Saved matchups',
        cards ||
          '<div class="empty">' +
            icon('save') +
            '<b>Keep a matchup for later</b><p>Save both teams and all your bracket choices together in this browser.</p>' +
            (hasPair() ? boardlet() : '') +
            '</div>',
        {
          kind: 'saved',
          symbol: 'save',
          kicker: saved.length + ' saved · ' + (storeOK ? 'This browser' : 'Session only'),
          push: false,
          foot:
            hasPair() && savedIndex() === -1
              ? button('saveHere', icon('save') + 'Save this matchup', 'solid')
              : button('close', 'Done', 'solid'),
        }
      );
    }
    function share() {
      window.miMonitor?.record('share');
      const text =
        n[a] +
        ' ' +
        score(g.scores[0]) +
        ' vs ' +
        n[b] +
        ' ' +
        score(g.scores[1]) +
        ' MI\nModel pick · ' +
        pickLabel(g) +
        ' · ' +
        Readout.tilt(g.delta) +
        '\n' +
        explanation() +
        '\nVolatility · ' +
        g.tier +
        ' (' +
        g.vol +
        '/100)\n' +
        mode() +
        ' · Projected champion ' +
        n[tree.at(-1)[2]] +
        (slot >= 0 && changes[slot] !== undefined ? '\nYour pick · ' + n[tree[slot][2]] : '') +
        '\n' +
        release;
      const url = link();
      modal(
        'Share matchup',
        boardlet() +
          '<div class="sharePreview"><b>MI pick · ' +
          pickLabel(g) +
          ' · ' +
          Readout.tilt(g.delta) +
          '</b><p>' +
          explanation() +
          '</p>' +
          line('Volatility', g.tier + ' · ' + g.vol + '/100') +
          line('Projected champion', n[tree.at(-1)[2]]) +
          (slot >= 0 && changes[slot] !== undefined ? line('Your pick', n[tree[slot][2]]) : '') +
          '</div><p class="caption">' +
          icon('lock') +
          'The link includes the matchup and any bracket picks you’ve made.</p>' +
          button(
            'image',
            icon('download') + '<span>Save <span class="wideText">matchup </span>image</span>',
            'scDownload'
          ) +
          '<div id="copied" role="status"></div>',
        {
          kind: 'share',
          symbol: 'share',
          kicker: mode(),
          foot:
            button('copy', icon('copy') + 'Copy summary', 'quiet') +
            button('link', icon('link') + 'Copy link', 'solid'),
        }
      );
      const status = $('#copied');
      $('#modal [data-act=image]').onclick = async () => {
        const caption = slot >= 0 && changes[slot] !== undefined ? 'Your pick · ' + n[tree[slot][2]] : mode();
        try {
          await card.download({ g, round: special === 'playin' ? 'First Four' : rounds[r], caption });
          status.textContent = 'Matchup image ready.';
        } catch {
          status.textContent = 'Image unavailable. You can still copy the summary or link.';
        }
      };
      for (const id of ['copy', 'link'])
        $('#modal [data-act=' + id + ']').onclick = async () => {
          const value = id === 'copy' ? text : url;
          try {
            await navigator.clipboard.writeText(value);
            if (id === 'link') window.miMonitor?.record('link_copied');
            status.innerHTML = icon('check') + (id === 'copy' ? 'Summary copied' : 'Link copied');
          } catch {
            status.innerHTML =
              '<label>Use Copy on the selected text.<textarea readonly rows="4"></textarea></label>';
            const field = status.querySelector('textarea');
            field.value = value;
            field.focus();
            field.select();
          }
        };
    }

    // Leave the draft intact in browser history when opening a bracket game.
    function openPair(x, y, t, f = 'team0', z = meeting(x, y), kind = '') {
      if (building) {
        const q = new URLSearchParams({ year, a: n[x], b: n[y], round: Courtside.rounds[z], run: 1 });
        return location.assign('matchup.html?' + q);
      }
      viewingCard = false;
      if (x !== a || y !== b || r !== z || special !== kind) recordPair(x, y, z, kind);
      special = kind;
      a = x;
      b = y;
      follow = t;
      r = z;
      dlg.close();
      render(f);
      window.scrollTo(0, 0);
    }
    function openSaved(s) {
      if (building)
        return location.assign('matchup.html?year=' + year + '#mi=' + encodeURIComponent(serial(s)));
      viewingCard = false;
      if (hasPair()) undo.push(snapshot());
      restore(s);
      dlg.close();
      render('team0');
      window.scrollTo(0, 0);
    }
    function more() {
      const item = (id, heading, desc, symbol) =>
        button(
          id,
          icon(symbol) + '<span><b>' + heading + '</b><small>' + desc + '</small></span>' + icon('next'),
          'menuLine'
        );
      modal(
        'More',
        (viewingCard && hasPair()
          ? item('returnMatch', 'Back to matchup', 'Prediction and path to the title', 'back')
          : hasPair()
            ? item(
                'scorecard',
                'Full scorecard',
                'Tournament Identity, Seed Fit, Profile Marks and glossary',
                'chart'
              )
            : item('home', 'Set up a matchup', 'Choose teams, round or Sandbox', 'people')) +
          (impact
            ? item(
                'dependencies',
                'Bracket dependency report',
                'Opening Round results and affected picks',
                'route'
              )
            : '') +
          item('leaders', 'Field Leaders', 'Top teams in the ' + year + ' field', 'trophy') +
          item('log', 'Matchup log', 'Recent comparisons on this device', 'undo') +
          item('season', 'Tournament year', year + ' · Change the field', 'bracket') +
          (viewingCard ? '' : tips.menu()) +
          item('guide', 'Model guide', 'Scoring, volatility and bracket scenarios', 'book'),
        { symbol: 'book', about: true }
      );
    }
    function selection() {
      const args = new URLSearchParams({
        year,
        a: n[a],
        b: n[b],
        round: special === 'playin' ? 'First4' : Courtside.rounds[r],
      });
      if (special === 'sandbox') args.set('sandbox', '1');
      return args;
    }
    function editSetup() {
      const args = selection();
      location.assign('index.html?' + args);
    }
    // Switch views without navigating away from the forecast or losing undo history.
    function showView(cardActive) {
      dlg.close();
      viewingCard = cardActive;
      cardSection = 0;
      render(null, false);
      window.scrollTo(0, 0);
      main.querySelector(cardActive ? 'h1' : '.scorecardTool')?.focus({ preventScroll: true });
    }
    function scorecard() {
      if (!hasPair()) return home();
      if (!viewingCard) history.pushState({ fromMatchup: true }, '', link(true));
      showView(true);
    }
    function returnMatch() {
      if (history.state?.fromMatchup) history.back();
      else showView(false);
    }
    if (!building)
      window.addEventListener('popstate', () => {
        if (!location.hash.startsWith('#mi=')) return;
        let state;
        try {
          state = JSON.parse(decodeURIComponent(location.hash.slice(4)));
        } catch {
          return;
        }
        if (!valid(state)) return;
        if (!hasPair() || serial(state) !== serial(snapshot())) {
          restore(state);
          undo = [];
        }
        showView(new URLSearchParams(location.search).get('view') === 'scorecard');
      });
    function leaders() {
      const groups = miBuildFieldLeaderViewModels();
      const rows = groups.map((group) => [
        miEscapeHtml(group.label),
        group.leaders
          .map((l) => {
            const team = n.indexOf(l.team.name);
            return (
              '<div class="leaderRow">' +
              badge(team, 'Seed ' + seed(team) + ' · ' + region(team)) +
              '<b>' +
              miEscapeHtml(l.valueText) +
              '</b></div>'
            );
          })
          .join(''),
      ]);
      modal(
        'Field Leaders',
        disclosures(rows) +
          '<p class="copy">Style Volatility compares individual teams. Matchup volatility measures uncertainty about the winner.</p>',
        { symbol: 'trophy' }
      );
    }
    function log() {
      const rows = miLoadLog()
        .map((entry, i) => {
          const x = n.indexOf(entry.teamA),
            y = n.indexOf(entry.teamB);
          const label = miEscapeHtml(entry.teamA) + ' vs ' + miEscapeHtml(entry.teamB);
          const detail =
            (Number(entry.season) || 'Earlier entry') +
            ' · ' +
            (entry.sandbox ? 'Sandbox' : miEscapeHtml(getRoundLabelFromCode(entry.round) || 'Comparison'));
          const body = '<span><b>' + label + '</b><small>' + detail + '</small></span>';
          return !building &&
            entry.season === year &&
            x >= 0 &&
            y >= 0 &&
            x !== y &&
            !entry.sandbox &&
            entry.round !== 'First4'
            ? button(
                'recent' +
                  ((x * n.length + y) * rounds.length +
                    (eligible(x, y, Courtside.rounds.indexOf(entry.round))
                      ? Courtside.rounds.indexOf(entry.round)
                      : meeting(x, y))),
                body + icon('next'),
                'menuLine'
              )
            : Courtside.years.includes(Number(entry.season))
              ? button('history' + i, body + icon('next'), 'menuLine')
              : '<div class="menuLine">' + body + '</div>';
        })
        .join('');
      modal(
        'Matchup log',
        (rows || '<p>Choose a team or open a bracket game to start your log.</p>') +
          '<p class="copy">Open a matchup to compare it again. Choose Sandbox in matchup setup to try another round.</p>',
        { symbol: 'undo', foot: button('close', 'Done', 'solid') }
      );
    }
    function revisit(entry) {
      if (!entry) return;
      const q = new URLSearchParams({ year: entry.season, a: entry.teamA, b: entry.teamB });
      if (entry.sandbox) {
        q.set('special', 'sandbox');
        if (Courtside.rounds.includes(entry.sandboxRound)) q.set('round', entry.sandboxRound);
      } else if (entry.round === 'First4') q.set('special', 'playin');
      else q.set('round', entry.round);
      location.assign('matchup.html?' + q);
    }
    function season() {
      modal(
        'Tournament year',
        '<div class="yearGrid">' +
          Courtside.years
            .map((y) => button('year' + y, y, '', 'aria-pressed="' + (y === year) + '"'))
            .join('') +
          '</div>' +
          '<p class="copy">Saved matchups stay with their tournament year. Save your scenario before changing fields.</p>',
        {
          symbol: 'bracket',
          foot: isScenario() && savedIndex() < 0 ? button('saveHere', 'Save scenario', 'solid') : '',
        }
      );
    }
    const actions = {
      ...tips.actions,
      more,
      scorecard,
      returnMatch,
      glossary: () => card.glossary(),
      leaders,
      log,
      season,
      editSetup,
      dependencies: () => impact?.report(),
      round64: () => impact?.browse(1),
      seePath: () => {
        const pathPanel = main.querySelector('.path');
        pathPanel.focus({ preventScroll: true });
        pathPanel.scrollIntoView({ block: 'start', behavior: reduced.matches ? 'instant' : 'smooth' });
      },
      extraTools: () =>
        modal('Matchup tools', results.toolsMenu(), { symbol: 'people', kicker: gameContext() }),
      close: () => dismissDialog(dlg),
      home,
      match: () => {
        if (!hasPair()) return home();
        if (viewingCard) return returnMatch();
        $('.team').focus();
        window.scrollTo(0, 0);
      },
      share,
      guide,
      math: () => metric(),
      bracket,
      save,
      team0: () => picker(0),
      team1: () => picker(1),
      vol,
      upset: () => upset.open(g, special ? specialName(special) : rounds[r]),
      follow: followSheet,
      try: attempt,
      apply: () => {
        undo.push(snapshot());
        tree = plan.copy;
        changes = plan.edits;
        follow = tree[slot][2];
        dlg.close();
        render('undo');
        window.miMonitor?.record('apply');
        window.scrollTo(0, 0);
        toast('Projected champion · ' + n[tree.at(-1)[2]]);
      },
      undo: () => {
        if (!undo.length) return;
        viewingCard = false;
        restore(undo.pop());
        render('team0');
        window.scrollTo(0, 0);
        toast('Restored ' + mode() + ' · ' + n[tree.at(-1)[2]]);
      },
      reset: () => {
        undo.push(snapshot());
        changes = {};
        tree = original;
        openPair(a, b, follow, 'team0', r, special);
        toast('Model forecast restored. Undo to return.');
      },
      saved: savedSheet,
      back: popSheet,
      clearToast: () => $('#toast').replaceChildren(),
      saveHere: () => {
        dlg.close();
        save();
      },
    };
    document.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-act]');
      if (!btn || btn.disabled) return;
      const id = btn.dataset.act;
      if (Object.hasOwn(actions, id)) {
        actions[id]();
        return;
      }
      const m = id.match(/^([a-z]+)(\d+)$/);
      if (!m) return;
      const i = Number(m[2]);
      switch (m[1]) {
        case 'impact':
          impact?.details(i);
          break;
        case 'history':
          revisit(miLoadLog()[i]);
          break;
        case 'recent': {
          const x = Math.floor(i / (n.length * rounds.length)),
            y = Math.floor(i / rounds.length) % n.length;
          openPair(x, y, x, 'team0', i % rounds.length);
          break;
        }
        case 'year':
          if (i === year) dlg.close();
          else if (Courtside.years.includes(i)) location.assign('index.html?year=' + i);
          break;
        case 'select': {
          const x = editSide ? a : i,
            y = editSide ? i : b;
          const kind = permitted(special, x, y, r) ? special : '';
          openPair(x, y, i, 'team' + editSide, kind === 'sandbox' ? r : meeting(x, y), kind);
          break;
        }
        case 'track':
          follow = i;
          dlg.close();
          render('follow');
          break;
        case 'load':
          openSaved(saved[i]);
          break;
        case 'game':
          openPair(tree[i][0], tree[i][1], tree[i][2]);
          break;
        case 'route':
          openPair(follow, route.find((x) => x.i === i).other, follow);
          break;
        case 'calc':
        case 'metric':
          metric(i);
          break;
        case 'edit':
          picker(i);
          break;
        case 'forget':
          removeSheet(i);
          break;
        case 'remove': {
          saved.splice(i, 1);
          write();
          if (stack.length) {
            stack.length = 0;
            savedSheet();
            render(null, false);
          } else {
            dlg.close();
            render('save', false);
            toast(storeOK ? 'Removed from saved matchups.' : 'Browser storage unavailable.');
          }
          break;
        }
        case 'explain': {
          toggleDetail($('#why' + i), btn, opened, i);
          break;
        }
      }
    });
    dlg.addEventListener('cancel', (e) => {
      e.preventDefault();
      popSheet();
    });
    dlg.addEventListener('click', (e) => {
      if (e.target === dlg) {
        const d = dlg.getBoundingClientRect();
        if (e.clientX < d.left || e.clientX > d.right || e.clientY < d.top || e.clientY > d.bottom)
          dismissDialog(dlg);
      }
    });
    document.addEventListener('keydown', (e) => {
      if (
        !dlg.open &&
        !viewingCard &&
        (e.ctrlKey || e.metaKey) &&
        e.key.toLowerCase() === 'z' &&
        undo.length
      ) {
        e.preventDefault();
        actions.undo();
      }
    });
    $('.tools button').innerHTML = icon('book');
    $('.share').innerHTML = icon('share') + '<span>Share</span>';
    for (const [key, symbol] of [
      ['match', 'chart'],
      ['bracket', 'bracket'],
      ['saved', 'save'],
      ['more', 'down'],
    ]) {
      const el = $('nav [data-act=' + key + ']');
      el.innerHTML = icon(symbol) + el.textContent;
    }
    document
      .querySelectorAll(
        'header [data-act=bracket],header [data-act=guide],header [data-act=saved],header [data-act=share]'
      )
      .forEach((el) => el.setAttribute('aria-haspopup', 'dialog'));
    if (building) {
      setup = createSetup({
        tips,
        year,
        main,
        info,
        n,
        original,
        round,
        stats,
        warnings,
        openTeamPicker,
        seed,
        region,
        color,
        logo,
        rounds,
        meeting,
        params,
        validTeam,
        impact,
        button,
        icon,
        icons,
        modal,
        dlg,
        $,
        toast,
        stack,
        disclosures,
        actions,
        log,
        guide,
        bracket,
        savedSheet,
        season,
      });
    }
    render(null, false);
    if (!hasPair() && !invalidLink) {
      if (params.get('open') === 'bracket') bracket();
      if (params.get('open') === 'saved') savedSheet();
    }
  }
  if (building && !new URLSearchParams(location.search).has('year')) {
    setupHints();
    window.miMonitor?.record('entry');
    createEntry({
      tips,
      $,
      dlg,
      fallbackMark,
      button,
      icon,
      icons,
      modal,
      toast,
      popSheet,
      disclosures,
      segments,
      stack,
    });
  } else
    Courtside.load()
      .then(start)
      .catch((err) => {
        console.error(err);
        window.miMonitor?.record('field_error');
        $('header').hidden = true;
        $('#main').innerHTML =
          '<section class="panel recover"><h1>Matchup unavailable</h1><p></p><button class="solid">Retry</button> <a href="index.html">Return to setup</a></section>';
        $('#main .recover button').addEventListener('click', () => location.reload());
        $('#main p').textContent = err.message.startsWith('An exact tie')
          ? err.message
          : 'The field could not load. Saved picks are unchanged.';
      });
})();

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker
      .register('./service-worker.js', { updateViaCache: 'none' })
      .then((registration) => {
        if (registration) console.log('[MI] Service worker registered:', registration.scope);
      })
      .catch((error) => {
        console.error('[MI] Service worker registration failed:', error);
        window.miMonitor?.record('worker_error');
      });
  });
}
