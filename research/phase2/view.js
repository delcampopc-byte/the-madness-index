'use strict';
const $ = (id) => document.getElementById(id),
  put = (id, x) => ($(id).innerHTML = x);
const esc = (x) =>
  String(x ?? '—')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;');
const dec = (n) => (n == null ? '—' : n.toFixed(3));
const pct = (n) => (n == null ? '—' : (100 * n).toFixed(1) + '%');
const signed = (n) => (n > 0 ? '+' + n : String(n));
const table = (headers, rows) =>
  '<table><thead><tr>' +
  headers.map((s) => '<th>' + s + '</th>').join('') +
  '</tr></thead><tbody>' +
  rows.map((r) => '<tr>' + r.map((s) => '<td>' + s + '</td>').join('') + '</tr>').join('') +
  '</tbody></table>';
const opts = (id, a) =>
  put(id, a.map(([v, n]) => '<option value="' + v + '">' + n + '</option>').join(''));
const link = (url, s) =>
  '<a target="_blank" rel="noopener noreferrer" href="' + url + '">' + s + '</a>';
const badge = (n) =>
  n ? '<span class="impact ' + (n < 0 ? 'neg' : '') + '">' + signed(n) + '</span>' : '0';
const models = { control: 'Build 45', patch: 'Build 46', baseline: 'Baseline MI' };
const names = [
  'Offensive rebounds',
  'Effective shooting',
  'Turnover avoidance',
  'Free throw rate',
  'Opponent eFG defense',
  'Defensive rebounds',
  'Forced turnovers',
  'Opponent FT rate defense',
];
const sum = (rows, f) => rows.reduce((v, r) => v + f(r), 0);
let data, m, active, visible, field;
function selectTest(key) {
  active = key;
  document
    .querySelectorAll('#tests button')
    .forEach((b) => b.setAttribute('aria-pressed', b.dataset.test === key));
  const t = m.tests[key],
    years = t.years;
  opts('year', [
    ...(years.length > 1 ? [['', 'All affected years']] : []),
    ...years.map((y) => [y, y]),
  ]);
  $('type').value = '';
  put(
    'kind',
    data.notes[key][0] +
      ' &nbsp; / &nbsp; ' +
      (years.length === 1 ? years[0] : years.length + ' fields'),
  );
  put('topic', t.title);
  put('finding', data.notes[key][1]);
  put('trial', '<p><b>Isolated test</b> &nbsp; ' + esc(t.note) + '</p>');
  display();
}
function display() {
  const y = $('year').value;
  const rows = m.summary.filter((s) => s.test === active && (!y || s.year == y));
  const output = Object.entries(models).map(([key, label]) => {
    const group = rows.filter((s) => s.model === key);
    const comp = (mode, col) => {
      const before = sum(group, (s) => s[mode].old[col]),
        after = sum(group, (s) => s[mode].trial[col]);
      return before + ' → <b>' + after + '</b>';
    };
    return [
      label,
      comp('locked', 'open'),
      comp('actual', 'correct'),
      comp('locked', 'correct'),
      comp('locked', 'points'),
      badge(sum(group, (s) => s.locked.trial.points - s.locked.old.points)),
    ];
  });
  const group = rows.filter((s) => s.model === 'control');
  put(
    'results',
    table(
      ['Original → test', 'First round', 'Actual hits', 'Locked hits', 'Points', 'Net pts'],
      output,
    ),
  );
  put(
    'impact',
    '<b>' +
      sum(group, (s) => s.locked.n) +
      ' graded games</b> &nbsp;·&nbsp; ' +
      sum(group, (s) => s.baseChanges) +
      ' baseline scores changed &nbsp;·&nbsp; ' +
      sum(group, (s) => s.tierChanges) +
      ' résumé tiers changed<p><b>Next check</b> &nbsp; ' +
      data.notes[active][2] +
      '</p>',
  );
  $('field').value = y || Math.max(...m.tests[active].years);
  showField();
  showGames();
}
function showGames() {
  const y = $('year').value,
    mode = $('mode').value;
  visible = data.changes.filter(
    (g) =>
      g.test === active &&
      (!y || g.year == y) &&
      g.model === $('model').value &&
      g.mode === mode &&
      (!$('type').value || g.netHits === $('type').value * 1),
  );
  put(
    'n',
    visible.length +
      ' changes · ' +
      sum(visible, (g) => +(g.netHits === 1)) +
      ' corrections · ' +
      sum(visible, (g) => +(g.netHits === -1)) +
      ' new misses',
  );
  $('save').disabled = !visible.length;
  const outcome = (g) =>
    g.netHits === 1 ? 'Correction' : g.netHits === -1 ? 'New miss' : 'Both missed';
  const cell = (g, k) =>
    '<b>' +
    esc(g[k + 'Pick']) +
    '</b><small>' +
    esc(g[k + 'A']) +
    ' vs. ' +
    esc(g[k + 'B']) +
    ' · Δ ' +
    dec(g[k + 'Delta']) +
    '</small>';
  put(
    'rows',
    visible.length
      ? table(
          ['Slot', 'Original pick', 'Test pick', 'Actual winner', 'Effect'],
          visible.map((g) => [
            g.id + '<small>' + g.region + '</small>',
            cell(g, 'old'),
            cell(g, 'new'),
            esc(g.winner),
            outcome(g) + (mode === 'locked' ? ' ' + badge(g.netPoints) : ''),
          ]),
        )
      : '<p class="empty">No picks changed under these filters.</p>',
  );
  $('rows').scrollTop = 0;
}
function showField() {
  field = data.fields.find((f) => f.year === $('field').value * 1);
  $('flags').value = '';
  $('name').value = '';
  const r = field.rows,
    ev = m.evidence[field.year],
    sample = ev ? r.find((t) => t.name === ev.team) : null;
  const flags = r.filter((t) => t.flags.length).length;
  const info = !ev
    ? 'Input checks only. No graded tournament in this sample.'
    : field.year === 2018
      ? '63 of 64 win rates conflict with the ' + link(ev.bracket, 'NCAA entry records') + '.'
      : link(ev.link, ev.team + ' entry record') +
        ' ' +
        ev.w +
        '–' +
        ev.l +
        ' · raw file ' +
        pct(sample.rawWinRate) +
        '. One record check cannot date the full field.';
  put(
    'lead',
    '<b>' +
      field.year +
      ' &nbsp; · &nbsp; 64 unique teams &nbsp; · &nbsp; ' +
      flags +
      ' rows flagged &nbsp; · &nbsp; cutoff unverified</b><p>' +
      info +
      '</p><p class="note">' +
      field.whitespace +
      ' names or regions trimmed · ' +
      field.blanks +
      ' blank rows ignored. Select any team to inspect its baseline.</p>',
  );
  listTeams();
}
function listTeams() {
  const q = $('name').value.trim().toLowerCase(),
    filter = $('flags').value;
  const rows = field.rows.filter(
    (t) =>
      t.name.toLowerCase().includes(q) &&
      (!filter || t.flags.some((f) => filter === 'any' || f.startsWith(filter))),
  );
  put('tcount', rows.length + ' of 64');
  put(
    'teams',
    rows.length
      ? table(
          ['Team', 'Seed', 'Region', 'Baseline', 'Résumé', 'Row findings'],
          rows.map((t) => [
            '<button class="team" data-id="' + field.rows.indexOf(t) + '">' + esc(t.name) + '</button>',
            t.seed,
            t.region,
            dec(t.base),
            t.tier,
            t.flags.map(esc).join('<br>') || 'None detected',
          ]),
        )
      : '<p class="empty">No matching teams. Clear the search or choose another field.</p>',
  );
  $('teams').scrollTop = 0;
}
function team(t) {
  const c = t.check;
  $('title').textContent = t.name + ' · ' + field.year;
  put(
    'detail',
    '<p><b>' +
      esc(t.region) +
      ' · No. ' +
      t.seed +
      ' seed</b> &nbsp; ' +
      t.tier +
      ' résumé</p><p>' +
      esc(t.flags.join(' · ') || 'No row-specific findings. The season cutoff is still unknown.') +
      '</p>' +
      table(
        ['Baseline driver', 'Input', 'Oriented z', 'Weighted'],
        names.map((n, i) => [
          n,
          dec(t.input[m.columns[i]]),
          dec(c.drivers[i]),
          dec(c.contributions[i]),
        ]),
      ) +
      '<p class="note">A dash indicates an unavailable input. Build 45 assigns a neutral standardized value when an input is missing. Standardization uses the full field.</p>' +
      table(
        ['Calculation', 'MI units'],
        [
          ['Driver sum', dec(sum(c.contributions, (x) => x))],
          ['Offensive breadth', dec(c.off)],
          ['Defensive breadth', dec(c.def)],
          ['Raw total', dec(c.raw)],
          ['Résumé adjustment', dec(t.base - c.raw)],
          ['<b>Baseline MI</b>', dec(t.base)],
        ],
      ) +
      '<p class="note">Base trust ' +
      dec(t.trust) +
      ' · Interaction trust ' +
      dec(t.intTrust) +
      ' · Score reconstructed within 10⁻⁹. Values rounded independently.</p>' +
      '<details><summary>Raw file and import details</summary><pre>' +
      esc(
        JSON.stringify(
          {
            source: Object.fromEntries(field.headers.map((h, i) => [h, t.rawCells[i]])),
            modelInput: t.input,
            bracketRecord: t.record,
            quadrantWins: t.qW,
            quadrantLosses: t.qL,
            baseline: t.base,
            reconstructed: c.base,
          },
          null,
          2,
        ),
      ) +
      '</pre></details>',
  );
  const d = document.querySelector('dialog');
  d.showModal();
  d.scrollTop = 0;
}
function download() {
  const quote = (x) => '"' + String(x ?? '').replaceAll('"', '""') + '"';
  const content = [Object.keys(visible[0]), ...visible.map(Object.values)]
    .map((r) => r.map(quote).join(','))
    .join('\r\n');
  const url = URL.createObjectURL(new Blob(['\uFEFF' + content], { type: 'text/csv' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = [m.runId, active, $('model').value, $('mode').value].join('-') + '.csv';
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 3000);
}
function init() {
  put('run', m.runId + ' · Control ' + m.pins.control.slice(0, 7) + ' · No production changes');
  put(
    'tests',
    Object.entries(data.notes)
      .map(
        ([k, n]) =>
          '<button data-test="' +
          k +
          '"><span><small>' +
          n[0] +
          '</small>' +
          m.tests[k].title +
          '</span> →</button>',
      )
      .join(''),
  );
  opts('field', data.fields.map((f) => [f.year, f.year + ' field']).reverse());
  $('tests').onclick = (e) => {
    const b = e.target.closest('button');
    if (b) selectTest(b.dataset.test);
  };
  $('year').onchange = display;
  $('mode').onchange = $('type').onchange = $('model').onchange = showGames;
  $('field').onchange = showField;
  $('name').oninput = $('flags').onchange = listTeams;
  $('teams').onclick = (e) => {
    if (e.target.dataset.id) team(field.rows[+e.target.dataset.id]);
  };
  $('close').onclick = () => document.querySelector('dialog').close();
  $('save').onclick = download;
  put(
    'refs',
    '<p>The ' +
      link(
        'https://github.com/delcampopc-byte/the-madness-index/tree/' + m.pins.control + '/data/csvs',
        'pinned repository files',
      ) +
      ' supply 15 fields. The original Research Lab supplies 12 sets of tournament outcomes. Season dates and original providers are unverified. The links below check one entry record per replay year. The full 2018 check uses the ' +
      link(m.evidence[2018].bracket, 'official NCAA bracket') +
      ' before the First Four.</p>' +
      table(
        ['Year', 'Source', 'Record', 'File win rate'],
        Object.entries(m.evidence).map(([y, v]) => [
          y,
          link(v.link, v.team),
          v.w + '–' + v.l,
          pct(data.fields.find((f) => f.year == y).rows.find((r) => r.name === v.team).rawWinRate),
        ]),
      ) +
      '<p>Arizona’s ' +
      link(m.evidence[2024].arizona, '2024 conference tournament result') +
      ' supports 25–8. Its quadrant columns sum to 32–8. The ' +
      link(
        'https://arkansasrazorbacks.com/stats/mbb/2026-27/Section_4_2025-26_Year_in_Review.pdf#page=25',
        '2026 SEC final',
      ) +
      ' and ' +
      link(
        'https://vcuathletics.com/news/2026/3/15/mens-basketball-hill-lewis-lead-as-rams-repeat-as-atlantic-10-championships',
        'VCU’s conference final',
      ) +
      ' suggest different update times in the 2026 file. A record mismatch alone cannot establish why two columns disagree.</p>',
  );
  put(
    'methods',
    '<p>Build 45 retains the original interaction asymmetry. Build 46 is the mirrored experiment. Baseline MI omits interactions. The actual replay supplies observed opponents. Each locked replay advances only its own picks. Slot credit follows the winner even when opponents change. Opening rounds earn one point, doubling through 32 for the title. No First Four, 2020 tournament or 2021 no-contest is graded.</p><p>All six tests are isolated, retrospective and exploratory. The reported totals refer to affected seasons. The headline replaces only 2023 in the 12-season comparison. No assumptions were applied to the frozen controls. Changes in projected participants can change Delta. Positive Delta favors the first team and negative the second. It is not a basketball point spread.</p><p>Record flags use a difference greater than 0.101 percentage point to allow rounding or truncation. Quadrant records can cover a different set of games than win percentage. Scoring-share flags allow 0.301 percentage point. Row flags do not count global code defects, unverified dates or unsupported units. All links require internet access. The audit itself works offline.</p>',
  );
  selectTest('decimal');
  $('loading').hidden = true;
  $('ready').hidden = false;
}
async function boot() {
  const bytes = Uint8Array.from(atob($('payload').textContent), (c) => c.charCodeAt(0));
  data = await new Response(
    new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip')),
  ).json();
  m = data.manifest;
  init();
}
boot().catch((err) => {
  $('loading').textContent = 'Open the complete file in a current desktop browser. ' + err.message;
  console.error(err);
});
