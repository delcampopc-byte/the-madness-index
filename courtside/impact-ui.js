'use strict';
// One set of sheets serves both the matchup draft and an open scenario.
// The application owns the bracket. This controller only commits on Apply.
function createImpactUI({ model, year, button, icon, logo, modal, dlg, popSheet, getState, compare, apply }) {
  const { names, info, round, rounds, starts, slotFor, original } = model;
  const impact = buildImpact(model);
  const { games } = impact;
  const name = (t) => (t === null ? 'Push' : miEscapeHtml(names[t]));
  const team = (t) => '<span class="impactTeam">' + logo(t) + '<span>' + name(t) + '</span></span>';
  const seed = (t) => info[t][0];
  const region = (t) => info[t][1];
  const label = (i) => rounds[round(i)];
  const open = (id, text, cls = '') => button(id, text, cls, 'aria-haspopup="dialog"');
  const status = {
    invalid: 'Pick at risk',
    dependent: 'Matchup dependent',
    same: 'Unaffected',
    push: 'Unresolved',
    review: 'Review pick',
  };
  const flag = (key, text = status[key]) => '<span class="impactFlag ' + key + '">' + text + '</span>';
  const pairText = (a, b) => name(a) + ' vs ' + name(b);
  const count = (num, noun) => num + ' ' + noun + (num === 1 ? '' : 's');
  const storageKey = 'mi.opening.results.' + year;
  const poolKey = 'mi.pool.' + year;
  let pool = 63,
    results = {};
  // A result is attached to the actual two named schools, never an array index
  // alone. Do not carry it into a different field or a shared scenario.
  try {
    pool = localStorage.getItem(poolKey) === '75' ? 75 : 63;
    const stored = JSON.parse(localStorage.getItem(storageKey) || '[]');
    for (const { slot, teamA, teamB } of games) {
      const row = stored?.find?.((s) => s?.teamA === teamA && s.teamB === teamB);
      if (row && [teamA, teamB].includes(row.winner)) results[slot] = names.indexOf(row.winner);
    }
  } catch {
    /* Storage is optional. The editor reports write errors. */
  }

  let cached;
  function data() {
    const { tree, changes } = getState();
    if (!cached || cached.tree !== tree || cached.changes !== changes) {
      cached = { tree, changes, rows: impact.report(tree, changes) };
    }
    return cached.rows;
  }
  function summary(row) {
    const { opponent, picks, status: key } = row.rows[0];
    if (key === 'same') return 'MI favors ' + name(opponent) + ' against either winner.';
    if (key === 'push') return 'An exact tie leaves a possible matchup unresolved.';
    if (!picks.includes(opponent)) return 'MI favors either winner over ' + name(opponent) + '.';
    const upset = picks.find((t) => t !== opponent),
      other = upset === row.a ? row.b : row.a;
    return (
      'MI favors ' +
      name(opponent) +
      ' over ' +
      name(other) +
      ', but ' +
      name(upset) +
      ' over ' +
      name(opponent) +
      '.'
    );
  }
  function shortcuts() {
    const stage = (key, title, total) =>
      open(key, '<span>' + title + '<small>' + total + ' games</small></span>' + icon('next'), 'impactStage');
    return (
      '<section class="impactShortcuts panel" aria-label="Browse tournament matchups">' +
      '<div><b>76 teams · Expanded field</b><small>12 Opening Round winners join 52 teams in the Round of 64.</small></div>' +
      stage('opening', 'Opening Round', games.length) +
      stage('round64', 'Round of 64', starts[2] - starts[1]) +
      open('dependencies', icon('route') + 'Bracket dependency report', 'impactLink') +
      '</section>'
    );
  }
  function notice(a, b, stage) {
    if (a === undefined) return '';
    const rows = data();
    if (stage > 1) {
      const i = slotFor(getState().tree, a, b);
      if (i < 0) return '';
      return impact
        .downstream(rows, i)
        .map(({ slot, status, forecast, proposed }) => {
          const row = rows[slot];
          const message =
            status === 'invalid'
              ? name(proposed.old) + ' cannot advance here if ' + name(row.other) + ' wins.'
              : status === 'review'
                ? 'If ' + name(row.other) + ' wins, review your ' + name(proposed.old) + ' pick.'
                : status === 'push'
                  ? 'One path has an unresolved tie.'
                  : 'MI picks ' +
                    name(forecast.picks[0]) +
                    ' if ' +
                    name(row.a) +
                    ' wins and ' +
                    name(forecast.picks[1]) +
                    ' if ' +
                    name(row.b) +
                    ' wins.';
          return open(
            'impact' + slot,
            '<span><b>Opening Round · ' +
              pairText(row.a, row.b) +
              '</b>' +
              flag(status) +
              '<small>' +
              message +
              '</small></span>' +
              icon('next'),
            'impactNotice'
          );
        })
        .join('');
    }
    return impact
      .linked(a, b, stage)
      .map((i) => {
        const row = rows[i];
        const cue =
          stage === 1 || b === undefined ? 'Opening Round · ' + pairText(row.a, row.b) : 'Bracket impact';
        return open(
          'impact' + i,
          '<span><b>' +
            cue +
            '</b>' +
            flag(row.rows[0].status) +
            '<small>' +
            summary(row) +
            (row.invalid ? ' Switching to ' + name(row.other) + ' would rule out a later pick.' : '') +
            '</small></span>' +
            icon('next'),
          'impactNotice'
        );
      })
      .join('');
  }
  function card(i, rows) {
    if (round(i) > 1)
      return impact
        .downstream(rows, i)
        .map(
          ({ slot, status }) =>
            '<span class="impactCard">' +
            flag(status) +
            '<span>From ' +
            pairText(rows[slot].a, rows[slot].b) +
            '</span></span>'
        )
        .join('');
    const links = round(i) === 0 ? [i] : impact.feeders(i);
    return links
      .map((k) => {
        const row = rows[k];
        return (
          '<span class="impactCard">' +
          flag(row.rows[0].status) +
          '<span>' +
          (i === k ? 'Winner faces ' + name(row.rows[0].opponent) : 'From ' + pairText(row.a, row.b)) +
          '</span></span>'
        );
      })
      .join('');
  }

  // Keep the comparison draft and the saved picks independent. On setup these
  // rows fill both fields for review. On the results page they open the matchup.
  function browse(stage) {
    const { tree } = getState(),
      rows = data();
    const list = tree.slice(starts[stage], starts[stage + 1]).map(([x, y], offset) => {
      const i = starts[stage] + offset;
      const links = stage === 0 ? [i] : impact.feeders(i);
      const match = stage === 1 && links.length ? 'Projected matchup' : 'Matchup';
      const foot = links
        .map((k) => {
          const row = rows[k];
          return open(
            'impact' + k,
            '<span>' +
              (stage === 0
                ? 'Winner faces ' + name(row.rows[0].opponent)
                : 'Winner of ' + pairText(row.a, row.b)) +
              '<small>' +
              status[row.rows[0].status] +
              ' · Bracket impact</small></span>' +
              icon('next'),
            'impactFeed'
          );
        })
        .join('');
      return (
        '<div class="impactGame">' +
        button(
          'pair' + i,
          '<small>' +
            region(x) +
            ' · ' +
            match +
            '</small>' +
            [x, y]
              .map((t) => '<span><span class="seedNo">' + seed(t) + '</span>' + team(t) + '</span>')
              .join(''),
          'impactMatch'
        ) +
        foot +
        '</div>'
      );
    });
    modal(
      rounds[stage] + ' matchups',
      '<p class="copy">' +
        (stage === 0
          ? 'Choose a matchup or see who the winner faces.'
          : 'Opening Round spots show the projected winner. Select the link below a game to compare both possible opponents.') +
        '</p>' +
        '<div class="impactGrid">' +
        list.join('') +
        '</div>',
      {
        kind: 'gameBrowser',
        symbol: 'bracket',
        kicker: year + ' · ' + list.length + ' games',
        foot: open('dependencies', icon('route') + 'Dependency report', 'quiet'),
      }
    );
    dlg
      .querySelectorAll('.impactMatch')
      .forEach((el, j) => (el.onclick = () => compare(...tree[starts[stage] + j].slice(0, 2))));
  }
  function details(slot) {
    const row = data()[slot],
      { a, b, other, current, rows } = row;
    const matchButton = (x, y) =>
      button('matchPair' + x + '-' + y, team(x) + '<span>vs</span>' + team(y) + icon('next'), 'impactPair');
    const currentLabel = getState().changes[slot] === undefined ? 'MI pick' : 'Your pick';
    const options = rows[0].pairs.map(
      ([x, y], i) =>
        '<div class="impactGame"><div class="impactHeading">If ' +
        name(i ? b : a) +
        ' wins</div>' +
        matchButton(x, y) +
        '<div class="impactVerdict">' +
        (rows[0].picks[i] === null ? 'Push · No MI pick' : 'MI picks ' + name(rows[0].picks[i])) +
        '</div></div>'
    );
    const path = rows
      .map(
        ({ i, picks }) =>
          '<tr><th scope="row">' +
          label(i) +
          '</th><td>' +
          name(picks[0]) +
          '</td><td>' +
          name(picks[1]) +
          '</td></tr>'
      )
      .join('');
    const later = rows.at(-1);
    const stop =
      later.status === 'push'
        ? 'An exact tie stops the projection.'
        : later.status === 'same'
          ? 'Both paths advance ' + name(later.picks[0]) + ' in the ' + label(later.i) + '.'
          : 'This decision changes the projected champion.';
    const observed = results[slot] === undefined ? '' : ' · Recorded winner · ' + name(results[slot]);
    modal(
      'Bracket impact',
      '<div class="impactHeading">Opening Round · No. ' +
        seed(a) +
        ' seed</div>' +
        matchButton(a, b) +
        '<div class="impactNote">' +
        currentLabel +
        ' · ' +
        name(current) +
        observed +
        '</div>' +
        '<div class="impactIntro">' +
        flag(rows[0].status) +
        '<b>' +
        summary(row) +
        '</b></div>' +
        '<div class="impactGrid">' +
        options.join('') +
        '</div>' +
        '<h3 class="impactTitle">How far does it reach?</h3>' +
        '<div class="impactNote">MI picks with other branches held fixed</div>' +
        '<table class="impactPath" aria-label="Projected winners by Opening Round outcome"><thead><tr><th>Round</th><th>If ' +
        name(a) +
        ' wins</th><th>If ' +
        name(b) +
        ' wins</th></tr></thead><tbody>' +
        path +
        '</tbody></table>' +
        '<p class="impactNote">' +
        stop +
        '</p>' +
        (row.invalid
          ? '<p class="impactWarning">Switching to ' +
            name(other) +
            ' would rule out a later pick in this bracket.</p>'
          : ''),
      {
        kind: 'impact',
        symbol: 'route',
        kicker: year + ' · ' + region(a),
        foot: button('previewSwitch', 'Preview ' + name(other) + ' instead ' + icon('next'), 'solid'),
      }
    );
    const buttons = dlg.querySelectorAll('.impactPair');
    [[a, b], ...rows[0].pairs].forEach(([x, y], i) => (buttons[i].onclick = () => compare(x, y)));
    dlg.querySelector('[data-act=previewSwitch]').onclick = () => preview({ [slot]: other });
  }

  function preview(outcomes) {
    const { tree, changes } = getState();
    let choices = {},
      plan;
    modal('Review bracket changes', '<div class="impactReview"></div>', {
      kind: 'impact',
      symbol: 'route',
      kicker: year + ' · Scenario preview',
      foot: button('back', 'Cancel', 'quiet') + button('applyImpact', 'Apply to copy', 'solid'),
    });
    const host = dlg.querySelector('.impactReview'),
      confirm = dlg.querySelector('[data-act=applyImpact]');
    function draw(focus) {
      plan = impact.preview(tree, changes, outcomes, choices);
      const { changed, affected, blocked, copy } = plan;
      const intro = changed
        .map(({ old, pick }) => '<div class="impactSwap">' + team(old) + icon('next') + team(pick) + '</div>')
        .join('');
      const steps = affected.map(({ i, x, y, old, mi, pick, status: key }) => {
        const note =
          key === 'invalid' ? name(old) + ' can no longer advance.' : 'Current pick · ' + name(old);
        const options = [x, y]
          .map((t) =>
            button(
              'advance' + i + '-' + t,
              (t === pick ? icon('check') : '') +
                '<span>' +
                name(t) +
                '<small>' +
                (t === old ? 'Keep pick' : 'New pick') +
                (mi === t ? ' · MI pick' : '') +
                '</small></span>',
              'impactOption',
              'aria-pressed="' + (t === pick) + '" data-game="' + i + '" data-team="' + t + '"'
            )
          )
          .join('');
        return (
          '<div class="impactStep"><div><b>' +
          label(i) +
          '</b>' +
          flag(key, key === 'invalid' ? 'Must change' : key === 'same' ? 'Pick can stand' : status[key]) +
          '</div>' +
          '<p>' +
          note +
          (mi === null ? ' Exact tie. MI has no pick.' : '') +
          '</p><div class="impactOptions" role="group" aria-label="' +
          label(i) +
          ' winner">' +
          options +
          '</div></div>'
        );
      });
      const champ = blocked
        ? 'Choose a winner to resolve the tie.'
        : tree.at(-1)[2] === copy.at(-1)[2]
          ? 'Champion unchanged · ' + name(copy.at(-1)[2])
          : 'New projected champion · ' + name(copy.at(-1)[2]);
      host.innerHTML =
        '<div class="impactHeading">Opening Round</div>' +
        intro +
        '<p class="impactNote">' +
        (pool === 63 ? 'Opening Round winners set opponents and do not count toward your 63 picks. ' : '') +
        'Only the working copy changes. Your saved picks stay intact.</p>' +
        steps.join('') +
        '<div class="impactEnd" role="status">' +
        champ +
        '</div>';
      confirm.disabled = blocked || !changed.length;
      const total = pool === 63 ? plan.count - changed.length : plan.count;
      confirm.textContent =
        pool === 63 && !total ? 'Apply to copy' : 'Apply ' + count(total, 'pick') + ' to copy';
      host.querySelectorAll('.impactOption').forEach(
        (el) =>
          (el.onclick = () => {
            const i = Number(el.dataset.game);
            if (el.getAttribute('aria-pressed') === 'true') return;
            // Forget choices that belonged to an abandoned path only.
            const children = new Set([i]);
            for (const { i: j } of affected)
              if (impact.feeders(j).some((s) => children.has(s))) {
                children.add(j);
                delete choices[j];
              }
            choices[i] = Number(el.dataset.team);
            draw(el.dataset.act);
          })
      );
      if (focus) host.querySelector('[data-act="' + focus + '"]')?.focus({ preventScroll: true });
    }
    draw();
    confirm.onclick = () => {
      if (!plan.blocked && plan.changed.length) apply(plan, plan.changed[0].i);
    };
  }

  function report() {
    const rows = data(),
      totals = impact.counts(rows);
    const flagged = rows.filter((row) => row.attention);
    const options = [63, 75]
      .map((size) =>
        button(
          'pool' + size,
          (size === 63 ? 'Round of 64' : 'Full tournament') + ' · ' + size,
          '',
          'aria-pressed="' + (pool === size) + '"'
        )
      )
      .join('');
    modal(
      'Bracket dependency report',
      '<div class="impactHeading">Pool picks</div><div class="impactOptions pool" role="group" aria-label="Pool picks">' +
        options +
        '</div>' +
        '<div class="impactNote" id="poolNote"></div>' +
        '<div class="impactTools">' +
        button('recordResults', 'Opening Round results', 'quiet') +
        button('exportPicks', icon('copy') + 'Export picks', 'quiet') +
        '</div>' +
        '<div id="resultReview"></div>' +
        '<h3 class="impactTitle">' +
        count(flagged.length, 'game') +
        ' to review</h3>' +
        '<p class="impactNote">Each test switches one Opening Round winner. MI projects both paths with all other branches fixed. Your own picks are checked separately.</p>' +
        '<div class="impactHeading">Opening games that change MI’s pick</div>' +
        '<div class="impactCounts">' +
        totals
          .map((total, i) => '<div>' + rounds[i + 1] + ' <b>' + total + ' of ' + games.length + '</b></div>')
          .join('') +
        '</div>' +
        '<div class="impactOptions" role="group" aria-label="Show matchups">' +
        button('reviewOnly', 'Review affected picks (' + flagged.length + ')') +
        button('allGames', 'All ' + games.length + ' games') +
        '</div>' +
        '<div class="impactList" aria-live="polite"></div>',
      {
        kind: 'impact',
        symbol: 'route',
        kicker: year + ' · ' + (Object.keys(getState().changes).length ? 'My scenario' : 'MI forecast'),
      }
    );
    const find = (id) => dlg.querySelector('[data-act="' + id + '"]');
    function choosePool(size) {
      pool = size;
      try {
        localStorage.setItem(poolKey, String(size));
      } catch {}
      for (const value of [63, 75]) find('pool' + value).setAttribute('aria-pressed', String(value === size));
      dlg.querySelector('#poolNote').textContent =
        size === 63
          ? 'Opening Round winners set the opponents. Only the 63 later picks appear in your export.'
          : 'All 75 picks appear in your export, including the 12 Opening Round winners.';
    }
    choosePool(pool);
    for (const value of [63, 75]) find('pool' + value).onclick = () => choosePool(value);
    find('exportPicks').onclick = exportPicks;
    function filter(only) {
      find('reviewOnly').setAttribute('aria-pressed', String(only));
      find('allGames').setAttribute('aria-pressed', String(!only));
      dlg.querySelector('.impactList').innerHTML =
        (only ? flagged : rows)
          .map((row) => {
            const { a, b, current, other, slot, status: key } = row;
            const last = row.affected.filter((item) => item.status === 'invalid').at(-1);
            const note = last
              ? 'If ' +
                name(other) +
                ' wins, ' +
                name(current) +
                ' cannot advance through the ' +
                label(last.i) +
                '.'
              : summary(row);
            return open(
              'impact' + slot,
              '<span><small>' +
                region(a) +
                ' · No. ' +
                seed(a) +
                ' · Current pick ' +
                name(current) +
                '</small>' +
                '<b>' +
                pairText(a, b) +
                '</b>' +
                flag(key === 'same' && row.review ? 'review' : key) +
                '<small>' +
                note +
                '</small></span>' +
                icon('next'),
              'impactNotice'
            );
          })
          .join('') ||
        '<p class="impactNote">No later pick needs review. You can still explore either opponent.</p>';
    }
    filter(flagged.length > 0);
    find('reviewOnly').onclick = () => filter(true);
    find('allGames').onclick = () => filter(false);
    const review = dlg.querySelector('#resultReview');
    const update = () => {
      const { tree, changes } = getState(),
        plan = impact.preview(tree, changes, results);
      const total = Object.keys(results).length;
      review.innerHTML = total
        ? '<div class="impactRecorded"><b>' +
          total +
          ' of ' +
          games.length +
          ' results recorded</b>' +
          (plan.changed.length
            ? '<span>' +
              count(plan.changed.length, 'winner') +
              (plan.changed.length === 1 ? ' differs' : ' differ') +
              ' from this bracket. ' +
              count(plan.affected.length, 'later matchup') +
              ' to check.</span>' +
              button('useResults', 'Review results on a copy ' + icon('next'), 'impactLink')
            : '<span>All recorded winners match this bracket.</span>') +
          '</div>'
        : '';
      if (plan.changed.length) review.querySelector('[data-act=useResults]').onclick = () => preview(results);
    };
    update();
    find('recordResults').onclick = () => record(update);
  }

  function record(onSave) {
    const inputs = games.map(({ slot, region, seed }) => {
      const options = original[slot]
        .slice(0, 2)
        .map(
          (t) =>
            '<option value="' +
            t +
            '" ' +
            (results[slot] === t ? 'selected' : '') +
            '>' +
            name(t) +
            '</option>'
        )
        .join('');
      return (
        '<label class="impactResult"><span><small>' +
        region +
        ' · No. ' +
        seed +
        '</small>' +
        pairText(...original[slot]) +
        '</span>' +
        '<select data-slot="' +
        slot +
        '"><option value="">Pending</option>' +
        options +
        '</select></label>'
      );
    });
    modal(
      'Opening Round results',
      '<p class="impactNote">Enter final winners only. These results stay on this device, separate from your picks and shared links. Clear a result by choosing Pending.</p>' +
        inputs.join('') +
        '<div role="status" id="resultStatus"></div>',
      {
        kind: 'impact',
        symbol: 'check',
        kicker: year + ' · Manual entry',
        foot: button('back', 'Cancel', 'quiet') + button('storeResults', 'Save results', 'solid'),
      }
    );
    dlg.querySelector('[data-act=storeResults]').onclick = () => {
      const saved = [];
      results = {};
      for (const el of dlg.querySelectorAll('[data-slot]')) {
        if (!el.value) continue;
        const slot = Number(el.dataset.slot),
          t = Number(el.value);
        const { teamA, teamB } = games[slot];
        results[slot] = t;
        saved.push({ teamA, teamB, winner: names[t] });
      }
      let stored = true;
      try {
        localStorage.setItem(storageKey, JSON.stringify(saved));
      } catch {
        stored = false;
      }
      onSave();
      if (!stored) {
        dlg.querySelector('#resultStatus').textContent =
          'Storage unavailable. Results are available on this page only.';
        dlg.querySelectorAll('select').forEach((el) => (el.disabled = true));
        dlg.querySelector('.sheetFoot').innerHTML = button('back', 'Back to report', 'solid');
        dlg.querySelector('.sheetFoot button').focus();
      } else popSheet();
    };
  }

  function exportPicks() {
    const { tree, changes } = getState();
    const rows = [['Season', 'Bracket', 'Game', 'Round', 'Region', 'Team A', 'Team B', 'Pick', 'Source']];
    for (let i = pool === 63 ? starts[1] : 0; i < tree.length; i++) {
      const [a, b, pick] = tree[i];
      rows.push([
        year,
        Object.keys(changes).length ? 'Scenario' : 'MI forecast',
        rows.length,
        label(i),
        round(i) < rounds.length - 2 ? region(a) : 'National',
        names[a],
        names[b],
        names[pick],
        changes[i] === undefined ? 'MI' : 'Scenario',
      ]);
    }
    const cell = (v) =>
      '"' +
      String(v)
        .replace(/^(?=\s*[=+@-])/, "'")
        .replaceAll('"', '""') +
      '"';
    const csv = rows.map((row) => row.map(cell).join(',')).join('\r\n');
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    link.download = 'MI-' + year + '-' + pool + '-picks.csv';
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 30000);
  }
  return {
    notice,
    shortcuts,
    details,
    browse,
    report,
    preview,
    card,
    data,
    firstRound: () => (pool === 63 ? 1 : 0),
  };
}
