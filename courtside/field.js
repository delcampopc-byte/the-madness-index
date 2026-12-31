'use strict';
// Each adjacent pair of regions shares a semifinal. Use the field's region names.
const Courtside = (() => {
  const regions = {
    2011: 'SMEW',
    2012: 'SWEM',
    2013: 'MWSE',
    2014: 'MWES',
    2015: 'MWES',
    2016: 'SWEM',
    2017: 'EWMS',
    2018: 'SWEM',
    2019: 'EWSM',
    2021: 'WESM',
    2022: 'WESM',
    2023: 'SEMW',
    2024: 'EWSM',
    2025: 'SWEM',
    2026: 'ESMW',
    ...Object.fromEntries(Object.entries(MI_EXPANDED_BRACKETS).map(([y, b]) => [y, b.regions])),
  };
  const seeds = [1, 16, 8, 9, 5, 12, 4, 13, 6, 11, 3, 14, 7, 10, 2, 15];
  const channels = ['perimeter_variance', 'rim_access', 'rebounding', 'turnover', 'foul'];
  const inputs = {
    three: 'threepr',
    threePct: 'threepp',
    threePoints: 'pct_pts_3',
    oppThree: 'opp_3pr',
    oppPct: 'opp_3pp',
    two: 'nb2',
    blocks: 'blk',
    twoPoints: 'pct_pts_2',
    efg: 'efg',
    oppEfg: 'def_efg',
    orb: 'orb',
    drb: 'drb',
    to: 'to',
    oppTo: 'otpp',
    steal: 'spp',
    oppAssist: 'opp_ast_poss',
    ft: 'ftr',
    oppFt: 'opp_ftr',
    ftPoints: 'pct_pts_ft',
    tempo: 'tempo',
    epr: 'epr',
    extra: 'scpg',
  };
  const years = Object.keys(regions).map(Number).reverse();
  const year = Number(new URLSearchParams(location.search).get('year') || years[0]);
  const format = miTournamentFormat(year);
  const rounds = ['R64', 'R32', 'S16', 'E8', 'F4', 'Champ'];
  if (format.expanded) rounds.unshift('Opening');
  function evaluate(a, b, round, population = TEAMS) {
    // Final MI writes diagnostics on both teams. Isolate each evaluation.
    return miEvaluatePair({ ...population[a] }, { ...population[b] }, rounds[round]);
  }
  function initialize(csv, bracket = MI_EXPANDED_BRACKETS[year]) {
    const { headers, rows } = parseCSV(csv);
    const { field, warnings, slots, bids } = validateOfficialField(
      headers,
      rows,
      year,
      bracket,
      decodeSchoolName
    );
    const order = format.expanded ? bracket?.regions : regions[year];
    if (!order) throw Error('Missing Final Four region order for ' + year + '.');
    // Build the reference population once. Opening outcomes and scenario
    // overrides change only the sources of later games, never these statistics.
    miSelectSeason(year);
    buildTeamsFromCSV(headers, field, decodeSchoolName);
    const teams = Object.create(null),
      stats = Object.create(null),
      pairs = Object.create(null);
    const color = (s, fallback) => (/^#[0-9a-f]{6}$/i.test(s) ? s.toUpperCase() : fallback);
    const positions = [...order].flatMap((region) => seeds.map((seed) => slots.get(region + seed)));
    for (const name of positions.flat()) {
      if (!name || /[<>"]/.test(name)) throw Error('Invalid team in field');
      const t = TEAMS[name],
        brand = getTeamBranding(name) || {};
      const url = /^https:\/\/a\.espncdn\.com\/[\w./-]+$/.test(brand.logo) ? brand.logo : '';
      teams[name] = [
        t.seed,
        t.region,
        color(brand.primary, '#334155'),
        color(brand.secondary, '#E1E7EF'),
        url,
      ];
      stats[name] = Object.fromEntries(Object.entries(inputs).map(([key, src]) => [key, t[src]]));
      stats[name].third = color(brand.tertiary, '#9BAEC0');
    }
    const names = Object.keys(teams);
    const ids = new Map(names.map((name, i) => [name, i]));
    const layout = bracketLayout(
      positions.map((slot) => slot.map((name) => ids.get(name))),
      bids
    );
    const population = TEAMS;
    for (let x = 0; x < names.length; x++)
      for (let y = x + 1; y < names.length; y++) {
        const key = x + '-' + y;
        Object.defineProperty(pairs, key, {
          configurable: true,
          get() {
            const r = evaluate(names[x], names[y], layout.meeting(x, y), population);
            const edges = channels.map((id) => {
              const c = r.interactions.channels[id + '_pressure'];
              return c.aAdj * r.a.mi_int_rFact - c.bAdj * r.b.mi_int_rFact;
            });
            const values = [
              r.baseA,
              r.baseB,
              r.miA_raw,
              r.miB_raw,
              r.volatility.score100,
              r.volatility.tier,
              ...edges,
            ];
            if (
              !values.every((v, i) => (i === 5 ? !!v : Number.isFinite(v))) ||
              Math.abs(edges.reduce((a, b) => a + b, 0) - r.int_diff) > 1e-9
            )
              throw Error('Invalid MI breakdown');
            // Preserve the raw baseline and channel slots. Append the unrounded
            // score terms and probabilities for the two display orders.
            values.push(r.scoring);
            Object.defineProperty(pairs, key, { value: values });
            return values;
          },
        });
      }
    return [[teams, [], pairs, layout], stats, warnings];
  }
  function openingRound(csv, bracket) {
    if (!format.expanded) return [];
    const [data] = initialize(csv, bracket);
    return buildModel(data).openingRound();
  }
  function prepare(csv, bracket) {
    const result = initialize(csv, bracket),
      [data] = result;
    const { tree } = buildModel(data).branch([], {});
    data[1] = Object.freeze(tree.map(Object.freeze));
    return result;
  }
  function decodeSchoolName(name) {
    if (typeof document === 'undefined' || !name.includes('&')) return miDecodeFieldName(name);
    const decoder = document.createElement('textarea');
    decoder.innerHTML = name;
    return decoder.value;
  }

  async function loadSeedDisplacementBenchmarks() {
    try {
      const res = await fetch(`data/metadata/seed_displacement_benchmarks.json?v=${MI_BUILD}`, {
        cache: 'no-store',
      });

      if (!res.ok) {
        throw new Error(`Seed displacement benchmark load failed: ${res.status}`);
      }

      MI_SEED_DISPLACEMENT_BENCHMARKS = await res.json();
    } catch (err) {
      console.error('[MI] Failed to load seed displacement benchmarks JSON:', err);
      MI_SEED_DISPLACEMENT_BENCHMARKS = null;
    }
  }

  async function load() {
    if (!years.includes(year)) throw Error('Unknown season');
    const path = 'data/csvs/mi_' + year + '_official.csv?v=' + MI_BUILD;
    const [res] = await Promise.all([
      fetch(path, { cache: 'no-store' }),
      loadTeamBranding(),
      loadSeedDisplacementBenchmarks(),
    ]);
    if (!res.ok) throw Error('Field unavailable');
    const csv = await res.text(),
      result = prepare(csv);
    if (res.headers.get('X-MI-Offline') === '1') {
      result[2].push('Offline copy');
      window.miMonitor?.record('offline_field');
    } else if (navigator.serviceWorker?.controller && window.caches) {
      caches
        .open('mi-cache-' + MI_BUILD)
        .then((cache) => cache.put(path, new Response(csv, { headers: { 'Content-Type': 'text/csv' } })))
        .catch((err) => console.warn('Offline field refresh failed', err));
    }
    return result;
  }
  return { load, prepare, openingRound, years, year, format, rounds, evaluate };
})();
