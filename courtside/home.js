'use strict';
// Home is a draft. Only Compare teams creates a comparison or a matchup log entry.
const UiHome = (() => {
  const read = (k, f = null) => {
    try {
      return JSON.parse(localStorage.getItem(k)) ?? f;
    } catch {
      return f;
    }
  };
  const write = (k, v) => {
    try {
      localStorage.setItem(k, JSON.stringify(v));
      return true;
    } catch {
      return false;
    }
  };
  const saveDraft = (year, teamA, teamB = '', round = '', sandbox = false) =>
    write('miWorkflowState', {
      dataset: 'data/csvs/mi_' + year + '_official.csv',
      teamA,
      teamB,
      round,
      sandbox,
    });
  const draft = () => {
    const old = read('miWorkflowState', {}),
      y = Number(String(old.dataset || '').match(/mi_(\d{4})_official/)?.[1]);
    if (![old.teamA, old.teamB, old.round].every((value) => value == null || typeof value === 'string'))
      return;
    if (!Courtside.years.includes(y) || !(old.teamA || old.teamB)) return;
    return {
      year: y,
      a: old.teamA || '',
      b: old.teamB || '',
      round: old.round || '',
      sandbox: old.sandbox ? '1' : '',
    };
  };
  const setSeen = () => {
    try {
      sessionStorage.setItem('mi_entry_seen', '1');
    } catch {}
  };
  const specials = {
    history: 'M3 4v6h6M3 10a9 9 0 1 1 2 8M12 7v5l3 2',
    download: 'M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5',
    calendar: 'M3 5h18v16H3zM7 3v4m10-4v4M3 10h18M8 15h2m4 0h2',
    more: 'M4 12h.5m7.5 0h.5m7.5 0h.5',
    list: 'M4 5h16M4 12h16M4 19h10',
    pencil: 'm4 15 12-12 5 5-12 12-6 1zM13 6l5 5',
    ball: 'M22 12A10 10 0 1 1 2 12a10 10 0 1 1 20 0M2 12h20M12 2v20M5 5q8 7 0 14M19 5q-8 7 0 14',
    reset: 'M3 4v6h6M3 10a9 9 0 1 1 2 8',
  };
  const install = async (ctx) => {
    if (installIntent) {
      const i = installIntent;
      installIntent = null;
      try {
        await i.prompt();
        await i.userChoice;
        return;
      } catch {}
    }
    ctx.modal(
      'Install app',
      '<p class="copy">Open The Madness Index in your browser. If installation is available, choose <b>Install app</b> or <b>Add to Home Screen</b> from its menu.</p><p class="copy">On iPhone or iPad, use Safari’s Share menu and choose <b>Add to Home Screen</b>. You can also bookmark this page.</p>',
      { kicker: 'The Madness Index', symbol: 'download' }
    );
  };
  const notes = async (ctx) => {
    const copy = await fetch('copy.json?v=' + MI_BUILD)
      .then((r) => r.json())
      .catch(() => null);
    const list = copy?.patch_notes?.items || [];
    ctx.modal(
      'Patch notes',
      list.length
        ? ctx.disclosures(
            list
              .slice(0, 10)
              .map((s, i) => [
                miEscapeHtml(s.build) + ' · ' + miEscapeHtml(s.date),
                '<ul>' + s.bullets.map((t) => '<li>' + miEscapeHtml(t) + '</li>').join('') + '</ul>',
                i === 0,
              ])
          )
        : '<p>Patch notes are unavailable right now.</p>',
      { kicker: 'The Madness Index · Build ' + MI_BUILD, symbol: 'list' }
    );
  };
  return { read, write, saveDraft, draft, setSeen, specials, install, notes };
})();
function createEntry(ctx) {
  const { $, dlg, button, icon, icons, modal, popSheet, disclosures, stack, fallbackMark } = ctx;
  Object.assign(icons, UiHome.specials);
  const params = new URLSearchParams(location.search),
    prev = UiHome.draft(),
    main = $('main');
  let intent = params.get('open') === 'bracket' ? 'bracket' : 'match';
  if (params.has('resume') && prev) {
    location.replace('index.html?' + new URLSearchParams(prev));
    return;
  }
  if (!document.documentElement.dataset.entry) UiHome.setSeen();
  const go = (year, task = intent) => {
    UiHome.setSeen();
    location.assign('index.html?year=' + year + (task === 'match' ? '' : '&open=' + task));
  };
  const showNav = () => {
    for (const id of ['bracket', 'match']) {
      const el = $('[data-act=' + id + ']');
      el.classList.toggle('active', intent === id);
      if (id === intent) el.setAttribute('aria-current', 'page');
      else el.removeAttribute('aria-current');
    }
  };
  $('.tools .share').remove();
  $('.brand').setAttribute('aria-label', 'The Madness Index — Return to intro');
  for (const [id, k] of [
    ['match', 'chart'],
    ['bracket', 'bracket'],
    ['saved', 'save'],
    ['more', 'down'],
  ]) {
    const el = $('nav [data-act=' + id + ']');
    el.innerHTML = icon(k) + el.textContent;
  }
  $('[data-act=guide]').innerHTML = icon('book');
  showNav();
  $('#enter').innerHTML += icon('next');
  const seasons = Courtside.years,
    latest = seasons[0],
    esc = miEscapeHtml;
  function render() {
    const selector = (y) =>
      miTournamentFormat(y).expanded
        ? button(
            'field' + y,
            '<strong>' +
              y +
              '</strong><span>76 teams · Expanded field<small>12 Opening Round games</small></span>' +
              icon('next'),
            'yearTile expandedYear' + (y === latest ? ' newest' : ''),
            'aria-description="Select tournament"'
          )
        : button(
            'field' + y,
            '<strong>' + y + '</strong>' + (y === latest ? '<small>Latest</small>' : '') + icon('next'),
            'yearTile' + (y === latest ? ' newest' : ''),
            'aria-description="Select tournament"'
          );
    const last =
      prev && intent === 'match'
        ? button(
            'resume',
            icon('undo') +
              '<span>Resume ' +
              prev.year +
              ' · <b>' +
              esc([prev.a, prev.b].filter(Boolean).join(' vs ')) +
              '</b></span>',
            'resume'
          )
        : '';
    main.innerHTML =
      '<section class="seasonPicker"><h1 tabindex="-1">Choose a tournament year</h1><p>' +
      (intent === 'bracket'
        ? 'Select a year to explore its projected bracket.'
        : 'Select a year to compare two teams from that tournament.') +
      '</p>' +
      (intent === 'match'
        ? '<div class="seasonExtras">' +
          button('findYears', icon('search') + 'Find years by team', 'findYears', 'aria-haspopup="dialog"') +
          last +
          '</div>'
        : '') +
      '<div class="seasonList">' +
      seasons.map(selector).join('') +
      '</div>' +
      (miTournamentFormat(latest).expanded
        ? ''
        : '<div class="impactComing"><b>Coming in 2027</b> The 76-team bracket opens after the field is announced, with 12 Opening Round games.</div>') +
      '<div class="foot"><span>No tournament was held in 2020.</span>' +
      button('notes', 'Build ' + MI_BUILD + ' · Patch notes') +
      '</div></section>';
    ctx.tips.year(intent === 'bracket');
  }
  render();
  let archive;
  async function findYears() {
    modal(
      'Find years by team',
      '<label class="find">' +
        icon('search') +
        '<input id="schoolQuery" type="search" placeholder="Search by school" aria-label="Search by school" autocomplete="off"' +
        (navigator.maxTouchPoints ? '' : ' autofocus') +
        '></label><div class="schools" id="schools"><p role="status">Loading schools…</p></div>',
      { kicker: 'Tournament archive', symbol: 'search', push: !dlg.open }
    );
    const search = $('#schoolQuery'),
      box = $('#schools');
    const normal = (s) => s.toLowerCase().replace(/[^a-z0-9]/g, '');
    if (!archive)
      try {
        const [data] = await Promise.all([
          fetch('courtside/fields.json?v=' + MI_BUILD).then((r) => r.json()),
          loadTeamBranding(),
        ]);
        const map = new Map();
        for (const y of seasons)
          for (const [name, seed, region] of data[y]) {
            const b = getTeamBranding(name),
              key = b.logo || name;
            if (!map.has(key))
              map.set(key, {
                name,
                brand: b,
                terms: new Set([name, b.shortName, ...(b.aliases || [])]),
                years: [],
              });
            const row = map.get(key);
            row.terms.add(name);
            row.years.push({ y, name, seed, region });
          }
        archive = [...map.values()].sort((a, b) => a.name.localeCompare(b.name));
      } catch {
        box.innerHTML =
          '<p role="alert">The archive could not load. Choose a year on the previous screen or try again.</p>' +
          button('findYears', 'Try again', 'quiet');
        return;
      }
    const paint = () => {
      const term = normal(search.value);
      const rows = archive
        .filter((s) => [...s.terms].some((t) => t && normal(t).includes(term)))
        .sort(
          (a, b) =>
            Number(normal(b.name) === term) - Number(normal(a.name) === term) ||
            Number(normal(b.name).startsWith(term)) - Number(normal(a.name).startsWith(term))
        );
      box.innerHTML =
        rows
          .map(
            (s) =>
              '<button class="schoolResult"><img loading="lazy" data-school="' +
              esc(s.name) +
              '" alt="" src="' +
              esc(s.brand.logo?.startsWith('https://a.espncdn.com/') ? s.brand.logo : fallbackMark(s.name)) +
              '"><b>' +
              esc(s.name) +
              '</b><small>' +
              s.years.length +
              ' ' +
              (s.years.length === 1 ? 'year' : 'years') +
              '</small>' +
              icon('next') +
              '</button>'
          )
          .join('') || '<p role="status">No matching school. Try a shorter name.</p>';
      box.querySelectorAll('button').forEach(
        (el, i) =>
          (el.onclick = () => {
            const row = rows[i];
            modal(
              esc(row.name),
              '<p class="copy">Choose a year to start with ' +
                esc(row.name) +
                ' as your first team.</p>' +
                row.years
                  .map(
                    (v) =>
                      '<button class="schoolYear"><b>' +
                      v.y +
                      '</b><span>Seed ' +
                      esc(v.seed) +
                      ' · ' +
                      esc(v.region) +
                      '</span>' +
                      icon('next') +
                      '</button>'
                  )
                  .join(''),
              { kicker: 'Tournament appearances', symbol: 'calendar' }
            );
            dlg.querySelectorAll('.schoolYear').forEach(
              (el, j) =>
                (el.onclick = () => {
                  const v = row.years[j];
                  UiHome.saveDraft(v.y, v.name);
                  location.assign('index.html?' + new URLSearchParams({ year: v.y, a: v.name }));
                })
            );
          })
      );
    };
    search.oninput = paint;
    search.onkeydown = (e) => {
      if (e.key === 'Enter') box.querySelector('button')?.click();
    };
    paint();
  }
  const showFields = (task) => {
    intent = task;
    showNav();
    render();
    main.querySelector('h1').focus({ preventScroll: true });
    window.scrollTo(0, 0);
  };
  const tools = (id, key, text) =>
    button(id, icon(key) + '<span>' + text + '</span>' + icon('next'), 'menuLine');
  const actions = {
    ...ctx.tips.actions,
    findYears,
    enter: () => {
      UiHome.setSeen();
      delete document.documentElement.dataset.entry;
      history.replaceState(null, '', 'index.html');
      showFields('match');
      main.classList.add('arrive');
    },
    home: () => {
      document.documentElement.dataset.entry = 'true';
      $('#enter').focus();
      window.scrollTo(0, 0);
    },
    install: () => UiHome.install(ctx),
    notes: () => UiHome.notes(ctx),
    close: () => dlg.close(),
    back: popSheet,
    match: () => showFields('match'),
    bracket: () => showFields('bracket'),
    resume: () => location.assign('index.html?' + new URLSearchParams(prev)),
    more: () =>
      modal(
        'More',
        tools('notes', 'list', 'Patch notes') +
          tools('log', 'undo', 'Matchup log') +
          tools('install', 'download', 'Install app') +
          ctx.tips.menu() +
          tools('guide', 'book', 'Model guide') +
          tools('intro', 'ball', 'Replay intro'),
        { about: true, kicker: 'The Madness Index', symbol: 'list' }
      ),
    intro: () => {
      dlg.close();
      actions.home();
    },
    log: () =>
      modal(
        'Matchup log',
        miLoadLog()
          .map((v, i) =>
            button(
              'history' + i,
              '<span>' +
                miEscapeHtml(v.teamA) +
                ' vs ' +
                miEscapeHtml(v.teamB) +
                '<small>' +
                Number(v.season) +
                ' · ' +
                (v.sandbox ? 'Sandbox' : miEscapeHtml(getRoundLabelFromCode(v.round) || 'Comparison')) +
                '</small></span>' +
                icon('next'),
              'menuLine'
            )
          )
          .join('') || '<p>Compare two teams to start your log.</p>',
        { kicker: 'This browser', symbol: 'undo' }
      ),
    guide: () =>
      modal(
        'Model guide',
        disclosures([
          [
            'How do I start?',
            '<p>Choose a year and two schools. Pick a round, then select <strong>Compare teams</strong> to see the forecast. To explore projected games, start with <strong>Bracket</strong>.</p>',
            true,
          ],
          [
            'How does MI pick a team?',
            '<p>Baseline MI, seed and résumé determine the final scores. MI picks the team with the higher score. Exact ties stay unresolved. The five channels explain how the teams play and carry no scoring weight.</p>',
          ],
          [
            'What do the numbers mean?',
            '<p>Delta is the final gap in MI units. It doesn’t predict the scoring margin. A larger gap means a stronger Tilt toward the team MI picks.</p><p>Matchup volatility measures uncertainty about the winner. It peaks at 100 when the teams have equal win probabilities.</p>',
          ],
          [
            'Which season am I viewing?',
            (MI_EXPANDED_BRACKETS[latest]
              ? '<p>Through 2026, fields start at the Round of 64. Beginning in 2027, the 76-team field starts with the Opening Round.</p>'
              : '<p>Each year uses its own 64-team field.</p>') +
              '<p>For past seasons, today’s model evaluates matchups using inputs that may reflect postseason information. These comparisons cannot establish pre-tournament accuracy.</p>',
          ],
        ]),
        { kicker: 'The Madness Index', symbol: 'book' }
      ),
    saved: () => {
      const entries = seasons
        .map((y) => [y, UiHome.read('mi-matchup.v2.' + y + '.51', [])])
        .filter(([, s]) => Array.isArray(s) && s.length);
      modal(
        'Saved matchups',
        entries.map(([y, s]) => tools('saved' + y, 'save', y + ' · ' + s.length + ' saved')).join('') ||
          '<div class="empty">' +
            icon('save') +
            '<b>No saved matchups yet</b><p>Open a prediction and select the bookmark to save that matchup and your bracket picks in this browser.</p></div>',
        { symbol: 'save', kicker: 'This browser' }
      );
    },
  };
  document.addEventListener('click', (e) => {
    const el = e.target.closest('[data-act]');
    if (!el) return;
    const id = el.dataset.act;
    if (Object.hasOwn(actions, id)) return actions[id]();
    if (id.startsWith('field')) go(+id.slice(5));
    if (/^saved\d+$/.test(id)) go(+id.slice(5), 'saved');
    if (id.startsWith('history')) {
      const v = miLoadLog()[+id.slice(7)];
      if (v && seasons.includes(Number(v.season))) {
        const q = new URLSearchParams({ year: v.season, a: v.teamA, b: v.teamB });
        if (v.sandbox || v.round === 'First4') q.set('special', v.sandbox ? 'sandbox' : 'playin');
        else q.set('round', v.round);
        if (v.sandbox && Courtside.rounds.includes(v.sandboxRound)) q.set('round', v.sandboxRound);
        location.assign('matchup.html?' + q);
      }
    }
  });
  document.addEventListener('keydown', (e) => {
    if (
      document.documentElement.dataset.entry &&
      !dlg.open &&
      e.key === 'Enter' &&
      !e.target.closest('button')
    ) {
      e.preventDefault();
      actions.enter();
    }
  });
  dlg.addEventListener('cancel', (e) => {
    e.preventDefault();
    popSheet();
  });
  dlg.addEventListener('click', (e) => {
    if (e.target === dlg) dlg.close();
  });
}
function createSetup(ctx) {
  const {
    year,
    main,
    info,
    n,
    original,
    round,
    stats,
    warnings,
    seed,
    region,
    color,
    logo,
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
    openTeamPicker,
    actions,
  } = ctx;
  UiHome.setSeen();
  Object.assign(icons, UiHome.specials);
  const esc = miEscapeHtml,
    codes = Courtside.rounds,
    historyStack = [],
    unfolded = new Set();
  const sandboxRounds = codes.filter((c) => c !== 'Opening');
  const opponent = (t) => {
    const [a, b] = original.find(([x, y]) => x === t || y === t);
    return a === t ? b : a;
  };
  const isT = validTeam,
    title = (code) => (code === 'S16' ? 'Sweet 16' : getRoundLabelFromCode(code));
  let picks = [n.indexOf(params.get('a')), n.indexOf(params.get('b'))],
    current = params.get('round') || '',
    sandbox = params.get('sandbox') === '1';
  let collapsed = true,
    alertText = '',
    storageWarn = false;
  if ((params.get('a') && !isT(picks[0])) || (params.get('b') && !isT(picks[1]))) {
    alertText = 'One team is missing from this tournament. Choose another team to continue.';
  }
  if (picks[0] === picks[1] && isT(picks[0])) {
    picks[1] = -1;
    alertText = 'Choose two different schools.';
  }
  const both = () => picks.every(isT);
  const actual = () => (both() ? codes[meeting(...picks)] : '');
  const allowed = () =>
    both()
      ? Array.from(
          new Set([actual(), ...getPossibleRoundsForSeeds(...picks.map(seed), ...picks.map(region))])
        )
      : [];
  if (current && !(sandbox ? sandboxRounds : allowed()).includes(current)) {
    current = '';
    alertText = 'Choose an available round for these two schools.';
  }

  const groups = miBuildFieldLeaderViewModels();
  const explain = {
    bestBaseline: [
      'Starting MI',
      'The highest MI scores before any opponent is considered. Select a team to see how it holds up against a specific opponent.',
    ],
    topCinderella: [
      'Underdog identity',
      'These teams score highest on MI’s Cinderella profile. A strong profile gives you a team to investigate. It doesn’t predict an upset.',
    ],
    topFavorite: [
      'Favorite identity',
      'These teams score highest on MI’s favorite profile. Compare one with an underdog to see which parts of its advantage hold up.',
    ],
    mostVolatile: [
      'Team style',
      'These teams have the highest style volatility ratings in this field. Matchup volatility separately measures uncertainty about the winner.',
    ],
    bestSeedFit: [
      'Seed Fit',
      'These teams start furthest above the historical MI benchmark for their seed. The z value measures the gap in standard deviations. Seed Fit does not change the pick.',
    ],
    worstSeedFit: [
      'Seed Fit',
      'These teams start furthest below the historical MI benchmark for their seed. The z value measures the gap in standard deviations. Seed Fit does not change the pick.',
    ],
  };
  const count = () => picks.filter(isT).length;
  const ready = () => both() && (sandbox || allowed().includes(current));
  function persist(edited = true) {
    const q = new URLSearchParams({ year });
    picks.forEach((t, i) => {
      if (isT(t)) q.set(i ? 'b' : 'a', n[t]);
    });
    if (current) q.set('round', current);
    if (sandbox) q.set('sandbox', '1');
    history.replaceState(null, '', 'index.html?' + q);
    if (!count() && edited) {
      try {
        localStorage.removeItem('miWorkflowState');
      } catch {}
    }
    if (
      count() &&
      !UiHome.saveDraft(year, n[picks[0]] || '', n[picks[1]] || '', current, sandbox) &&
      !storageWarn
    ) {
      storageWarn = true;
      toast('Storage unavailable. The address bar still contains this setup.', 'alert');
    }
  }
  const remember = () => historyStack.push({ picks: [...picks], current, sandbox });
  function change(focus, message) {
    alertText = '';
    if (dlg.open) dlg.close();
    persist();
    draw(focus);
    $('#announce').textContent = message || '';
  }
  function pick(t, i) {
    if (!isT(t) || picks.includes(t)) return;
    remember();
    picks[i] = t;
    current = '';
    sandbox = false;
    const next = both() ? 'choose' + actual() : 'pick' + (1 - i);
    change(next, n[t] + ' selected. ' + (both() ? 'Choose a round.' : 'Choose an opponent.'));
    main.querySelector('[data-act=pick' + i + ']').classList.add('justChosen');
  }
  const revert = () => {
    if (!historyStack.length) return;
    ({ picks, current, sandbox } = historyStack.pop());
    change(historyStack.length ? 'undoHome' : 'pick0', 'Last change undone.');
  };
  const changeYear = () => {
    modal(
      'Tournament year',
      '<div class="yearGrid">' +
        Courtside.years
          .map((y) => button('field' + y, y, '', 'aria-pressed="' + (y === year) + '"'))
          .join('') +
        '</div><p class="copy">Changing years starts a new matchup. Your saved picks stay with their tournament.</p>',
      { kicker: 'Men’s basketball', symbol: 'calendar' }
    );
  };
  const goToField = (y) => {
    if (year === y) return dlg.close();
    const go = () => location.assign('index.html?year=' + y);
    if (!count()) return go();
    modal(
      'Switch to ' + y + '?',
      '<p>Start with an empty matchup in ' +
        y +
        '? You can return to the ' +
        year +
        ' setup with your browser’s Back button.</p>',
      {
        kicker: year + ' tournament',
        symbol: 'calendar',
        foot: button('back', 'Cancel', 'quiet') + button('confirmField', 'Switch year', 'solid'),
      }
    );
    $('[data-act=confirmField]').onclick = go;
  };
  function slot(i) {
    const t = picks[i],
      name = n[t],
      other = picks[1 - i];
    if (!isT(t)) {
      const prompt = isT(other) ? 'Choose opponent' : i ? 'Choose second team' : 'Choose first team';
      const next = isT(other) ? opponent(other) : null;
      const linked = impact && next !== null && meeting(other, next) === 1 && impact.notice(other);
      const opener = linked
        ? '<div class="suggested">' + linked + '</div>'
        : next !== null
          ? '<div class="suggested">' +
            button('opponent', logo(next) + 'Add ' + esc(n[next])) +
            '<span>' +
            title(codes[meeting(other, next)]) +
            ' opponent</span></div>'
          : '';
      return (
        '<div class="vacancy">' +
        button(
          'pick' + i,
          icon('search') + '<span>' + prompt + '</span>' + icon('down'),
          'startSearch',
          'aria-haspopup="dialog"'
        ) +
        opener +
        '</div>'
      );
    }
    const text =
      '<span class="seed">Seed ' +
      seed(t) +
      icon('down') +
      '</span><span class="school">' +
      esc(name) +
      '</span><span class="nick">' +
      esc(region(t)) +
      ' Region</span>';
    return button(
      'pick' + i,
      logo(t, 'crest') + '<span class="nameblock">' + text + '</span>',
      'team draftTeam ' + (i ? 'b ' : '') + (name.length > 13 ? 'long ' : '') + 'chosen',
      'style="--ink:' +
        palette(info[t], stats[name].third).ink +
        ';--team:' +
        color(t) +
        '" aria-haspopup="dialog" aria-description="Change team"'
    );
  }
  function controls() {
    if (!both()) return '';
    const option = (action, name, on, description) => {
      const text =
        action === 'chooseChamp'
          ? '<span class="roundFull">' + name + '</span><span class="roundShort">Title</span>'
          : name;
      return button(
        action,
        '<span class="radioMark">' + (on ? icon('check') : '') + '</span>' + text,
        'roundPick',
        'aria-pressed="' + on + '" aria-description="' + description + '"'
      );
    };
    const items = allowed()
      .map((c) =>
        option(
          'choose' + c,
          title(c),
          !sandbox && c === current,
          c === actual() ? year + ' bracket' : c === 'First4' ? 'Play-in test' : 'Hypothetical'
        )
      )
      .join('');
    const stage = actual() === 'Champ' ? 'championship game' : title(actual());
    const context = sandbox
      ? 'Sandbox keeps this game outside the bracket.'
      : current && current !== actual()
        ? 'Hypothetical game. The ' + year + ' bracket pairs these teams only in the ' + stage + '.'
        : 'In ' + year + ', these teams could meet in the ' + stage + '.';
    const guide = button(
      'roundHelp',
      '<span>' + icon('info') + '<span class="wideText">Guide</span></span>',
      'roundHelp',
      'aria-label="Guide to rounds and Sandbox" aria-haspopup="dialog"'
    );
    return (
      '<div class="finalStep' +
      (ready() ? ' complete' : '') +
      '"><div class="roundTitle"><h2>' +
      (ready() ? 'Round selected' : 'Choose a round') +
      '</h2>' +
      guide +
      '</div>' +
      '<div class="roundControls"><p class="roundContext" id="roundContext">' +
      context +
      '</p>' +
      '<div class="roundOptions" role="group" aria-label="Choose a round" aria-describedby="roundContext">' +
      items +
      option('sandbox', 'Sandbox', sandbox, 'Skips bracket restrictions.') +
      '</div>' +
      (sandbox
        ? '<label class="sandboxStage">Sandbox round<select id="sandboxStage">' +
          sandboxRounds
            .map(
              (c) =>
                '<option value="' +
                c +
                '" ' +
                (current === c ? 'selected' : '') +
                '>' +
                title(c) +
                '</option>'
            )
            .join('') +
          '</select></label>'
        : '') +
      '</div>' +
      button(
        'compare',
        ready()
          ? 'Compare teams' + icon('next')
          : icon('lock') + '<span>Compare teams<small>Choose a round to continue</small></span>',
        'compare',
        ready() ? '' : 'disabled'
      ) +
      '</div>'
    );
  }
  function leader(t, i, l) {
    if (!isT(t)) return '';
    const used = picks.includes(t),
      amount = esc(l.valueText),
      school = esc(n[t]);
    return button(
      'add' + t,
      logo(t) +
        '<span class="schoolCell"><b>' +
        school +
        '</b><small>' +
        (used ? 'Selected' : 'Seed ' + seed(t)) +
        '</small></span><strong>' +
        amount +
        '</strong>',
      'leadTeam pos' + i,
      'aria-description="' +
        (used ? 'Already in this matchup' : both() ? 'Choose a team to replace' : 'Add to matchup') +
        '" ' +
        (used ? 'disabled' : 'data-tip="' + (both() ? 'Choose a team to replace' : 'Add ' + school) + '"')
    );
  }
  function table() {
    const grid = groups
      .map((g, i) => {
        const [unit, desc] = explain[g.key],
          open = unfolded.has(i);
        const cells = g.leaders.map((l, k) => leader(n.indexOf(l.team.name), k, l)).join('');
        const label = button(
          'explainLeader' + i,
          '<span><b>' + esc(g.label) + '</b><small>' + unit + '</small></span>' + icon('down'),
          'leadLabel',
          'aria-expanded="' + open + '" aria-controls="definition' + i + '"'
        );
        return (
          '<div class="leaderLine' +
          (open ? ' expanded' : '') +
          '">' +
          label +
          cells +
          '<p id="definition' +
          i +
          '" class="explanation" ' +
          (open ? '' : 'hidden') +
          '>' +
          desc +
          '</p></div>'
        );
      })
      .join('');
    const note =
      groups.length < 6
        ? '<p class="missingFit">Some rankings are unavailable for this field. Seed Fit needs a benchmark from earlier tournaments.</p>'
        : '';
    const toggle = button(
      'fold',
      icon('trophy') +
        '<span>' +
        year +
        ' Field Leaders</span><span class="foldAction"><span class="wideText">' +
        (collapsed ? 'View' : 'Hide') +
        '</span>' +
        icon('down') +
        '</span>',
      'fold',
      'aria-expanded="' + !collapsed + '" aria-controls="rankings"'
    );
    return (
      '<section class="panel leaders" id="leaders"><h2>' +
      toggle +
      '</h2><div id="rankings" ' +
      (collapsed ? 'hidden' : '') +
      '><div class="leaderKey"><span>Category</span><span>Leader</span><span>2nd</span><span>3rd</span></div>' +
      grid +
      note +
      '<div class="howTo">' +
      icon('info') +
      '<span>Choose a category for details. Select a team to ' +
      (both() ? 'change your matchup.' : 'add it to the matchup.') +
      '</span></div></div></section>'
    );
  }
  function draw(focus) {
    document.title = year + ' matchup setup | The Madness Index';
    const active = document.activeElement?.dataset.act;
    const left = button(
      'switchYear',
      icon('calendar') +
        '<span>' +
        year +
        '<span class="tournamentWord"> tournament</span></span>' +
        icon('down'),
      'yearButton',
      'aria-label="' + year + ' tournament" aria-haspopup="dialog"'
    );
    const right =
      button(
        'log',
        icon('history') + '<span class="wideText">Matchup log</span>',
        '',
        'aria-label="Matchup log" aria-haspopup="dialog"'
      ) +
      (historyStack.length
        ? button(
            'undoHome',
            icon('undo', false, 'returnArrow') + '<span class="wideText">Undo</span>',
            '',
            'aria-label="Undo last change"'
          )
        : '') +
      (count() ? button('clear', icon('close') + 'Clear', '', 'aria-label="Clear matchup"') : '');
    main.innerHTML =
      '<div class="setupContext">' +
      left +
      '<span class="fieldSize">' +
      n.length +
      ' teams</span><div class="smallActions">' +
      right +
      '</div></div>' +
      (warnings.length || alertText
        ? '<p class="problem" role="alert">' + esc(alertText || warnings.join(' · ')) + '</p>'
        : '') +
      '<section class="board panel build count' +
      count() +
      '">' +
      (!count()
        ? '<div class="draftHead"><h1>Choose two teams</h1>' +
          (impact
            ? ''
            : button('opening', icon('bracket') + 'First-round matchups', '', 'aria-haspopup="dialog"')) +
          '</div>'
        : '<h1 class="sr">' + (both() ? 'Set up your matchup' : 'Choose an opponent') + '</h1>') +
      '<div class="arena">' +
      slot(0) +
      slot(1) +
      '<span class="versus" aria-hidden="true">VS</span></div>' +
      controls() +
      '</section>' +
      (impact && both() && !sandbox ? impact.notice(...picks, meeting(...picks)) : '') +
      (impact ? impact.shortcuts() : '') +
      table();
    fitTeamNames();
    ctx.tips.setup({
      count: count(),
      ready: ready(),
      round: both() ? title(actual()) : '',
      expanded: !!impact,
      invalid: !!alertText,
    });
    const stage = $('#sandboxStage');
    if (stage)
      stage.onchange = () => {
        remember();
        current = stage.value;
        persist();
        draw();
        $('#sandboxStage').focus({ preventScroll: true });
      };
    const el = main.querySelector('[data-act="' + (focus || active) + '"]');
    if (el) el.focus({ preventScroll: true });
    if (focus && el && /^(choose|pick|compare)/.test(focus)) {
      const box = el.getBoundingClientRect();
      if (box.top < 0 || box.bottom > innerHeight)
        el.scrollIntoView({ block: 'center', behavior: reduced.matches ? 'instant' : 'smooth' });
    }
  }
  function picker(i) {
    openTeamPicker(i, picks, pick);
  }
  function fromLeader(t) {
    if (!isT(t) || picks.includes(t)) return;
    if (!both())
      return pick(
        t,
        picks.findIndex((k) => !isT(k))
      );
    modal(
      'Add ' + esc(n[t]) + '?',
      '<p class="copy">Choose which school to replace. You’ll select the round again.</p>' +
        picks
          .map((v, i) =>
            button('replace' + i, logo(v) + '<span>Replace ' + esc(n[v]) + '</span>', 'menuLine replaceTeam')
          )
          .join(''),
      { symbol: 'people', kicker: year + ' · Field Leaders', foot: button('close', 'Cancel', 'quiet') }
    );
    picks.forEach((v, i) => ($('[data-act=replace' + i + ']').onclick = () => pick(t, i)));
  }
  function choose(c) {
    if (!both() || (!allowed().includes(c) && c !== 'sandbox')) return;
    if (!sandbox && c === current) return;
    remember();
    if (sandbox && c === 'sandbox') {
      sandbox = false;
      current = '';
      return change('choose' + actual(), 'Choose a round.');
    }
    sandbox = c === 'sandbox';
    current = sandbox ? 'R64' : c;
    change('compare', (sandbox ? 'Sandbox' : title(c)) + ' selected. Ready to compare.');
  }
  function confirm() {
    if (!ready()) return;
    persist();
    const q = new URLSearchParams({ year, a: n[picks[0]], b: n[picks[1]], run: '1' });
    if (sandbox) {
      q.set('special', 'sandbox');
      q.set('round', current || 'R64');
    } else {
      q.set('round', current);
      if (current === 'First4') q.set('special', 'playin');
    }
    window.miMonitor?.beginComparison();
    location.assign('matchup.html?' + q);
  }
  function setPair(x, y) {
    remember();
    picks = [x, y];
    current = actual();
    sandbox = false;
    change('compare', 'Both teams and the round selected.');
  }
  function firstRound() {
    if (impact) return impact.browse(0);
    const games = original.filter((_, i) => round(i) === 0);
    const rows = games.map(([a, b]) =>
      button(
        'openPair' + a,
        '<span class="optMeta">' +
          region(a) +
          '</span><span>' +
          logo(a) +
          seed(a) +
          ' ' +
          esc(n[a]) +
          '</span><span>' +
          logo(b) +
          seed(b) +
          ' ' +
          esc(n[b]) +
          '</span>',
        'firstGame'
      )
    );
    modal(
      'First-round matchups',
      '<p class="copy">Choose a game to set both teams and the round. You can make changes before comparing.</p>' +
        rows.join(''),
      { kicker: year + ' · ' + title(codes[0]), kind: 'bracket', symbol: 'bracket' }
    );
    for (const [a, b] of games) $('[data-act=openPair' + a + ']').onclick = () => setPair(a, b);
  }
  function showLeaders() {
    dlg.close();
    collapsed = false;
    draw();
    $('#leaders').scrollIntoView({ block: 'start' });
    $('[data-act=explainLeader0]')?.focus({ preventScroll: true });
  }
  function shareSetup() {
    persist(false);
    modal(
      'Share setup',
      '<p class="copy">' +
        esc(
          picks
            .filter(isT)
            .map((t) => n[t])
            .join(' vs ') || year + ' tournament'
        ) +
        (sandbox ? ' · Sandbox' : current ? ' · ' + title(current) : '') +
        '</p><p>This link opens the setup with your selections. The recipient can edit them before comparing.</p><textarea rows="3" readonly aria-label="Setup link"></textarea><p id="copied" role="status"></p>',
      { symbol: 'share', foot: button('copySetup', icon('copy') + 'Copy link', 'solid') }
    );
    const ta = $('#modal textarea');
    ta.value = location.href;
    $('[data-act=copySetup]').onclick = async () => {
      try {
        await navigator.clipboard.writeText(ta.value);
        window.miMonitor?.record('link_copied');
        $('#copied').textContent = 'Setup link copied.';
      } catch {
        ta.focus();
        ta.select();
        $('#copied').textContent = 'Copy the selected link.';
      }
    };
  }
  function more() {
    const item = (id, k, s) => button(id, icon(k) + '<span>' + s + '</span>' + icon('next'), 'menuLine');
    modal(
      'More',
      item('switchYear', 'calendar', 'Change tournament') +
        item('showLeaders', 'trophy', 'Field Leaders') +
        (impact ? item('dependencies', 'route', 'Bracket dependency report') : '') +
        item('log', 'undo', 'Matchup log') +
        ctx.tips.menu() +
        item('guide', 'book', 'Model guide') +
        item('notes', 'list', 'Patch notes') +
        item('install', 'download', 'Install app') +
        item('replay', 'ball', 'Replay intro'),
      { about: true, symbol: 'list' }
    );
  }
  Object.assign(actions, {
    home: () => location.assign('index.html'),
    match: () => {
      window.scrollTo(0, 0);
      $('[data-act=pick0]').focus({ preventScroll: true });
    },
    more,
    season: changeYear,
    switchYear: changeYear,
    showLeaders,
    opening: firstRound,
    share: shareSetup,
    undoHome: revert,
    notes: () => UiHome.notes(ctx),
    install: () => UiHome.install(ctx),
    replay: () => location.assign('index.html?intro=1'),
    clear: () => {
      remember();
      picks = [-1, -1];
      current = '';
      sandbox = false;
      change('pick0', 'Matchup cleared. Undo to restore.');
    },
    opponent: () =>
      pick(
        opponent(picks.find(isT)),
        picks.findIndex((t) => !isT(t))
      ),
    pick0: () => picker(0),
    pick1: () => picker(1),
    compare: confirm,
    sandbox: () => choose('sandbox'),
    roundHelp: () => {
      const rows = allowed().map((c) => {
        const detail =
          c === 'Opening'
            ? 'The winner fills this spot in the Round of 64.'
            : c === actual()
              ? 'Where these teams can meet in the ' + year + ' bracket.'
              : c === 'First4'
                ? 'Test a play-in game outside the main bracket.'
                : 'Try a hypothetical matchup outside their bracket path.';
        return '<p class="copy"><b>' + title(c) + '</b> · ' + detail + '</p>';
      });
      modal(
        'Which round?',
        rows.join('') +
          '<p class="copy"><b>Sandbox</b> · Compare the teams outside the bracket. You can choose a round if you want.</p>' +
          '<p class="caption">The round does not change MI scores.</p>',
        { symbol: 'bracket' }
      );
    },
    fold: () => {
      collapsed = !collapsed;
      draw('fold');
    },
  });
  $('.brand').setAttribute('aria-label', 'The Madness Index — Choose a tournament');
  $('.share').setAttribute('aria-label', 'Share setup');
  $('.share').dataset.tip = 'Share setup';
  document.addEventListener('keydown', (e) => {
    if (!dlg.open && (e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && historyStack.length) {
      e.preventDefault();
      revert();
    }
  });
  document.addEventListener('click', (e) => {
    const el = e.target.closest('[data-act]');
    if (!el || el.disabled) return;
    const id = el.dataset.act;
    if (/^field\d+$/.test(id)) goToField(+id.slice(5));
    if (/^add\d+$/.test(id)) fromLeader(+id.slice(3));
    if (id.startsWith('choose')) choose(id.slice(6));
    if (id.startsWith('explainLeader')) {
      const i = +id.slice(13);
      unfolded.has(i) ? unfolded.delete(i) : unfolded.add(i);
      draw(id);
    }
  });
  // Opening a shared draft must not overwrite the saved setup until the first edit.
  if (!alertText && !count()) persist(false);
  return { draw, setPair };
}
