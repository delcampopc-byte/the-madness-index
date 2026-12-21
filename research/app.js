'use strict';
const $ = (id) => document.getElementById(id);
const escapeText = (s) =>
  String(s).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
const entries = Object.entries;
const put = (id, html) => {
  $(id).innerHTML = html;
};
const options = (id, items) =>
  put(
    id,
    entries(items)
      .map(([v, s]) => '<option value="' + escapeText(v) + '">' + escapeText(s) + '</option>')
      .join(''),
  );
const fmt = (v) => (v == null ? '—' : v.toLocaleString('en-US'));
const sign = (v) => (v == null ? '—' : (v > 0 ? '+' : '') + fmt(v));
const decimal = (v) => (v == null ? '—' : (v > 0 ? '+' : '') + v.toFixed(3));
const rate = (v, n) => (n ? ((100 * v) / n).toFixed(1) + '%' : '—');

const labels = {
  R64: 'Round of 64',
  R32: 'Round of 32',
  S16: 'Sweet 16',
  E8: 'Elite Eight',
  F4: 'Final Four',
  Champ: 'Championship',
};
const short = { R64: 'R64', R32: 'R32', S16: 'S16', E8: 'E8', F4: 'F4', Champ: 'Final' };
const dialog = document.querySelector('dialog');
const filters = ['round', 'signal', 'pair', 'gap', 'delta', 'tier', 'channel'];
const size = 12;
let mode = 'locked',
  key = 'patch',
  base = [],
  visible = [],
  page = 0,
  records,
  manifest,
  models,
  metric;
const title = (k) => models[k].name;
const topChannel = (p) =>
  !p.channels || !p.channels.some((c) => c.applied)
    ? -1
    : p.channels.reduce((m, c, i, a) => (Math.abs(c.applied) > Math.abs(a[m].applied) ? i : m), 0);
const seedPair = (p) => [p.sa, p.sb].sort((a, b) => a - b).join(' vs ');
const status = (p) =>
  p.correct === null ? 'Ungraded' : p.correct ? 'Correct' : p.eliminated ? 'Already out' : 'Miss';
const result = (p) => '<small class="' + (p.correct ? 'hit' : 'miss') + '">' + status(p) + '</small>';
const htmlTable = (head, rows) =>
  '<table><thead><tr>' +
  head.map((t) => '<th>' + t + '</th>').join('') +
  '</tr></thead><tbody>' +
  rows.join('') +
  '</tbody></table>';
const row = (cols, cls = '') =>
  '<tr class="' + cls + '">' + cols.map((t) => '<td>' + t + '</td>').join('') + '</tr>';
const name = (s) => escapeText(s ?? '—');
function totals(list, k) {
  const ps = list.map((r) => r.picks[k]).filter((p) => p.correct !== null);
  const count = (fn) => ps.reduce((s, p) => s + Number(fn(p)), 0);
  const hits = count((p) => p.correct);
  return {
    n: ps.length,
    hits,
    points: count((p) => p.points),
    out: count((p) => p.eliminated),
    accuracy: ps.length ? (100 * hits) / ps.length : null,
    upsets: count((p) => p.upset),
    right: count((p) => p.upset && p.correct),
  };
}
function compare() {
  key = $('model').value;
  const locked = mode === 'locked';
  $('locked').setAttribute('aria-pressed', locked);
  $('actual').setAttribute('aria-pressed', !locked);
  const season = $('year').value;
  const pool = records.filter((r) => r.mode === mode && r.obs.win && (!season || r.year == season));
  base = pool.filter((r) => r.picks[key].correct !== null);
  const t = totals(base, key),
    c = totals(base, 'control');
  const gain = base.filter((r) => r.picks[key].correct > r.picks.control.correct).length;
  const loss = base.filter((r) => r.picks[key].correct < r.picks.control.correct).length;
  const available = base.reduce((s, r) => s + r.weight, 0);
  put(
    'sample',
    base.length +
      ' graded ' +
      (locked ? 'slots' : 'games') +
      ' &nbsp;·&nbsp; ' +
      (season || '12 tournaments') +
      (base.length !== pool.length ? ' · equal seeds excluded' : ''),
  );
  const card = (heading, value, change, note, invert = false) =>
    '<div class="stat"><div class="label">' +
    heading +
    '</div><strong>' +
    value +
    '</strong>' +
    (change == null
      ? ''
      : '<span class="pill ' +
        (!change ? 'neutral' : (invert ? -change : change) < 0 ? 'bad' : '') +
        '">' +
        sign(change) +
        '</span>') +
    '<small>' +
    note +
    '</small></div>';
  put(
    'stats',
    card('Accuracy', rate(t.hits, t.n), null, 'Build 45 &nbsp; ' + rate(c.hits, c.n)) +
      card('Correct picks', t.hits, t.hits - c.hits, gain + ' corrections · ' + loss + ' new misses') +
      (locked
        ? card(
            'Bracket points',
            fmt(t.points),
            t.points - c.points,
            'Of ' + fmt(available) + ' possible',
          )
        : card(
            'Upsets called',
            t.upsets,
            t.upsets - c.upsets,
            t.right + ' correct · ' + rate(t.right, t.upsets) + ' precision',
          )) +
      (locked
        ? card('Already out', t.out, t.out - c.out, 'Eliminated before tipoff', true)
        : card(
            'Changed picks',
            base.filter((r) => r.picks[key].pick !== r.picks.control.pick).length,
            null,
            'Compared with Build 45',
          )),
  );
  const opts = locked
    ? { points: 'Points', hits: 'Correct picks', out: 'Already out' }
    : { hits: 'Correct picks', upsets: 'Upsets called', right: 'Upsets correct' };
  options('metric', opts);
  if (metric in opts) $('metric').value = metric;
  const ordered = Object.keys(models)
    .map((k) => [k, totals(base, k)])
    .sort((a, b) => (locked ? b[1].points - a[1].points : b[1].accuracy - a[1].accuracy));
  put(
    'standings',
    htmlTable(
      ['Model', 'Correct', 'Accuracy', locked ? 'Points' : 'Upsets¹'],
      ordered.map(([k, s]) =>
        row(
          [
            k === 'control'
              ? title(k)
              : '<button class="link" data-model="' + k + '">' + title(k) + '</button>',
            s.hits + ' / ' + s.n,
            rate(s.hits, s.n),
            locked ? fmt(s.points) : s.right + ' / ' + s.upsets,
          ],
          k === key ? 'selected' : '',
        ),
      ),
    ),
  );
  put(
    'ranknote',
    locked
      ? 'Each model advances its own picks. Correct winners earn slot credit even if the opponent changes.'
      : '¹ Correct upset calls / all upset calls. Higher seed skips equal seeds. Select it to compare all models on the same games.',
  );
  $('basis').options[0].textContent = 'Filter ' + title(key);
  const by = $('basis').value === 'control' ? 'control' : key;
  put(
    'scope',
    'Filters use ' +
      title(by) +
      ' for seeds and matchup signals. Exports include every model for the matching slots.',
  );
  const pairs = [...new Set(base.map((r) => seedPair(r.picks[by])))].sort(
    (a, b) => parseInt(a) - parseInt(b) || a.localeCompare(b),
  );
  const save = $('pair').value;
  options('pair', { '': 'All seed pairs', ...Object.fromEntries(pairs.map((p) => [p, p])) });
  if (pairs.includes(save)) $('pair').value = save;
  draw();
  applyFilters();
}
function draw() {
  metric = $('metric').value;
  const season = $('year').value;
  const buckets = season ? entries(labels) : Object.keys(manifest.seasons).map((y) => [y, y]);
  const vals = buckets.map(([id, label]) => {
    const g = base.filter((r) => (season ? r.round === id : r.year == id));
    return { id, label, c: totals(g, 'control')[metric], v: totals(g, key)[metric], n: g.length };
  });
  const max = Math.max(4, ...vals.flatMap((t) => [t.c, t.v]));
  const step = Math.ceil(max / 4 / (max > 40 ? 5 : 1)) * (max > 40 ? 5 : 1);
  put('charttitle', $('metric').selectedOptions[0].text + ' by ' + (season ? 'round' : 'season'));
  put(
    'legend',
    '<span><i class="key"></i>Build 45</span><span><i class="key alt"></i>' + title(key) + '</span>',
  );
  const ticks = [0, 1, 2, 3, 4]
    .map((i) => '<div class="tick" style="bottom:' + i * 25 + '%"><span>' + i * step + '</span></div>')
    .join('');
  const bar = (v, c) =>
    '<span class="bar ' + c + '" style="height:' + (100 * v) / (4 * step) + '%"></span>';
  const desc = (t) =>
    t.label +
    ' · ' +
    (t.n
      ? 'Build 45 · ' + t.c + '   /   ' + title(key) + ' · ' + t.v + ' (' + sign(t.v - t.c) + ')'
      : 'No graded games');
  put(
    'chart',
    '<div class="ticks">' +
      ticks +
      '</div>' +
      vals
        .map(
          (t, i) =>
            '<button class="barset" data-i="' +
            i +
            '" aria-label="' +
            desc(t) +
            '" ' +
            (t.n ? '' : 'disabled') +
            '>' +
            bar(t.c, '') +
            bar(t.v, 'alt') +
            '<span class="axis">' +
            (season ? short[t.id] : '’' + t.id.slice(-2)) +
            '</span></button>',
        )
        .join(''),
  );
  const ahead = vals.filter((t) => (metric === 'out' ? t.v < t.c : t.v > t.c)).length;
  const summary =
    title(key) +
    ' ' +
    (metric === 'out' ? 'had fewer eliminated picks' : 'led') +
    ' in ' +
    ahead +
    ' of ' +
    vals.filter((t) => t.n).length +
    (season ? ' rounds. Select a round to see games.' : ' seasons. Select a season to see rounds.');
  put('insight', summary);
  for (const btn of $('chart').querySelectorAll('button')) {
    const t = vals[btn.dataset.i];
    btn.onmouseenter = btn.onfocus = () => put('insight', desc(t));
    btn.onmouseleave = btn.onblur = () => put('insight', summary);
    btn.onclick = () => {
      reset();
      if (season) {
        $('round').value = t.id;
        compare();
        $('games').scrollIntoView();
        $('round').focus({ preventScroll: true });
      } else {
        $('year').value = t.id;
        compare();
        $('year').focus();
      }
    };
  }
}
function reset() {
  for (const id of filters.concat('search')) $(id).value = '';
  $('basis').value = 'chosen';
}
function applyFilters() {
  const q = $('search').value.toLowerCase().trim();
  const v = (id) => $(id).value;
  visible = base
    .filter((r) => {
      const p = r.picks[key],
        c = r.picks.control;
      const b = v('basis') === 'control' ? c : p;
      const checks = {
        changed: p.pick !== c.pick,
        corrected: p.correct > c.correct,
        worse: p.correct < c.correct,
        reversal: b.reversal,
        upset: b.upset,
        created: b.upset && b.reversal,
        miss: b.correct === 0,
        out: b.eliminated,
        other: !b.exact && b.correct,
        close: Math.abs(r.obs.margin) <= 5,
      };
      return (
        (!q || [p.a, p.b, c.a, c.b, r.obs.a, r.obs.b].some((t) => t.toLowerCase().includes(q))) &&
        (!v('round') || r.round === v('round')) &&
        (!v('signal') || checks[v('signal')]) &&
        (!v('pair') || seedPair(b) === v('pair')) &&
        (!v('tier') || b.tier === v('tier')) &&
        (!v('channel') || manifest.channels[topChannel(b)] === v('channel')) &&
        (!v('gap') || Math.abs(b.gap) <= +v('gap')) &&
        (!v('delta') || (b.delta !== null && Math.abs(b.delta) <= +v('delta')))
      );
    })
    .sort((a, b) => b.year - a.year || a.weight - b.weight || a.slot - b.slot);
  page = 0;
  list();
}
function list() {
  const count = visible.length,
    t = totals(visible, key),
    c = totals(visible, 'control');
  const locked = mode === 'locked';
  const columns = [
    'Season / round',
    'Actual matchup',
    'Build 45',
    title(key),
    'Winner',
    locked ? 'Net pts' : 'Net hits',
    '',
  ];
  put(
    'counts',
    count +
      ' of ' +
      base.length +
      ' games · Build 45 scored ' +
      c.hits +
      ' (' +
      rate(c.hits, c.n) +
      ') · ' +
      title(key) +
      ' scored ' +
      t.hits +
      ' (' +
      rate(t.hits, t.n) +
      ') · ' +
      (locked ? sign(t.points - c.points) + ' points' : sign(t.hits - c.hits) + ' hits') +
      ' vs. Build 45',
  );
  $('prev').disabled = !page;
  $('next').disabled = (page + 1) * size >= count;
  $('pages').hidden = !count;
  $('download').disabled = !count;
  put('page', 'Page ' + (page + 1) + ' of ' + Math.ceil(count / size));
  const head =
    '<div class="row tablehead">' + columns.map((s) => '<span>' + s + '</span>').join('') + '</div>';
  put(
    'list',
    count
      ? head +
          visible
            .slice(page * size, (page + 1) * size)
            .map((r, i) => {
              const p = r.picks[key],
                c = r.picks.control,
                o = r.obs;
              const net = locked ? p.points - c.points : p.correct - c.correct;
              const cells = [
                r.year + ' · ' + short[r.round] + '<small>' + r.region + ' #' + r.slot + '</small>',
                o.sa + ' ' + name(o.a) + '<small>vs. ' + o.sb + ' ' + name(o.b) + '</small>',
                name(c.pick) + result(c),
                '<b>' + name(p.pick) + '</b>' + result(p),
                name(o.win),
                '<b class="' + (net > 0 ? 'hit' : net < 0 ? 'miss' : '') + '">' + sign(net) + '</b>',
                '→',
              ];
              return (
                '<button class="row" data-game="' +
                (page * size + i) +
                '">' +
                cells
                  .map(
                    (v, j) => '<span data-label="' + (j > 1 ? columns[j] : '') + '">' + v + '</span>',
                  )
                  .join('') +
                '</button>'
              );
            })
            .join('')
      : '<div class="empty">No matching games. Try a wider filter or clear the search.</div>',
  );
}
function openPanel(heading, content) {
  $('title').textContent = heading;
  put('detail', content);
  if (!dialog.open) dialog.showModal();
  dialog.scrollTop = 0;
  $('close').focus();
}
function game(r) {
  const { obs: o } = r;
  const line = (a, b, cls = '') =>
    '<div class="line ' + cls + '"><span>' + a + '</span><b>' + b + '</b></div>';
  function card(k) {
    const p = r.picks[k];
    const pick = '<h3>Pick · ' + name(p.pick) + ' ' + result(p) + '</h3>';
    let s =
      '<div class="eyebrow">' +
      title(k) +
      ' · ' +
      (mode === 'locked' ? 'Projected' : 'Actual') +
      '</div>' +
      p.sa +
      ' ' +
      name(p.a) +
      ' vs. ' +
      p.sb +
      ' ' +
      name(p.b) +
      pick;
    if (p.delta !== null) {
      const ch = topChannel(p);
      const lead = p.gap > 0 ? p.a : p.b;
      const detail =
        ch < 0
          ? ''
          : manifest.channels[ch] +
            ' gives the largest shift, toward ' +
            name(p.channels[ch].applied > 0 ? p.a : p.b) +
            '.';
      s +=
        '<p>' +
        (p.gap === 0 ? 'The baseline is tied. ' : name(lead) + ' leads on baseline. ') +
        (p.reversal
          ? 'The matchup reverses that lead. '
          : k === 'baseline'
            ? ''
            : p.gap === 0
              ? ''
              : 'The lead holds. ') +
        detail +
        '</p>' +
        line('Baseline gap', decimal(p.gap)) +
        line('Applied shift', decimal(p.shift)) +
        line('Final Delta', decimal(p.delta), 'answer') +
        '<p class="note">Positive favors ' +
        name(p.a) +
        '. Negative favors ' +
        name(p.b) +
        '.</p>';
      if (k !== 'baseline')
        s += p.channels.map((c, i) => line(manifest.channels[i], decimal(c.applied))).join('');
    } else
      s +=
        '<p>' +
        (p.sa === p.sb
          ? 'Equal seeds. Top slot advances in the locked benchmark.'
          : 'The lower seed number advances.') +
        '</p>';
    return (
      '<article>' +
      s +
      '<p class="note">Volatility ' +
      p.volatility +
      ' · ' +
      p.tier +
      (p.exact ? '' : ' · Opponents differ from the actual game') +
      '</p></article>'
    );
  }
  const branch = base.filter(
    (g) =>
      g.year === r.year && g.weight > r.weight && Math.ceil((r.slot * r.weight) / g.weight) === g.slot,
  );
  const route =
    mode === 'locked' && branch.length
      ? '<h3>Later slots on this branch</h3><p class="note">These picks reflect all earlier decisions in each bracket.</p>' +
        htmlTable(
          ['Round', 'Build 45', title(key), 'Net pts'],
          branch.map((g) =>
            row([
              '<button class="link" data-slot="' + g.id + '">' + short[g.round] + ' →</button>',
              name(g.picks.control.pick),
              name(g.picks[key].pick),
              sign(g.picks[key].points - g.picks.control.points),
            ]),
          ),
        )
      : '';
  openPanel(
    r.year + ' · ' + labels[r.round] + ' · ' + r.region + ' #' + r.slot,
    '<div class="eyebrow">OBSERVED RESULT</div><p><b>' +
      name(o.win) +
      '</b> beat ' +
      name(o.win === o.a ? o.b : o.a) +
      ' by ' +
      Math.abs(o.margin) +
      ' points.</p>' +
      '<div class="twins">' +
      card('control') +
      card(key) +
      '</div><p class="note">Delta is measured in MI units. Values round independently. Volatility describes the matchup environment.</p>' +
      route +
      '<details><summary>All model picks and calculations</summary>' +
      htmlTable(
        ['Model', 'Pick', 'Delta'],
        entries(r.picks).map(([k, p]) => row([title(k), name(p.pick), decimal(p.delta)])),
      ) +
      '<pre>' +
      escapeText(JSON.stringify(r, null, 2)) +
      '</pre></details>',
  );
}
function download() {
  const csv = [
    [
      'run',
      'season',
      'mode',
      'round',
      'region',
      'slot',
      'actual_A',
      'actual_B',
      'winner',
      'observed_margin_A_minus_B',
      'model',
      'A',
      'B',
      'seed_A',
      'seed_B',
      'pick',
      'hit',
      'points',
      'eliminated',
      'exact_pair',
      'margin_if_exact',
      'baseline_gap',
      'applied_shift',
      'delta',
      'reversal',
      'upset',
      'volatility',
      'tier',
      ...manifest.channels,
    ],
  ];
  for (const r of visible)
    for (const [k, p] of entries(r.picks)) {
      csv.push([
        manifest.runId,
        r.year,
        r.mode,
        r.round,
        r.region,
        r.slot,
        r.obs.a,
        r.obs.b,
        r.obs.win,
        r.obs.margin,
        title(k),
        p.a,
        p.b,
        p.sa,
        p.sb,
        p.pick,
        p.correct,
        p.points,
        p.eliminated,
        p.exact,
        p.margin,
        p.gap,
        p.shift,
        p.delta,
        p.reversal,
        p.upset,
        p.volatility,
        p.tier,
        ...manifest.channels.map((_, i) => p.channels?.[i].applied),
      ]);
    }
  const quote = (v) => '"' + String(v ?? '').replaceAll('"', '""') + '"';
  const url = URL.createObjectURL(
    new Blob(['\uFEFF' + csv.map((a) => a.map(quote).join(',')).join('\r\n')], { type: 'text/csv' }),
  );
  const a = document.createElement('a');
  a.download = manifest.runId + '-' + mode + '-' + visible.length + '.csv';
  a.href = url;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 3000);
}
function init() {
  options('year', {
    '': 'All seasons · 2014–26',
    ...Object.fromEntries(Object.keys(manifest.seasons).map((y) => [y, y + ' tournament'])),
  });
  $('year').prepend($('year').querySelector('[value=""]'));
  $('year').value = '';
  options(
    'model',
    Object.fromEntries(
      entries(models)
        .filter(([k]) => k !== 'control')
        .map(([k, m]) => [k, m.name]),
    ),
  );
  $('model').value = models.custom ? 'custom' : 'patch';
  options('round', { '': 'All rounds', ...labels });
  options('signal', {
    '': 'All picks',
    changed: 'Changed picks',
    corrected: 'Corrections',
    worse: 'New misses',
    reversal: 'Baseline reversals',
    upset: 'Upset calls',
    created: 'Matchup-created upsets',
    miss: 'Missed picks',
    out: 'Already eliminated',
    other: 'Credit vs. different opponent',
    close: 'Actual margin ≤ 5',
  });
  for (const id of ['gap', 'delta']) {
    const label = id === 'gap' ? 'Baseline gap' : 'Delta';
    options(id, {
      '': 'Any ' + label.toLowerCase(),
      0.25: '|' + label + '| ≤ 0.25',
      '0.50': '|' + label + '| ≤ 0.50',
      0.75: '|' + label + '| ≤ 0.75',
      '1.00': '|' + label + '| ≤ 1.00',
    });
  }
  options('tier', { '': 'All volatility', Low: 'Low', Moderate: 'Moderate', High: 'High' });
  options('channel', {
    '': 'Any leading channel',
    ...Object.fromEntries(manifest.channels.map((n) => [n, n])),
  });
  for (const id of filters) $(id).onchange = applyFilters;
  $('search').oninput = applyFilters;
  $('year').onchange = $('model').onchange = compare;
  $('metric').onchange = draw;
  $('actual').onclick = $('locked').onclick = (e) => {
    mode = e.target.id;
    reset();
    compare();
  };
  $('standings').onclick = (e) => {
    if (e.target.dataset.model) {
      $('model').value = e.target.dataset.model;
      compare();
      $('model').focus();
    }
  };
  $('more').onclick = () => {
    $('extra').hidden = !$('extra').hidden;
    $('more').setAttribute('aria-expanded', !$('extra').hidden);
    $('more').textContent = $('extra').hidden ? 'More filters +' : 'Fewer filters −';
  };
  $('reset').onclick = () => {
    reset();
    compare();
  };
  $('basis').onchange = compare;
  $('next').onclick = $('prev').onclick = (e) => {
    page += e.target.id === 'next' ? 1 : -1;
    list();
    $('games').scrollIntoView();
    $('list').querySelector('button').focus({ preventScroll: true });
  };
  $('list').onclick = (e) => {
    const b = e.target.closest('[data-game]');
    if (b) game(visible[+b.dataset.game]);
  };
  $('detail').onclick = (e) => {
    if (e.target.dataset.slot) game(base.find((g) => g.id === e.target.dataset.slot));
  };
  $('download').onclick = download;
  $('close').onclick = () => dialog.close();
  $('virginia').onclick = () => {
    mode = 'locked';
    reset();
    $('model').value = 'patch';
    $('year').value = '2026';
    $('search').value = 'Virginia';
    compare();
    game(base.find((r) => r.round === 'E8' && r.region === 'Midwest'));
  };
  $('manifest').onclick = () =>
    openPanel('Run details', '<pre>' + escapeText(JSON.stringify(manifest, null, 2)) + '</pre>');
  $('about').onclick = () =>
    openPanel(
      'How the lab scores a bracket',
      '<h3>Two separate questions</h3><p>Locked bracket advances each model’s own winners from round one. The right team in the right slot earns 1, 2, 4, 8, 16 or 32 points by round. “Already out” counts picks eliminated before the slot. Actual matchups supply the real opponents each round and measure head-to-head accuracy only.</p>' +
        '<h3>What changed?</h3><p>Build 45 is the frozen control. Build 46 applies half of each channel contribution to each side with opposite signs, then applies each team’s résumé trust. Order average removes the slot imbalance while retaining each channel’s mean multiplier. Baseline MI omits interactions. Higher seed uses the lower seed number, skips tied actual games and advances the top slot in locked ties.</p>' +
        '<h3>Reading a decision</h3><p>Baseline gap plus applied shift gives Delta. Positive picks the first team, negative the second. A zero Delta stops advancement. Delta is in model units and has no conversion to a point spread or win probability. Volatility is descriptive only. A reversal means interactions changed the baseline winner.</p>' +
        '<h3>Using the explorer</h3><p>Select a model in the standings or the comparison menu. Choose a bar pair to drill into a season or round. Search includes the two projected matchups and the actual game. The filter menu switches the signal source. Corrections and new misses always compare the selected model against Build 45. Leading channel uses the largest absolute applied difference. A correction turns a Build 45 miss into a hit. Net points include all upstream changes.</p>' +
        '<h3>Coverage and limits</h3><p>12 completed men’s tournaments from 2014 through 2026. No 2020 tournament or First Four. Oregon advanced in the observed path of the 2021 no-contest. Each locked path retained its pick. That slot has no grade. Inputs may contain later-season information. Schedule-rank direction remains under review. Results describe this historical replay only.</p>',
    );
  compare();
  $('loading').hidden = true;
  $('ready').hidden = false;
}
async function boot() {
  const bytes = Uint8Array.from(atob($('bundle').textContent), (ch) => ch.charCodeAt(0));
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
  ({ manifest, records } = await new Response(stream).json());
  models = manifest.registry;
  init();
}
boot().catch((e) => {
  $('loading').textContent =
    'Could not load this replay. Open the complete HTML file in a current desktop browser. ' +
    e.message;
  console.error(e);
});
