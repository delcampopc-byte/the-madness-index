import assert from 'node:assert/strict';
import { engine } from '../engine.mjs';
import { pinnedField, read, hash, order, seasons, models, predict, grade, rounds } from '../replay.mjs';
export const evidence = JSON.parse(read('phase2/evidence.json'));
const sum = (xs) => xs.reduce((a, b) => a + b, 0);
const avg = (xs) => sum(xs) / xs.length;
const sd = (xs) => Math.sqrt(avg(xs.map((x) => (x - avg(xs)) ** 2)));
const z = (xs) => {
  const scores = xs.filter(Number.isFinite),
    m = avg(scores),
    s = sd(scores);
  return xs.map((x) => (Number.isFinite(x) && s > 1e-9 ? (x - m) / s : 0));
};
export const columns = ['orb', 'efg', 'to', 'ftr', 'def_efg', 'drb', 'otpp', 'opp_ftr'];
const w = [0.35, 0.3, 0.25, 0.1, 0.35, 0.3, 0.25, 0.1],
  signs = [1, 1, -1, 1, -1, 1, 1, -1];
const tierIndex = (r) => [1, 0.8, 0.6, 0].findIndex((t) => r >= t);
const stable = (x) => x / (1 + 0.35 * Math.abs(x));
const breadth = (xs) => Math.max(-0.05, Math.min(0.15, 0.15 - 0.2 * sd(xs)));

// Independent implementation from values actually received by the app. This tests the
// arithmetic separately from the raw-to-model checks and makes missing-as-neutral visible.
export function reconstruct(teams, year, reverse = false) {
  const input = teams.map((t) => t.input);
  const metrics = columns.map((k, i) => z(input.map((t) => t[k])).map((v) => v * signs[i]));
  const wp = z(input.map((t) => t.wp ?? 0)),
    sos = z(input.map((t) => t.sos));
  let rawResume;
  if (year < 2020) rawResume = wp.map((v, i) => 0.45 * stable(v) - 0.55 * stable(sos[i]));
  else {
    const share = (q) =>
      sum(input.map((t) => t[q + 'w'])) / sum(input.map((t) => t[q + 'w'] + t[q + 'l']));
    const p1 = share('q1'),
      p2 = share('q2');
    const conv = z(
      input.map(
        (t) =>
          (0.65 * (t.q1w + 4 * p1)) / (t.q1w + t.q1l + 4) +
          (0.35 * (t.q2w + 4 * p2)) / (t.q2w + t.q2l + 4),
      ),
    );
    const vol = z(input.map((t) => Math.log1p(t.q1w + 0.6 * t.q2w)));
    const avoid = z(input.map((t) => -(0.45 * t.q3l + t.q4l)));
    const shareZ = z(
      input.map(
        (t) =>
          (t.q1w + t.q1l + 0.6 * (t.q2w + t.q2l)) /
          (t.q1w + t.q1l + t.q2w + t.q2l + t.q3w + t.q3l + t.q4w + t.q4l),
      ),
    );
    rawResume = input.map(
      (_, i) =>
        0.3 * conv[i] +
        0.2 * vol[i] +
        0.25 * avoid[i] +
        0.15 * ((reverse ? -0.65 : 0.65) * sos[i] + 0.35 * shareZ[i]) +
        0.1 * wp[i],
    );
  }
  const resume = z(rawResume);
  const rows = input.map((_, i) => {
    const drivers = metrics.map((v) => v[i]),
      contributions = drivers.map((v, j) => v * w[j]);
    const off = breadth(drivers.slice(0, 4)),
      def = breadth(drivers.slice(4));
    const level = tierIndex(resume[i]),
      ix = level < 0 ? (resume[i] > -0.8 ? 4 : 5) : level;
    return {
      drivers,
      contributions,
      off,
      def,
      raw: sum(contributions) + off + def,
      resume: resume[i],
      trust: [1.03, 1.01, 1, 0.98, 0.95, 0.92][ix],
      intTrust: [1.05, 1.02, 1, 0.97, 0.93, 0.88][ix],
    };
  });
  const mean = avg(rows.map((r) => r.raw));
  for (const [i, r] of rows.entries()) {
    r.base = mean + r.trust * (r.raw - mean);
    const t = teams[i];
    for (const k of ['raw', 'base', 'trust', 'intTrust', 'resume'])
      assert(Math.abs(r[k] - t[k]) < 1e-9, year + ' ' + t.name + ' ' + k + ' ' + r[k] + ' vs ' + t[k]);
    for (const [j, k] of [
      'orb',
      'efg',
      'to_inv',
      'ftr',
      'def_efg',
      'drb',
      'opp_to',
      'opp_ftr',
    ].entries())
      assert(Math.abs(r.drivers[j] - t.z[k]) < 1e-9);
  }
  return rows;
}
export function bracketRecord(team) {
  const [wins, losses] = evidence[2018].bySeed[team.region]
    .split(' ')
    [team.seed - 1].split('-')
    .map(Number);
  return { wins, losses, rate: wins / (wins + losses) };
}
export function inspect(year, e) {
  const { teams, stats, headers } = e.snapshot();
  order(teams, ['East', 'West', 'South', 'Midwest']);
  const rawRows = e.raw.rows.filter((row) => row.some((x) => x.trim()));
  assert.equal(rawRows.length, 64);
  const reconstructed = reconstruct(teams, year);
  const csv = pinnedField(year).source['data/csvs/mi_' + year + '_official.csv'];
  const rows = teams.map((t, i) => {
    const v = t.input,
      cells = rawRows[i],
      flags = [];
    assert.equal(cells.length, e.raw.headers.length);
    assert.equal(t.name, cells[0].trim());
    const wp = year === 2024 ? +cells[28] / (+cells[28] + +cells[29]) : v.wp;
    const missing = Object.keys(v).filter((k) => v[k] === null && !(year < 2020 && /^q/.test(k)));
    if (missing.length) flags.push('Missing after import: ' + missing.join(', '));
    if (cells[9] === '.515.') flags.push('Malformed eFG .515.');
    if (v.drb > 1) flags.push('DRB outside [0,1]: ' + v.drb);
    if (v.spp > v.otpp) flags.push('Steals exceed forced turnovers');
    if (Math.abs(v.pct_pts_2 + v.pct_pts_3 + v.pct_pts_ft - 1) > 0.00301)
      flags.push('Scoring shares differ from 100% by over 0.3 pp');
    const record =
      year === 2018
        ? bracketRecord(t)
        : evidence[year]?.team === t.name
          ? {
              wins: evidence[year].w,
              losses: evidence[year].l,
              rate: evidence[year].w / (evidence[year].w + evidence[year].l),
            }
          : null;
    if (record && Math.abs(wp - record.rate) > 0.00101) flags.push('Entry record conflict');
    const qW = year >= 2021 ? v.q1w + v.q2w + v.q3w + v.q4w : null;
    const qL = year >= 2021 ? v.q1l + v.q2l + v.q3l + v.q4l : null;
    if (qW !== null && Math.abs(qW / (qW + qL) - wp) > 0.00101)
      flags.push('Quadrant rate differs by over 0.1 pp');
    if (teams.some((s) => s.name !== t.name && s.input.sos === v.sos))
      flags.push('Repeated schedule rank');
    for (const k of [
      'orb',
      'efg',
      'to',
      'ftr',
      'def_efg',
      'drb',
      'otpp',
      'opp_ftr',
      'ft_pct',
      'threepr',
      'threepp',
      'opp_3pr',
      'opp_3pp',
      'nb2',
      'blk',
      'wp',
      'spp',
      'opp_ast_poss',
      'close_win_pct',
      'pct_pts_2',
      'pct_pts_3',
      'pct_pts_ft',
    ]) {
      if (v[k] != null && (v[k] < 0 || v[k] > 1) && k !== 'drb') flags.push('Check scale: ' + k);
    }
    return {
      year,
      ...t,
      rawWinRate: wp,
      qW,
      qL,
      record,
      flags,
      missing,
      check: reconstructed[i],
      rawCells: cells,
    };
  });
  const rawLines = csv
    .split('\n')
    .slice(1)
    .filter((l) => l.split(',')[0]);
  return {
    year,
    rows,
    headers: e.raw.headers,
    mapped: headers,
    stats,
    sha: e.datasetHash,
    whitespace: rawLines.filter((l) => {
      const [n, , r] = l.split(',');
      return n.trim() !== n || r.trim() !== r;
    }).length,
    blanks: csv.split('\n').filter((l) => /^,+$/.test(l)).length,
  };
}

export const tests = {
  headers: {
    title: '2024 column mapping',
    years: [2024],
    note: 'Map eFG%, FT %, FTA/FGA and Opp. 3PT%. Compute win rate from wins and losses. Interpret TCU’s .515. as .515 for this test only.',
  },
  decimal: {
    title: 'Tennessee rebounding',
    years: [2023],
    note: 'Test .755 in place of the imported 755. The exact original value is unverified.',
  },
  steals: {
    title: 'Omaha and Wofford steals',
    years: [2025],
    note: 'Test .082 in place of .82 for both teams. The workbook also contains .82. This is a sensitivity test.',
  },
  rank: {
    title: 'Schedule rank direction',
    years: [2021, 2022, 2023, 2024, 2025, 2026],
    note: 'Give smaller ranks more credit under the modern formula. Keep opponent share and all weights fixed. Provider definitions remain unverified.',
  },
  turnover: {
    title: 'Turnover field lookup',
    years: Object.keys(seasons).map(Number),
    note: 'Read opponent turnovers per possession from otpp in both matchup directions. The 0.55 coefficient inside the forcing term stays fixed.',
  },
  entry: {
    title: '2018 entry records',
    years: [2018],
    note: 'Substitute NCAA bracket win rates before the First Four. All other inputs stay fixed. This cannot repair a mixed-date field.',
  },
};
export function trialEngine(year, key) {
  const { source, config } = pinnedField(year);
  const f = config.field;
  let csv = source[f],
    code = source['madness_index.js'];
  assert(tests[key].years.includes(year));
  if (key === 'decimal') csv = csv.replace('",755"', '0.755');
  if (key === 'steals')
    csv = csv.replace(/^(Omaha|Wofford),.*$/gm, (line) => line.replace(',0.82,', ',0.082,'));
  if (key === 'rank')
    code = code.replace('0.65 * zSos + 0.35 * zOppShare', '-0.65 * zSos + 0.35 * zOppShare');
  if (key === 'turnover') code = code.replace(/getZ\(([ab]), 'opp_to'\)/g, "getZ($1, 'otpp')");
  if (key === 'entry')
    csv = csv
      .split('\n')
      .map((line, i) => {
        if (!i || !line.trim()) return line;
        const c = line.split(',');
        c[28] = String(bracketRecord({ region: c[2].trim(), seed: +c[1] }).rate);
        return c.join(',');
      })
      .join('\n');
  if (key === 'headers')
    csv = csv
      .split('\n')
      .map((line, i) => {
        if (!i)
          return line
            .replace('eFG%,FT %,FTA/FGA,', 'eFG,FT,FTR,')
            .replace('Opp. 3PT%,', 'Opp. 3P%,')
            .replace('Wins,Losses,', 'Win%,Losses,');
        if (!line.trim()) return line;
        const c = line.split(',');
        assert.equal(c.length, 39);
        c[28] = String(+c[28] / (+c[28] + +c[29]));
        if (c[9] === '.515.') c[9] = '.515';
        return c.join(',');
      })
      .join('\n');
  assert((csv !== source[f]) !== (code !== source['madness_index.js']));
  const e = engine({ ...source, [f]: csv, 'madness_index.js': code }, config);
  e.runHash = hash(code + '\0' + csv);
  return e;
}
// Join outcomes only after each model has advanced its own entrants.
export function runTest(year, key, reference) {
  const e = trialEngine(year, key),
    snap = e.snapshot();
  reconstruct(snap.teams, year, key === 'rank');
  const initial = order(e.teams, seasons[year].regions);
  const cache = new Map(),
    ledger = [];
  for (const mode of ['locked', 'actual']) {
    const fields = { control: initial, patch: initial, baseline: initial };
    for (const round of rounds) {
      const next = { control: [], patch: [], baseline: [] };
      for (const r of reference.filter((g) => g.mode === mode && g.round === round)) {
        for (const model of Object.keys(fields)) {
          const [a, b] =
            mode === 'actual' ? [r.obs.a, r.obs.b] : fields[model].slice(2 * r.slot - 2, 2 * r.slot);
          const id = JSON.stringify([round, a, b]);
          if (!cache.has(id)) cache.set(id, e.score(a, b, round));
          const p = predict(cache.get(id), models[model], mode);
          next[model].push(p.pick);
          const old = r.picks[model];
          ledger.push({
            test: key,
            year,
            model,
            mode,
            id: r.id,
            round,
            region: r.region,
            slot: r.slot,
            obs: r.obs,
            weight: r.weight,
            old,
            trial: { ...p, ...grade(p, r.obs, mode, r.weight) },
          });
        }
      }
      Object.assign(fields, next);
    }
  }
  return { ledger, teams: snap.teams, trialHash: e.runHash };
}
