'use strict';

// Calculation layer shared by the browser and command-line tools.
// One context owns one tournament. Set its season before building the population.
// Team calculations and comparisons never read browser state or render a view.
const MI_BUILD = '72';
let loadedFieldMeta = null;

function miGetCurrentDatasetMeta() {
  return loadedFieldMeta || {key: '', label: '', season: null, filename: ''};
}

function miSelectSeason(season) {
  loadedFieldMeta = Object.freeze({
    season,
    key: 'mi_' + season + '_official',
    filename: 'MadnessIndex_' + season + '_Official.csv',
    label: season + ' Official Tournament Field'
  });
}

// Published CSVs contain literal names and encoded ampersands. The browser
// supplies its complete HTML entity decoder for imported names.
function miDecodeFieldName(value) {
  return String(value ?? '').replaceAll('&amp;', '&');
}

let TEAMS = {};

let FIELD_STATS = {};

let TEAM_LIST = [];

let CURRENT_ROUND = null;

let MI_SEED_DISPLACEMENT_BENCHMARKS = null;

// Prior-season seed benchmarks
function getSeedDisplacementBenchmark(seed, season = miGetCurrentDatasetMeta().season) {
  const history = MI_SEED_DISPLACEMENT_BENCHMARKS;
  if (history?.version !== 2 || history.source_metric !== 'mi_base' ||
      !history.seasons || !Number.isInteger(season)) return null;
  const years = Object.keys(history.seasons).map(Number)
    .filter(year => Number.isInteger(year) && year >= 2011 && year < season)
    .sort((a, b) => a - b);
  if (!years.length) return null;
  const values = [];
  for (const year of years) {
    const group = history.seasons[year]?.[seed];
    // A regional seed may contain a pair in a prior expanded field.
    const max = miTournamentFormat(year).expanded ? 8 : 4;
    if (!Array.isArray(group) || group.length < 4 || group.length > max || !group.every(Number.isFinite)) return null;
    values.push(...group);
  }
  const mean = computeMean(values);
  // Sample SD of earlier teams on this seed line.
  const sd = Math.sqrt(values.reduce((sum, x) => sum + (x - mean) ** 2, 0) / (values.length - 1));
  if (!Number.isFinite(sd) || sd <= 0) return null;
  return {
    years, start_year: years[0], end_year: years[years.length - 1],
    mean, sd, count: values.length, min: Math.min(...values), max: Math.max(...values)
  };
}

function getSeedDisplacementTier(z) {
  if (!Number.isFinite(z)) return 'Unavailable';
  if (z >= 1) return 'Well Above Seed';
  if (z >= 0.25) return 'Above Seed';
  if (z > -0.25) return 'Typical';
  if (z > -1) return 'Below Seed';
  return 'Well Below Seed';
}

function computeSeedDisplacementForTeam(team) {
  if (!team) return null;
  team.seedDisplacement = team.seed_displacement = null;
  const benchmark = getSeedDisplacementBenchmark(team.seed);
  if (!benchmark || !Number.isFinite(team.mi_base)) return null;
  const raw = team.mi_base - benchmark.mean;
  const z = raw / benchmark.sd;
  const fit = {
    ...benchmark, system: 'MI_SEED_DISPLACEMENT_V2', version: 2,
    source_metric: 'mi_base', window_mode: 'prior_seasons',
    seed: Number(team.seed), team_mi_base: team.mi_base,
    displacement_raw: raw, displacement_z: z, tier: getSeedDisplacementTier(z)
  };
  team.seedDisplacement = team.seed_displacement = fit;
  return fit;
}

// Tournament structure and round eligibility
const R64_PAIRINGS = [
  [1, 16], [8, 9],
  [5, 12], [4, 13],
  [6, 11], [3, 14],
  [7, 10], [2, 15],
];

function getSeedPod(seed) {
  const s = Number(seed);
  if ([1, 16, 8, 9].includes(s))  return 'A'; // top-top
  if ([5, 12, 4, 13].includes(s)) return 'B'; // top-bottom
  if ([6, 11, 3, 14].includes(s)) return 'C'; // bottom-top
  if ([7, 10, 2, 15].includes(s)) return 'D'; // bottom-bottom
  return null;
}

function getPodHalf(pod) {
  if (pod === 'A' || pod === 'B') return 'top';
  if (pod === 'C' || pod === 'D') return 'bottom';
  return null;
}

function normalizeBracketRegion(region) {
  const raw = String(region || '').trim().toLowerCase();

  if (raw === 'east') return 'East';
  if (raw === 'west') return 'West';
  if (raw === 'south') return 'South';
  if (raw === 'midwest') return 'Midwest';

  return '';
}

function hasKnownBracketRegion(region) {
  return !!normalizeBracketRegion(region);
}

function areSameBracketRegion(regionA, regionB) {
  const a = normalizeBracketRegion(regionA);
  const b = normalizeBracketRegion(regionB);
  return !!a && !!b && a === b;
}

function areDifferentKnownBracketRegions(regionA, regionB) {
  const a = normalizeBracketRegion(regionA);
  const b = normalizeBracketRegion(regionB);
  return !!a && !!b && a !== b;
}

function isFirstRoundPair(seedA, seedB) {
  const a = Number(seedA);
  const b = Number(seedB);
  return R64_PAIRINGS.some(([x, y]) =>
    (a === x && b === y) || (a === y && b === x)
  );
}

function getIntraRegionRound(seedA, seedB) {
  const a = Number(seedA);
  const b = Number(seedB);

  // Same seed cannot share a region (one slot per seed per region),
  // except special First Four play-ins which are handled elsewhere.
  if (!Number.isFinite(a) || !Number.isFinite(b) || a === b) return null;

  const podA = getSeedPod(a);
  const podB = getSeedPod(b);
  if (!podA || !podB) return null;

  if (isFirstRoundPair(a, b)) return 'R64';

  if (podA === podB) return 'R32';

  const halfA = getPodHalf(podA);
  const halfB = getPodHalf(podB);

  if (halfA && halfB && halfA === halfB) return 'S16';

  // Different halves of the same region
  return 'E8';
}

const ROUND_ORDER = ['Opening', 'R64', 'R32', 'S16', 'E8', 'First4', 'F4', 'Champ'];

function sortRoundsCanonical(rounds) {
  return Array.from(new Set(rounds)).sort((r1, r2) =>
    ROUND_ORDER.indexOf(r1) - ROUND_ORDER.indexOf(r2)
  );
}

function isFirstFourSeedPlayIn(seedA, seedB) {
  const a = Number(seedA);
  const b = Number(seedB);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return false;
  return a === b && (a === 11 || a === 16);
}

function getPossibleRoundsForSeeds(seedA, seedB, regionA = '', regionB = '') {
  const a = Number(seedA);
  const b = Number(seedB);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return [];

  const possible = new Set();

  // In a validated expanded field only the two occupants of one regional
  // slot play in the Opening Round. The historical First Four test is separate.
  const expanded = miTournamentFormat(miGetCurrentDatasetMeta().season).expanded;
  if (expanded && a === b && areSameBracketRegion(regionA, regionB)) return ['Opening'];
  if (!expanded && isFirstFourSeedPlayIn(a, b)) {
    possible.add('First4');
    possible.add('F4');
    possible.add('Champ');
    return sortRoundsCanonical(possible);
  }

  const sameKnownRegion = areSameBracketRegion(regionA, regionB);
  const differentKnownRegions = areDifferentKnownBracketRegions(regionA, regionB);
  const bothRegionsKnown = hasKnownBracketRegion(regionA) && hasKnownBracketRegion(regionB);

  // Region-aware behavior when both sides have valid region metadata
  if (bothRegionsKnown) {
    if (sameKnownRegion) {
      if (a !== b) {
        const intra = getIntraRegionRound(a, b);
        if (intra) possible.add(intra);
      }
      return sortRoundsCanonical(possible);
    }

    if (differentKnownRegions) {
      possible.add('F4');
      possible.add('Champ');
      return sortRoundsCanonical(possible);
    }
  }

  // Fallback: preserve the old seed-only behavior exactly
  if (a !== b) {
    const intra = getIntraRegionRound(a, b);
    if (intra) possible.add(intra);
  }

  // Cross-region possibilities (any pair can be separated across regions)
  possible.add('F4');
  possible.add('Champ');

  return sortRoundsCanonical(possible);
}

function getSeedRoundMeta(seedA, seedB, roundCode, regionA = '', regionB = '') {
  const a = Number(seedA);
  const b = Number(seedB);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null;

  const normRegionA = normalizeBracketRegion(regionA);
  const normRegionB = normalizeBracketRegion(regionB);

  const possible = getPossibleRoundsForSeeds(a, b, normRegionA, normRegionB);
  const isAllowed = possible.includes(roundCode);
  const earliest = possible.length ? possible[0] : null;

  let regionRelationship = 'unknown';
  if (normRegionA && normRegionB) {
    regionRelationship = normRegionA === normRegionB ? 'same' : 'different';
  }

  return {
    seedA: a,
    seedB: b,
    regionA: normRegionA,
    regionB: normRegionB,
    regionRelationship,
    possible,
    isAllowed,
    earliest,
  };
}

// Field statistics and CSV normalization
const METRICS_FOR_Z = [
  'ts', 'efg', 'tempo', 'epr', 'to',
  'threepr', 'threepp', 'pct_pts_3', 'pct_pts_2', 'pct_pts_ft',
  'opp_3pr', 'opp_3pp', 'ftr', 'opp_ftr', 'ft_pct',
  'nb2', 'def_efg', 'blk',
  'spp', 'otpp', 'opp_ast_poss',
  'orb', 'drb', 'scpg',
];

function computeMean(arr) {
  if (!arr.length) return 0;
  return arr.reduce((a, b) => a + b, 0) / arr.length;
}

function computeSD(arr, mean) {
  if (!arr.length) return 0;
  const v = arr.reduce((s, x) => s + Math.pow(x - mean, 2), 0) / arr.length;
  return Math.sqrt(v);
}

function zScore(val, mean, sd) {
  if (val === null || val === undefined || sd === 0) return 0;
  return (val - mean) / sd;
}

function getZ(team, key, inverted = false) {
  const fs = FIELD_STATS[key];
  if (!fs) return 0;
  const v = team[key];
  if (v === null || v === undefined) return 0;
  const val = inverted ? (fs.mean * 2 - v) : v;
  return zScore(val, fs.mean, fs.sd);
}

function getTierLabelFromZ(z) {
  if (z >= 1.00) return 'Elite';
  if (z >= 0.80) return 'Strong';
  if (z >= 0.60) return 'Above Average';
  if (z >= 0.00) return 'Average';
  if (z >= -0.80) return 'Weak';
  return 'Fragile';
}

function parseCSV(text) {
  // Strip BOM if present
  if (text && text.charCodeAt(0) === 0xFEFF) text = text.slice(1);

  const rows = [];
  let cur = '', row = [], inQuotes = false;

  const pushCell = () => {
    // Unwrap quotes, unescape ""
    row.push(cur.replace(/^"(.*)"$/s, '$1').replace(/""/g, '"').trim());
    cur = '';
  };

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (ch === '"') {
      if (inQuotes && text[i + 1] === '"') { cur += '"'; i++; }
      else { inQuotes = !inQuotes; }
    } else if (ch === ',' && !inQuotes) {
      pushCell();
    } else if ((ch === '\n' || ch === '\r') && !inQuotes) {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      pushCell();
      rows.push(row);
      row = [];
    } else {
      cur += ch;
    }
  }
  if (inQuotes) throw Error('Unclosed CSV field.');
  if (cur.length || row.length) { pushCell(); rows.push(row); }

  const headers = (rows.shift() || []).map(h => h.trim());
  return { headers, rows };
}

function _normHeader(h) {
  return String(h || '')
    // normalize common invisible chars + NBSP
    .replace(/[\u00A0\u200B\u200C\u200D\uFEFF]/g, ' ')
    // normalize full-width percent to ASCII percent
    .replace(/％/g, '%')
    .trim()
    .toLowerCase()
    // turn % into a real token separator so "3P%" becomes "3p pct"
    .replace(/%/g, ' pct')
    // normalize punctuation/underscores/slashes to spaces
    .replace(/[.\-_/]/g, ' ')
    // collapse spaces
    .replace(/\s+/g, ' ')
    .trim();
}

const HEADER_MAP = new Map([
  // identity
  ['team',                       'name'],
  ['seed',                       'seed'],
  ['region',                     'region'],

  // core dataset columns still used
  ['true shooting pct',          'ts'],
  ['efg',                        'efg'],
  ['tempo',                      'tempo'],
  ['effective possession ratio', 'epr'],
  ['to pct',                     'to'],

  // defensive eFG
  ['def efg pct',                'def_efg'],

  // distribution
  ['pct of points from 2',       'pct_pts_2'],
  ['pct of points from 3',       'pct_pts_3'],
  ['pct of points from ft',      'pct_pts_ft'],

  // shooting + rates
  ['3p pct',                     'threepp'],
  ['3p rate',                    'threepr'],
  ['ft',                         'ft_pct'],
  ['ftr',                        'ftr'],

  // extras
  ['extra scoring chances game', 'scpg'],
  ['non blocked 2pt pct',        'nb2'],
  ['orb pct',                    'orb'],
  ['drb pct',                    'drb'],
  ['block pct',                  'blk'],
  ['steals per possession',      'spp'],

  // opponent / defensive shooting
  ['opp 3p pct',                 'opp_3pp'],
  ['opp 3p rate',                'opp_3pr'],
  ['opp asst poss',              'opp_ast_poss'],
  ['opp to poss',                'otpp'],
  ['opp fta fga',                'opp_ftr'],

  // résumé
  ['close game win pct',         'close_win_pct'],
  ['win pct',                    'wp'],
  ['win percentage',             'wp'],
  ['strength of schedule',       'sos'],

  // quadrant records
  ['q1w',                        'q1w'],
  ['q1l',                        'q1l'],
  ['q2w',                        'q2w'],
  ['q2l',                        'q2l'],
  ['q3w',                        'q3w'],
  ['q3l',                        'q3l'],
  ['q4w',                        'q4w'],
  ['q4l',                        'q4l'],
]);

function makeHeaderIndex(headers) {
  const index = {};
  const normed = headers.map(_normHeader);

  normed.forEach((h, i) => {
    const key = HEADER_MAP.get(h);
    if (key) index[key] = i;
  });

  // for sanity: team/name MUST exist
  if (index.name == null) index.name = normed.indexOf('team');

  // store for debugging
  index.__raw = headers;
  index.__norm = normed;
  return index;
}

const MI_IDENTITY_V38 = {
  capC: 98,
  capF: 98,
  gammaC: 1.08,
  gammaF: 1.10,
  kF: 0.55,
  kC: 0.90
};

function normalizeRegionValue(value) {
  const raw = String(value || '').trim().toLowerCase();

  if (raw === 'east') return 'East';
  if (raw === 'west') return 'West';
  if (raw === 'south') return 'South';
  if (raw === 'midwest') return 'Midwest';

  return '';
}

function buildTeamsFromCSV(headers, rows, decodeName = miDecodeFieldName) {
  const H = makeHeaderIndex(headers);

  function getNum(row, key) {
    const i = H[key];
    if (i == null || i < 0) return null;
    let v = row[i];
    if (v == null || v === '') return null;
    if (typeof v === 'string') v = v.replace(/,/g,'').trim();
    const n = Number(v);
    return Number.isFinite(n) ? n : null;
  }
  function getStr(row, key) {
    const i = H[key];
    if (i == null || i < 0) return '';
    return String(row[i]).trim();
  }

  TEAMS = {};
  TEAM_LIST = [];

  for (const row of rows) {
    const rawName = getStr(row, 'name');
    const cleanName = decodeName(rawName).trim();
    const region = normalizeRegionValue(getStr(row, 'region'));

    const team = {
      name:   cleanName,
      seed:   getNum(row, 'seed'),
      region: region,

      ts:     getNum(row, 'ts'),
      efg:    getNum(row, 'efg'),
      tempo:  getNum(row, 'tempo'),
      epr:    getNum(row, 'epr'),
      to:     getNum(row, 'to'),
      def_efg:getNum(row, 'def_efg'),

      // distribution
      pct_pts_2:  getNum(row, 'pct_pts_2'),
      pct_pts_3:  getNum(row, 'pct_pts_3'),
      pct_pts_ft: getNum(row, 'pct_pts_ft'),

      // interactions/extras
      threepp:       getNum(row, 'threepp'),
      threepr:       getNum(row, 'threepr'),
      ftr:           getNum(row, 'ftr'),
      scpg:          getNum(row, 'scpg'),
      nb2:           getNum(row, 'nb2'),
      orb:           getNum(row, 'orb'),
      drb:           getNum(row, 'drb'),
      blk:           getNum(row, 'blk'),
      spp:           getNum(row, 'spp'),
      opp_ast_poss:  getNum(row, 'opp_ast_poss'),
      otpp:          getNum(row, 'otpp'),
      opp_ftr:       getNum(row, 'opp_ftr'),
      opp_3pp:       getNum(row, 'opp_3pp'),
      opp_3pr:       getNum(row, 'opp_3pr'),
      ft_pct:        getNum(row, 'ft_pct'),

      // résumé
      close_win_pct: getNum(row, 'close_win_pct'),
      wp:            getNum(row, 'wp'),
      q1w:           getNum(row, 'q1w'),
      q1l:           getNum(row, 'q1l'),
      q2w:           getNum(row, 'q2w'),
      q2l:           getNum(row, 'q2l'),
      q3w:           getNum(row, 'q3w'),
      q3l:           getNum(row, 'q3l'),
      q4w:           getNum(row, 'q4w'),
      q4l:           getNum(row, 'q4l'),
      sos:           getNum(row, 'sos'),
    };

    team.q1g = (team.q1w || 0) + (team.q1l || 0);
    team.q2g = (team.q2w || 0) + (team.q2l || 0);
    team.q3g = (team.q3w || 0) + (team.q3l || 0);
    team.q4g = (team.q4w || 0) + (team.q4l || 0);
    team.total_quad_games = team.q1g + team.q2g + team.q3g + team.q4g;

    if (!team.name) continue; // skip empties

    TEAMS[team.name] = team;
    TEAM_LIST.push(team.name);

    // Optional safety: keep an alias for the raw encoded form if it differs
    const rawKey = String(rawName || "").trim();
    if (rawKey && rawKey !== team.name && !TEAMS[rawKey]){
      // An encoded alias must not give a school two votes in the 76-team field.
      if (miTournamentFormat(miGetCurrentDatasetMeta().season).expanded) {
        Object.defineProperty(TEAMS, rawKey, {value: team, configurable: true});
      } else {
        TEAMS[rawKey] = team;
      }
    }
  }

  computeFieldStats();
  computeAllTeamLayers();
  computeStaticIdentities();

  miEnrichFieldLeaderMetricsForAllTeams();
}

function computeFieldStats() {
  FIELD_STATS = {};

  METRICS_FOR_Z.forEach(key => {
    const vals = Object.values(TEAMS)
      .map(t => t[key])
      .filter(v => v !== null && v !== undefined && !isNaN(v));
    if (!vals.length) return;
    const mean = computeMean(vals);
    const sd = computeSD(vals, mean);
    FIELD_STATS[key] = { mean, sd };
  });
}

// Baseline model, efficiency and breadth
const MI_V2_DEFAULTS = {
  useResumeBaseTrust: true,
  useResumeInteractionTrust: true,
  useResumeConfidenceTrust: true,
};

function getBaselineFieldTeams() {
  return (TEAM_LIST || [])
    .map(name => TEAMS[name])
    .filter(Boolean);
}

function computeBaselineFieldMean(opts = MI_V2_DEFAULTS) {
  const teams = getBaselineFieldTeams();
  if (!teams.length) return 0;

  const rawVals = teams.map(team => {
    if (!Number.isFinite(team.foundation)) {
      computeCoreForTeam(team, opts);
    }

    const rawBase = Number.isFinite(team.foundation) ? team.foundation : 0;

    team.raw_base = rawBase;
    team.raw_base_v2 = rawBase;

    return rawBase;
  }).filter(Number.isFinite);

  if (!rawVals.length) return 0;
  return rawVals.reduce((sum, v) => sum + v, 0) / rawVals.length;
}

const MI_INTERNAL_EFF_WEIGHTS = {
  off: {
    orb: 0.35,
    efg: 0.30,
    to_inv: 0.25,
    ftr: 0.10
  },
  def: {
    def_efg: 0.35,
    drb: 0.30,
    opp_to: 0.25,
    opp_ftr: 0.10
  }
};

function getResumeTierFromIndexV2(R) {
  if (R >= 1.00) return 'Elite';
  if (R >= 0.80) return 'Strong';
  if (R >= 0.60) return 'Above Average';
  if (R >= 0.00) return 'Average';
  if (R > -0.80) return 'Weak';
  return 'Fragile';
}

function getResumeBaseTrustFactorV2(tier) {
  switch (tier) {
    case 'Elite':         return 1.03;
    case 'Strong':        return 1.01;
    case 'Above Average': return 1.00;
    case 'Average':       return 0.98;
    case 'Weak':          return 0.95;
    case 'Fragile':       return 0.92;
    default:              return 1.00;
  }
}

function getResumeInteractionFactorV2(tier) {
  switch (tier) {
    case 'Elite':         return 1.05;
    case 'Strong':        return 1.02;
    case 'Above Average': return 1.00;
    case 'Average':       return 0.97;
    case 'Weak':          return 0.93;
    case 'Fragile':       return 0.88;
    default:              return 1.00;
  }
}

function getResumeConfidenceFactorV2(tier) {
  switch (tier) {
    case 'Elite':         return 1.02;
    case 'Strong':        return 1.01;
    case 'Above Average': return 1.00;
    case 'Average':       return 0.99;
    case 'Weak':          return 0.97;
    case 'Fragile':       return 0.95;
    default:              return 1.00;
  }
}

function computeInternalEfficiencyMetricsForTeam(team) {
  const w = MI_INTERNAL_EFF_WEIGHTS;

  // Offensive drivers
  const zORB   = getZ(team, 'orb', false);
  const zEFG   = getZ(team, 'efg', false);
  const zTOInv = getZ(team, 'to', true);         // inverse turnover rate
  const zFTR   = getZ(team, 'ftr', false);

  // Defensive drivers
  const zDefEFG = getZ(team, 'def_efg', true);   // lower opp eFG allowed = better
  const zDRB    = getZ(team, 'drb', false);
  const zOppTO  = getZ(team, 'otpp', false);     // forced-turnover proxy
  const zOppFTR = getZ(team, 'opp_ftr', true);   // lower opp FTR allowed = better

  const miOffEffBase =
      w.off.orb    * zORB
    + w.off.efg    * zEFG
    + w.off.to_inv * zTOInv
    + w.off.ftr    * zFTR;

  const miDefEffBase =
      w.def.def_efg * zDefEFG
    + w.def.drb     * zDRB
    + w.def.opp_to  * zOppTO
    + w.def.opp_ftr * zOppFTR;

  const miEffMarginBase = miOffEffBase + miDefEffBase;

  const zPack = {
    orb: zORB,
    efg: zEFG,
    to_inv: zTOInv,
    ftr: zFTR,
    def_efg: zDefEFG,
    drb: zDRB,
    opp_to: zOppTO,
    opp_ftr: zOppFTR
  };

  team.internalEffZ = zPack;
  team.internalEffZ_v2 = { ...zPack };

  // direct z convenience fields
  team.z_orb = zORB;
  team.z_efg = zEFG;
  team.z_to_inv = zTOInv;
  team.z_ftr = zFTR;
  team.z_def_efg = zDefEFG;
  team.z_drb = zDRB;
  team.z_opp_to = zOppTO;
  team.z_opp_ftr = zOppFTR;

  // ----------------------------------------------------------
  // Base-only signals
  // ----------------------------------------------------------
  team.mi_off_eff_base = miOffEffBase;
  team.mi_off_eff_base_v2 = miOffEffBase;

  team.mi_def_eff_base = miDefEffBase;
  team.mi_def_eff_base_v2 = miDefEffBase;

  team.mi_eff_margin_base = miEffMarginBase;
  team.mi_eff_margin_base_v2 = miEffMarginBase;

  // ----------------------------------------------------------
  // Compatibility aliases
  // For now these still point to base values until computeCoreForTeam
  // overwrites the adjusted canonical values.
  // ----------------------------------------------------------
  team.mi_off_eff = miOffEffBase;
  team.mi_off_eff_v2 = miOffEffBase;

  team.mi_def_eff = miDefEffBase;
  team.mi_def_eff_v2 = miDefEffBase;

  team.mi_eff_margin = miEffMarginBase;
  team.mi_eff_margin_v2 = miEffMarginBase;

  return {
    miOffEffBase,
    miDefEffBase,
    miEffMarginBase,
    zPack
  };
}

function buildInternalEfficiencyRows(team) {
  const z = team.internalEffZ || {};

  const getFieldSd = (fieldKey) => {
    const sd = FIELD_STATS?.[fieldKey]?.sd;
    return Number.isFinite(sd) ? sd : null;
  };

  const rows = [
    {
      key: 'orb',
      label: 'Offensive Rebounding',
      value: Number.isFinite(z.orb) ? z.orb : 0,
      tier: getTierLabelFromZ(Number.isFinite(z.orb) ? z.orb : 0),
      weight: 0.35,
      points: 0.35 * (Number.isFinite(z.orb) ? z.orb : 0),
      sd: getFieldSd('orb')
    },
    {
      key: 'efg',
      label: 'Effective FG%',
      value: Number.isFinite(z.efg) ? z.efg : 0,
      tier: getTierLabelFromZ(Number.isFinite(z.efg) ? z.efg : 0),
      weight: 0.30,
      points: 0.30 * (Number.isFinite(z.efg) ? z.efg : 0),
      sd: getFieldSd('efg')
    },
    {
      key: 'to_inv',
      label: 'Turnover Avoidance',
      value: Number.isFinite(z.to_inv) ? z.to_inv : 0,
      tier: getTierLabelFromZ(Number.isFinite(z.to_inv) ? z.to_inv : 0),
      weight: 0.25,
      points: 0.25 * (Number.isFinite(z.to_inv) ? z.to_inv : 0),
      sd: getFieldSd('to')
    },
    {
      key: 'ftr',
      label: 'Free Throw Rate',
      value: Number.isFinite(z.ftr) ? z.ftr : 0,
      tier: getTierLabelFromZ(Number.isFinite(z.ftr) ? z.ftr : 0),
      weight: 0.10,
      points: 0.10 * (Number.isFinite(z.ftr) ? z.ftr : 0),
      sd: getFieldSd('ftr')
    },
    {
      key: 'def_efg',
      label: 'Opponent eFG%',
      value: Number.isFinite(z.def_efg) ? z.def_efg : 0,
      tier: getTierLabelFromZ(Number.isFinite(z.def_efg) ? z.def_efg : 0),
      weight: 0.35,
      points: 0.35 * (Number.isFinite(z.def_efg) ? z.def_efg : 0),
      sd: getFieldSd('def_efg')
    },
    {
      key: 'drb',
      label: 'Defensive Rebounding',
      value: Number.isFinite(z.drb) ? z.drb : 0,
      tier: getTierLabelFromZ(Number.isFinite(z.drb) ? z.drb : 0),
      weight: 0.30,
      points: 0.30 * (Number.isFinite(z.drb) ? z.drb : 0),
      sd: getFieldSd('drb')
    },
    {
      key: 'opp_to',
      label: 'Forcing Turnovers',
      value: Number.isFinite(z.opp_to) ? z.opp_to : 0,
      tier: getTierLabelFromZ(Number.isFinite(z.opp_to) ? z.opp_to : 0),
      weight: 0.25,
      points: 0.25 * (Number.isFinite(z.opp_to) ? z.opp_to : 0),
      sd: getFieldSd('otpp')
    },
    {
      key: 'opp_ftr',
      label: 'Free Throw Prevention',
      value: Number.isFinite(z.opp_ftr) ? z.opp_ftr : 0,
      tier: getTierLabelFromZ(Number.isFinite(z.opp_ftr) ? z.opp_ftr : 0),
      weight: 0.10,
      points: 0.10 * (Number.isFinite(z.opp_ftr) ? z.opp_ftr : 0),
      sd: getFieldSd('opp_ftr')
    }
  ];

  return rows;
}

function computeCoreForTeam(team, opts = MI_V2_DEFAULTS) {
  const {
    miOffEffBase,
    miDefEffBase,
    miEffMarginBase
  } = computeInternalEfficiencyMetricsForTeam(team);

  const {
    offBreadth = 0,
    defBreadth = 0,
    totalBreadth = 0,
    offBreadthSD = 0,
    defBreadthSD = 0
  } = computeBreadthForTeam(team) || {};

  const miOffEffAdj = miOffEffBase + offBreadth;
  const miDefEffAdj = miDefEffBase + defBreadth;
  const miEffMargin = miOffEffAdj + miDefEffAdj;

  // ----------------------------------------------------------
  // Canonical adjusted efficiency signals
  // ----------------------------------------------------------
  team.mi_off_eff = miOffEffAdj;
  team.mi_off_eff_v2 = miOffEffAdj;

  team.mi_def_eff = miDefEffAdj;
  team.mi_def_eff_v2 = miDefEffAdj;

  team.mi_eff_margin = miEffMargin;
  team.mi_eff_margin_v2 = miEffMargin;

  team.foundation = miEffMargin;
  team.foundation_v2 = miEffMargin;

  // backward compatibility
  team.mibs = miEffMargin;
  team.mibs_v2 = miEffMargin;

  // explicit adjusted aliases for cleaner rendering/debug
  team.mi_off_eff_adj = miOffEffAdj;
  team.mi_off_eff_adj_v2 = miOffEffAdj;

  team.mi_def_eff_adj = miDefEffAdj;
  team.mi_def_eff_adj_v2 = miDefEffAdj;

  // explicit breadth references
  team.offBreadth = Number.isFinite(offBreadth) ? offBreadth : 0;
  team.offBreadth_v2 = team.offBreadth;

  team.defBreadth = Number.isFinite(defBreadth) ? defBreadth : 0;
  team.defBreadth_v2 = team.defBreadth;

  team.offBreadthSD = Number.isFinite(offBreadthSD) ? offBreadthSD : 0;
  team.offBreadthSD_v2 = team.offBreadthSD;

  team.defBreadthSD = Number.isFinite(defBreadthSD) ? defBreadthSD : 0;
  team.defBreadthSD_v2 = team.defBreadthSD;

  team.breadth = Number.isFinite(totalBreadth) ? totalBreadth : 0;
  team.breadth_v2 = team.breadth;

  team.miOffEffBase = Number.isFinite(miOffEffBase) ? miOffEffBase : 0;
  team.miDefEffBase = Number.isFinite(miDefEffBase) ? miDefEffBase : 0;
  team.miEffMarginBase = Number.isFinite(miEffMarginBase) ? miEffMarginBase : 0;

  team.mi_off_eff_base = team.miOffEffBase;
  team.mi_def_eff_base = team.miDefEffBase;
  team.mi_eff_margin_base = team.miEffMarginBase;

  // Compatibility-only shell
  team.domains = {};
  team.domains_v2 = {};

  // Compact debug/detail rows
  team.coreDomainDetails = [
    {
      key: 'mi_off_eff_base',
      label: 'MI Offensive Efficiency (Base)',
      value: miOffEffBase,
      weight: 1.00,
      points: miOffEffBase
    },
    {
      key: 'off_breadth',
      label: 'Offensive Breadth',
      value: offBreadth,
      weight: 1.00,
      points: offBreadth
    },
    {
      key: 'mi_off_eff',
      label: 'MI Offensive Efficiency',
      value: miOffEffAdj,
      weight: 1.00,
      points: miOffEffAdj
    },
    {
      key: 'mi_def_eff_base',
      label: 'MI Defensive Efficiency (Base)',
      value: miDefEffBase,
      weight: 1.00,
      points: miDefEffBase
    },
    {
      key: 'def_breadth',
      label: 'Defensive Breadth',
      value: defBreadth,
      weight: 1.00,
      points: defBreadth
    },
    {
      key: 'mi_def_eff',
      label: 'MI Defensive Efficiency',
      value: miDefEffAdj,
      weight: 1.00,
      points: miDefEffAdj
    },
    {
      key: 'mi_eff_margin',
      label: 'MI Efficiency Margin',
      value: miEffMargin,
      weight: 1.00,
      points: miEffMargin
    }
  ];
  team.coreDomainDetails_v2 = team.coreDomainDetails.map(row => ({ ...row }));

  // Canonical front-side / table detail rows
  team.coreDetails = buildInternalEfficiencyRows(team);
  team.coreDetails_v2 = team.coreDetails.map(row => ({ ...row }));

  return miEffMargin;
}

function computeBreadthForTeam(team) {
  if (!team.internalEffZ) {
    computeInternalEfficiencyMetricsForTeam(team);
  }

  const z = team.internalEffZ || {};

  const offVals = [
    z.orb,
    z.efg,
    z.to_inv,
    z.ftr
  ].map(v => Number.isFinite(v) ? v : 0);

  const defVals = [
    z.def_efg,
    z.drb,
    z.opp_to,
    z.opp_ftr
  ].map(v => Number.isFinite(v) ? v : 0);

  function calcSD(vals) {
    if (!Array.isArray(vals) || !vals.length) return 0;
    const mean = vals.reduce((sum, v) => sum + v, 0) / vals.length;
    const variance = vals.reduce((sum, v) => sum + Math.pow(v - mean, 2), 0) / vals.length;
    return Math.sqrt(variance);
  }

  const offBreadthSD = calcSD(offVals);
  const defBreadthSD = calcSD(defVals);

  const offBreadth = miClamp(-0.05, 0.15 - 0.20 * offBreadthSD, 0.15);
  const defBreadth = miClamp(-0.05, 0.15 - 0.20 * defBreadthSD, 0.15);

  const totalBreadth = offBreadth + defBreadth;

  // ----------------------------------------------------------
  // Canonical split breadth fields
  // ----------------------------------------------------------
  team.offBreadthSD = offBreadthSD;
  team.offBreadthSD_v2 = offBreadthSD;

  team.defBreadthSD = defBreadthSD;
  team.defBreadthSD_v2 = defBreadthSD;

  team.offBreadth = offBreadth;
  team.offBreadth_v2 = offBreadth;

  team.defBreadth = defBreadth;
  team.defBreadth_v2 = defBreadth;

  // ----------------------------------------------------------
  // Compatibility aggregate fields
  // ----------------------------------------------------------
  team.breadth = totalBreadth;
  team.breadth_v2 = totalBreadth;

  // breadthSD no longer has one canonical meaning, but keep a
  // compatibility value for older surfaces that still reference it
  team.breadthSD = offBreadthSD + defBreadthSD;
  team.breadthSD_v2 = team.breadthSD;

  // ----------------------------------------------------------
  // Compatibility-only hit counts
  // ----------------------------------------------------------
  const offSupportive = offVals.filter(v => v > 0).length;
  const defSupportive = defVals.filter(v => v > 0).length;
  const supportive = offSupportive + defSupportive;

  team.offBreadthHits = offSupportive;
  team.defBreadthHits = defSupportive;

  team.breadthHits = supportive;
  team.breadthHits_v2 = supportive;

  team.breadthDomainHits = {
    positiveDrivers: supportive,
    negativeDrivers: 8 - supportive,
    offensivePositiveDrivers: offSupportive,
    defensivePositiveDrivers: defSupportive
  };
  team.breadthDomainHits_v2 = { ...team.breadthDomainHits };

  team.breadthEffHits = supportive;
  team.breadthShootHits = 0;
  team.breadthPossHits = supportive;
  team.breadthTotalHits = supportive;

  return {
    offBreadth,
    defBreadth,
    totalBreadth,
    offBreadthSD,
    defBreadthSD
  };
}

// Résumé context and trust
let RESUME_CONTEXT_STATS_V2 = null;

function _safeNum(v, fallback = 0) {
  return Number.isFinite(v) ? v : fallback;
}

function _safeDiv(a, b, fallback = 0) {
  return (Number.isFinite(a) && Number.isFinite(b) && b !== 0) ? (a / b) : fallback;
}

function _mean(values) {
  const arr = values.filter(Number.isFinite);
  if (!arr.length) return 0;
  return arr.reduce((s, v) => s + v, 0) / arr.length;
}

function _sd(values, mean = null) {
  const arr = values.filter(Number.isFinite);
  if (arr.length < 2) return 0;
  const m = (mean == null) ? _mean(arr) : mean;
  const variance = arr.reduce((s, v) => s + Math.pow(v - m, 2), 0) / arr.length;
  return Math.sqrt(variance);
}

function _zFromStats(value, stats) {
  if (!Number.isFinite(value) || !stats) return 0;
  const sd = stats.sd || 0;
  if (!Number.isFinite(sd) || sd <= 1e-9) return 0;
  return (value - stats.mean) / sd;
}

function _makeStats(values) {
  const mean = _mean(values);
  const sd = _sd(values, mean);
  return { mean, sd };
}

function _stabilizedWinRate(w, l, priorMean, priorWeight = 4) {
  const W = _safeNum(w, 0);
  const L = _safeNum(l, 0);
  const G = W + L;
  return (W + priorMean * priorWeight) / (G + priorWeight);
}

function prepareResumeContextStatsV2() {
  const teams = (TEAM_LIST || [])
    .map(name => TEAMS[name])
    .filter(Boolean);

  if (!teams.length) {
    RESUME_CONTEXT_STATS_V2 = null;
    return;
  }

  // --------------------------------------------------------
  // 1) field prior means for stabilized Q1 / Q2 conversion
  // --------------------------------------------------------
  let totalQ1W = 0, totalQ1G = 0;
  let totalQ2W = 0, totalQ2G = 0;

  for (const team of teams) {
    const q1w = _safeNum(team.q1w, 0);
    const q1l = _safeNum(team.q1l, 0);
    const q2w = _safeNum(team.q2w, 0);
    const q2l = _safeNum(team.q2l, 0);

    totalQ1W += q1w;
    totalQ1G += (q1w + q1l);

    totalQ2W += q2w;
    totalQ2G += (q2w + q2l);
  }

  const q1PriorMean = _safeDiv(totalQ1W, totalQ1G, 0.5);
  const q2PriorMean = _safeDiv(totalQ2W, totalQ2G, 0.5);
  const priorWeight = 4;

  // --------------------------------------------------------
  // 2) build raw component values for every team
  // --------------------------------------------------------
  const qwcVals = [];
  const qwvAdjVals = [];
  const blrVals = [];
  const oppShareVals = [];
  const wpVals = [];
  const sosVals = [];

  for (const team of teams) {
    const q1w = _safeNum(team.q1w, 0);
    const q1l = _safeNum(team.q1l, 0);
    const q2w = _safeNum(team.q2w, 0);
    const q2l = _safeNum(team.q2l, 0);
    const q3w = _safeNum(team.q3w, 0);
    const q3l = _safeNum(team.q3l, 0);
    const q4w = _safeNum(team.q4w, 0);
    const q4l = _safeNum(team.q4l, 0);

    const q1g = q1w + q1l;
    const q2g = q2w + q2l;
    const q3g = q3w + q3l;
    const q4g = q4w + q4l;
    const totalGames = Math.max(1, q1g + q2g + q3g + q4g);

    const q1Stable = _stabilizedWinRate(q1w, q1l, q1PriorMean, priorWeight);
    const q2Stable = _stabilizedWinRate(q2w, q2l, q2PriorMean, priorWeight);

    const qwc = 0.65 * q1Stable + 0.35 * q2Stable;
    const qwvRaw = (1.00 * q1w) + (0.60 * q2w);
    const qwvAdj = Math.log1p(Math.max(0, qwvRaw));
    const blr = -(0.45 * q3l + 1.00 * q4l);
    const oppShare = ((1.00 * q1g) + (0.60 * q2g)) / totalGames;

    team._resumeV2Parts = {
      q1w, q1l, q2w, q2l, q3w, q3l, q4w, q4l,
      q1g, q2g, q3g, q4g, totalGames,
      q1Stable, q2Stable,
      qwc,
      qwvRaw,
      qwvAdj,
      blr,
      oppShare,
      wp: _safeNum(team.wp, 0),
      sos: _safeNum(team.sos, 0),
    };

    qwcVals.push(qwc);
    qwvAdjVals.push(qwvAdj);
    blrVals.push(blr);
    oppShareVals.push(oppShare);
    wpVals.push(_safeNum(team.wp, 0));
    sosVals.push(_safeNum(team.sos, 0));
  }

  const qwcStats = _makeStats(qwcVals);
  const qwvAdjStats = _makeStats(qwvAdjVals);
  const blrStats = _makeStats(blrVals);
  const oppShareStats = _makeStats(oppShareVals);
  const wpStats = _makeStats(wpVals);
  const sosStats = _makeStats(sosVals);

  // --------------------------------------------------------
  // 3) build composite raw résumé score for every team
  // --------------------------------------------------------
  const rawVals = [];

  for (const team of teams) {
    const p = team._resumeV2Parts || {};

    const zQwc      = _zFromStats(p.qwc, qwcStats);
    const zQwvAdj   = _zFromStats(p.qwvAdj, qwvAdjStats);
    const zBlr      = _zFromStats(p.blr, blrStats);
    const zOppShare = _zFromStats(p.oppShare, oppShareStats);
    const zWp       = _zFromStats(p.wp, wpStats);
    const zSos      = _zFromStats(p.sos, sosStats);

    // SOS is a rank (1 is toughest). Preserve raw zSos for the breakdown.
    const scheduleHardness = 0.65 * (-zSos) + 0.35 * zOppShare;

    const raw =
      0.30 * zQwc +
      0.20 * zQwvAdj +
      0.25 * zBlr +
      0.15 * scheduleHardness +
      0.10 * zWp;

    p.zQwc = zQwc;
    p.zQwvAdj = zQwvAdj;
    p.zBlr = zBlr;
    p.zOppShare = zOppShare;
    p.zWp = zWp;
    p.zSos = zSos;
    p.scheduleHardness = scheduleHardness;
    p.raw = raw;

    rawVals.push(raw);
  }

  const rawStats = _makeStats(rawVals);

  RESUME_CONTEXT_STATS_V2 = {
    priorWeight,
    q1PriorMean,
    q2PriorMean,
    qwcStats,
    qwvAdjStats,
    blrStats,
    oppShareStats,
    wpStats,
    sosStats,
    rawStats,
  };
}

function computeResumeContextForTeam(team, opts = MI_V2_DEFAULTS) {
  const S = RESUME_CONTEXT_STATS_V2;

  if (!S || !team?._resumeV2Parts) {
    throw Error('Prepare the full quadrant field before scoring a résumé.');
  }

  const p = team._resumeV2Parts;
  const R = _zFromStats(p.raw, S.rawStats);
  const tier = getResumeTierFromIndexV2(R);

  const baseTrust = opts.useResumeBaseTrust ? getResumeBaseTrustFactorV2(tier) : 1.00;
  const intTrust  = opts.useResumeInteractionTrust ? getResumeInteractionFactorV2(tier) : 1.00;
  const confTrust = opts.useResumeConfidenceTrust ? getResumeConfidenceFactorV2(tier) : 1.00;

  team.resumeIndex = R;
  team.resumeTier = tier;
  team.resumeRTier = tier;

  team.resumeBaseTrust = baseTrust;
  team.resumeIntTrust = intTrust;
  team.resumeConfidenceTrust = confTrust;

  // keep this for backwards compatibility / UI debug
  team.resumeR = R;

  team.resumeIndex_v2 = R;
  team.resumeTier_v2 = tier;
  team.resumeBaseTrust_v2 = baseTrust;
  team.resumeIntTrust_v2 = intTrust;
  team.resumeConfidenceTrust_v2 = confTrust;

  team.resumeBreakdown = {
    system: 'quadrant',
    q1Stable: p.q1Stable,
    q2Stable: p.q2Stable,
    qwc: p.qwc,
    qwvRaw: p.qwvRaw,
    qwvAdj: p.qwvAdj,
    blr: p.blr,
    oppShare: p.oppShare,
    zQwc: p.zQwc,
    zQwvAdj: p.zQwvAdj,
    zBlr: p.zBlr,
    zOppShare: p.zOppShare,
    zWp: p.zWp,
    zSos: p.zSos,
    scheduleHardness: p.scheduleHardness,
    raw: p.raw,
    finalResumeIndex: R,
  };

  team.resumeBreakdown_v2 = { ...team.resumeBreakdown };
  team.resumeSystem = 'quadrant';
}

// Five matchup diagnostics
const INTERACTION_CHANNEL_META = {
  turnover_pressure: {
    tier: 'high',
    weight: 1.00,
    gain: 1.00,
    penalty: 0.85
  },

  perimeter_variance_pressure: {
    tier: 'high',
    weight: 0.95,
    gain: 1.00,
    penalty: 0.80
  },

  rim_access_pressure: {
    tier: 'medium',
    weight: 0.75,
    gain: 0.90,
    penalty: 0.72
  },

  foul_pressure: {
    tier: 'low',
    weight: 0.50,
    gain: 0.72,
    penalty: 0.55
  },

  rebounding_pressure: {
    tier: 'low',
    weight: 0.50,
    gain: 0.68,
    penalty: 0.52
  }
};

function softGapScore(edge, slope = 1.35, cap = 1.0) {
  const x = Number(edge) || 0;
  // Apply the sign after compression so swapped edges are exact opposites.
  const y = Math.sign(x) * (2 / (1 + Math.exp(-slope * Math.abs(x))) - 1);
  return Math.max(-cap, Math.min(cap, y * cap));
}

function interactionGate(absBaselineDiff, mid = 1.75, slope = 1.40, floor = 0.20) {
  const x = Number(absBaselineDiff) || 0;
  const logistic = 1 / (1 + Math.exp(slope * (x - mid)));
  return floor + (1 - floor) * logistic;
}

function interactionDisplayStrength(absVal) {
  if (absVal >= 0.45) return 'high';
  if (absVal >= 0.20) return 'medium';
  if (absVal > 0.00) return 'low';
  return 'none';
}

function resolveInteractionChannel({
  key,
  label,
  a_on_b,
  b_on_a,
  importance,
  gate
}) {
  const meta = INTERACTION_CHANNEL_META[key] || {
    tier: 'medium',
    weight: Number(importance) || 1.00,
    gain: 1.00,
    penalty: 1.00
  };

  const raw_edge = a_on_b - b_on_a;
  const soft_edge = softGapScore(raw_edge);

  const weight = Number(meta.weight) || 1.00;
  const gain = Number(meta.gain) || 1.00;
  const penalty = Number(meta.penalty) || 1.00;

  const contribution = soft_edge * weight * gate;
  // The side with the edge receives the gain. Its opponent takes the penalty.
  const aAdj = contribution * (contribution >= 0 ? gain : penalty);
  const bAdj = -contribution * (contribution >= 0 ? penalty : gain);

  return {
    key,
    label,
    tier: meta.tier || 'medium',
    a_on_b,
    b_on_a,
    raw_edge,
    soft_edge,
    importance: weight,
    weight,
    gain,
    penalty,
    gate,
    contribution,
    aAdj,
    bAdj,
    edge:
      contribution > 0 ? 'FAVORS A' :
      contribution < 0 ? 'FAVORS B' :
      'EVEN',
    winner:
      contribution > 0 ? 'A' :
      contribution < 0 ? 'B' :
      null,
    display_strength: interactionDisplayStrength(Math.max(Math.abs(aAdj), Math.abs(bAdj)))
  };
}

function computeTurnoverPressure(a, b, gate) {
  const forceA =
    0.55 * getZ(a, 'otpp') +
    0.25 * getZ(a, 'spp') +
    0.20 * getZ(a, 'opp_ast_poss', true);

  const vulnB =
    0.75 * getZ(b, 'to') +
    0.25 * getZ(b, 'opp_ast_poss');

  const forceB =
    0.55 * getZ(b, 'otpp') +
    0.25 * getZ(b, 'spp') +
    0.20 * getZ(b, 'opp_ast_poss', true);

  const vulnA =
    0.75 * getZ(a, 'to') +
    0.25 * getZ(a, 'opp_ast_poss');

  const a_on_b = 0.60 * forceA + 0.40 * vulnB;
  const b_on_a = 0.60 * forceB + 0.40 * vulnA;

  return resolveInteractionChannel({
    key: 'turnover_pressure',
    label: 'Turnover Pressure',
    a_on_b,
    b_on_a,
    importance: INTERACTION_CHANNEL_META.turnover_pressure,
    gate
  });
}

function computeReboundingPressure(a, b, gate) {
  const a_on_b =
    0.70 * getZ(a, 'orb') -
    0.30 * getZ(b, 'drb');

  const b_on_a =
    0.70 * getZ(b, 'orb') -
    0.30 * getZ(a, 'drb');

  return resolveInteractionChannel({
    key: 'rebounding_pressure',
    label: 'Rebounding Pressure',
    a_on_b,
    b_on_a,
    importance: INTERACTION_CHANNEL_META.rebounding_pressure,
    gate
  });
}

function computeFoulPressure(a, b, gate) {
  const drawA =
    0.85 * getZ(a, 'ftr') +
    0.15 * getZ(a, 'pct_pts_ft');

  // More opponent free throws allowed increases the attacking team's edge.
  const vulnB = getZ(b, 'opp_ftr');

  const drawB =
    0.85 * getZ(b, 'ftr') +
    0.15 * getZ(b, 'pct_pts_ft');

  const vulnA = getZ(a, 'opp_ftr');

  const a_on_b = 0.60 * drawA + 0.40 * vulnB;
  const b_on_a = 0.60 * drawB + 0.40 * vulnA;

  return resolveInteractionChannel({
    key: 'foul_pressure',
    label: 'Foul Pressure',
    a_on_b,
    b_on_a,
    importance: INTERACTION_CHANNEL_META.foul_pressure,
    gate
  });
}

function computeRimAccessPressure(a, b, gate) {
  const accessA =
    0.65 * getZ(a, 'nb2') +
    0.20 * getZ(a, 'pct_pts_2') +
    0.15 * getZ(a, 'efg');

  const rimDefB =
    0.70 * getZ(b, 'blk') +
    0.30 * getZ(b, 'def_efg', true);

  const accessB =
    0.65 * getZ(b, 'nb2') +
    0.20 * getZ(b, 'pct_pts_2') +
    0.15 * getZ(b, 'efg');

  const rimDefA =
    0.70 * getZ(a, 'blk') +
    0.30 * getZ(a, 'def_efg', true);

  const a_on_b = accessA - rimDefB;
  const b_on_a = accessB - rimDefA;

  return resolveInteractionChannel({
    key: 'rim_access_pressure',
    label: 'Rim Access Pressure',
    a_on_b,
    b_on_a,
    importance: INTERACTION_CHANNEL_META.rim_access_pressure,
    gate
  });
}

function computePerimeterVariancePressure(a, b, gate) {
  const varianceA =
    0.60 * getZ(a, 'threepr') +
    0.40 * getZ(a, 'pct_pts_3');

  const resistB =
    0.80 * getZ(b, 'opp_3pr', true) +
    0.20 * getZ(b, 'opp_3pp', true);

  const varianceB =
    0.60 * getZ(b, 'threepr') +
    0.40 * getZ(b, 'pct_pts_3');

  const resistA =
    0.80 * getZ(a, 'opp_3pr', true) +
    0.20 * getZ(a, 'opp_3pp', true);

  const a_on_b = varianceA - resistB;
  const b_on_a = varianceB - resistA;

  return resolveInteractionChannel({
    key: 'perimeter_variance_pressure',
    label: 'Perimeter Variance Pressure',
    a_on_b,
    b_on_a,
    importance: INTERACTION_CHANNEL_META.perimeter_variance_pressure,
    gate
  });
}

function computeInteractions(a, b) {
  const baseA =
    Number(a?.mi_base ?? a?.mibs ?? a?.miBase ?? a?.base ?? 0) || 0;
  const baseB =
    Number(b?.mi_base ?? b?.mibs ?? b?.miBase ?? b?.base ?? 0) || 0;

  const absBaselineDiff = Math.abs(baseA - baseB);
  const gate = interactionGate(absBaselineDiff);

  const channels = {
    turnover_pressure: computeTurnoverPressure(a, b, gate),
    rebounding_pressure: computeReboundingPressure(a, b, gate),
    foul_pressure: computeFoulPressure(a, b, gate),
    rim_access_pressure: computeRimAccessPressure(a, b, gate),
    perimeter_variance_pressure: computePerimeterVariancePressure(a, b, gate)
  };

  const totalA = Object.values(channels).reduce((sum, ch) => sum + (ch.aAdj || 0), 0);
  const totalB = Object.values(channels).reduce((sum, ch) => sum + (ch.bAdj || 0), 0);

  const breakdown = {};
  Object.values(channels).forEach(ch => {
    breakdown[ch.key] = ch;
  });

  return {
    a: totalA,
    b: totalB,
    gate,
    absBaselineDiff,
    channels,
    breakdown
  };
}

// Team profiles and field-wide calculations
function computeProfileMarks(team) {
  const marks = [];

  // 1. Offensive Rigidity
  const s2 = team.pct_pts_2 || 0;
  const s3 = team.pct_pts_3 || 0;
  const sft = team.pct_pts_ft || 0;
  const primaryShare = Math.max(s2, s3, sft);
  const primary = (primaryShare === s2) ? '2P' : (primaryShare === s3 ? '3P' : 'FT');

  let planBZs = [];
  if (primaryShare >= 0.50) {
    if (primary === '2P') {
      planBZs.push(getZ(team, 'threepp'));
      planBZs.push(getZ(team, 'ft_pct'));
    } else if (primary === '3P') {
      planBZs.push(getZ(team, 'nb2'));
      planBZs.push(getZ(team, 'ft_pct'));
    } else {
      planBZs.push(getZ(team, 'nb2'));
      planBZs.push(getZ(team, 'threepp'));
    }
    const planB = (planBZs[0] + planBZs[1]) / 2;
    if (primaryShare >= 0.55 && planB <= -0.50) {
      marks.push('Offensive Rigidity — Severe');
    } else if (planB <= -0.25) {
      marks.push('Offensive Rigidity — Moderate');
    }
  }

  // 2. Unstable Perimeter Profile
  if (team.threepr != null && team.threepp != null) {
    const vol = team.threepr;
    const acc = team.threepp;
    // Compare decimal cutoffs without losing exact 0.06 or 0.10 to subtraction noise.
    const gap = Number(Math.abs(vol - acc).toFixed(12));
    if (vol >= 0.40) {
      if (gap >= 0.10) marks.push('Unstable Perimeter — Severe');
      else if (gap >= 0.06) marks.push('Unstable Perimeter — Moderate');
    }
  }

  // 3. Cold Arc Team
  if (FIELD_STATS.threepp && team.threepp != null) {
    const z = getZ(team, 'threepp');
    if (z < -0.67) marks.push('Cold Arc Team — Severe');
    else if (z < 0 && z >= -0.67) marks.push('Cold Arc Team — Moderate');
  }

  // 4. Undisciplined Defense
  if (FIELD_STATS.spp && FIELD_STATS.otpp && FIELD_STATS.opp_ftr && team.spp != null && team.otpp != null && team.opp_ftr != null) {
    const pressure = getZ(team, 'spp') + getZ(team, 'otpp');
    const discipline = -getZ(team, 'opp_ftr'); // higher OppFTR = worse discipline
    const disorder = pressure - discipline;
    if (disorder >= 1.00) marks.push('Undisciplined Defense — Severe');
    else if (disorder >= 0.50) marks.push('Undisciplined Defense — Moderate');
  }

  // 5. Soft Interior
  if (FIELD_STATS.def_efg && FIELD_STATS.blk && team.def_efg != null && team.blk != null) {
    const resistance = (-getZ(team, 'def_efg') + getZ(team, 'blk')) / 2;
    if (resistance < -0.75) marks.push('Soft Interior — Severe');
    else if (resistance < -0.25) marks.push('Soft Interior — Moderate');
  }

  // 6. Perimeter Leakage
  if (FIELD_STATS.opp_3pr && FIELD_STATS.opp_3pp && team.opp_3pr != null && team.opp_3pp != null) {
    const exposure = getZ(team, 'opp_3pr') + getZ(team, 'opp_3pp');
    if (exposure >= 1.00) marks.push('Perimeter Leakage — Severe');
    else if (exposure >= 0.50) marks.push('Perimeter Leakage — Moderate');
  }

  // 7. Tempo Strain
  if (FIELD_STATS.tempo && FIELD_STATS.epr && FIELD_STATS.to &&
      team.tempo != null && team.epr != null && team.to != null) {

    const zTempo = getZ(team, 'tempo');
    const zEPR   = getZ(team, 'epr');
    const zInvTO = getZ(team, 'to', true);

    const tempoExtremity = Math.abs(zTempo);
    if (tempoExtremity < 0.80) {
      // no mark
    } else {
      const si = (zEPR + zInvTO) / 2;
      const vulnerability = Math.max(0, -si);

      const tempoStrain = tempoExtremity * vulnerability;

      if (tempoExtremity >= 1.20 &&
          vulnerability >= 0.75 &&
          tempoStrain   >= 0.90) {
        marks.push('Tempo Strain — Severe');
      } else if (tempoExtremity >= 0.80 &&
                 vulnerability >= 0.40 &&
                 tempoStrain   >= 0.40) {
        marks.push('Tempo Strain — Moderate');
      }
    }
  }

  // Use the same severity-first order on the badge strip and its explanation.
  team.profileMarks = marks.sort((a, b) =>
    Number(b.endsWith('Severe')) - Number(a.endsWith('Severe')) || a.localeCompare(b));
}

function computeAllTeamLayers(opts = MI_V2_DEFAULTS) {
  const teams = Object.values(TEAMS || {});

  prepareResumeContextStatsV2();

  // PASS 1: résumé trust + raw baseline pieces
  teams.forEach(team => {
    if (team.opp_ast_poss == null && team.oapp != null) {
      team.opp_ast_poss = team.oapp;
    }

    computeResumeContextForTeam(team, opts);
    computeCoreForTeam(team, opts);

    team.raw_base = Number.isFinite(team.foundation) ? team.foundation : 0;
    team.raw_base_v2 = team.raw_base;

    if (typeof computeProfileMarks === 'function') {
      computeProfileMarks(team);
    }
  });

  // PASS 2: field mean + final baseline
  const fieldMean = computeBaselineFieldMean(opts);

  teams.forEach(team => {
    computeMIBase(team, opts, fieldMean);
  });

  // Field Leaders only:
  // dataset-level team volatility, available immediately after CSV load.
  if (typeof computeAllTeamVolatilityProfiles === 'function') {
    computeAllTeamVolatilityProfiles();
  }
}

function getCoreFractions(team) {
  // Count the eight oriented trait z-scores, never subtotals or breadth bonuses.
  const rows = Array.isArray(team.coreDetails) ? team.coreDetails : [];

  if (!rows.length) {
    return {
      fStrong: 0,
      fWeak: 0,
      strongCount: 0,
      weakCount: 0
    };
  }

  let strongCount = 0;
  let weakCount = 0;
  let total = 0;

  rows.forEach(row => {
    const val = row?.value;
    if (typeof val !== 'number' || !Number.isFinite(val)) return;

    total++;

    if (val >= 0.80) strongCount++;
    else if (val < 0.50) weakCount++;
  });

  if (!total) {
    return {
      fStrong: 0,
      fWeak: 0,
      strongCount: 0,
      weakCount: 0
    };
  }

  return {
    fStrong: strongCount / total,
    fWeak: weakCount / total,
    strongCount,
    weakCount
  };
}

function computeStaticIdentities() {
  const teams = miGetCanonicalDatasetTeams();
  const n = teams.length;
  if (!n) return;

  // 1) Make sure baseline + résumé trust are populated
  const needsResumeRefresh = teams.some(team =>
    typeof team.resumeBaseTrust !== 'number' || !Number.isFinite(team.resumeBaseTrust)
  );

  if (needsResumeRefresh) {
    prepareResumeContextStatsV2();
    teams.forEach(team => computeResumeContextForTeam(team));
  }

  teams.forEach(team => {
    if (typeof team.mi_base !== 'number' || !Number.isFinite(team.mi_base)) {
      computeMIBase(team);
    }
  });

  // 2) Performance percentile via rank-percentile of MI_base
  const sorted = teams
    .slice()
    .sort((a, b) => ((a.mi_base || 0) - (b.mi_base || 0)));

  const perfMap = new Map();
  // Equal baselines share a midrank regardless of CSV row order.
  for (let i = 0; i < n;) {
    let end = i + 1;
    while (end < n && sorted[end].mi_base === sorted[i].mi_base) end++;
    const percentile = (i + end) / (2 * n);
    while (i < end) perfMap.set(sorted[i++].name, percentile);
  }

  let cisRawMax = 0;
  let fasRawMax = 0;

  teams.forEach(team => {
    const s = Number(team.seed);

    if (!Number.isFinite(s)) {
      team.performancePercentile = 0.5;

      team.coreStrongCount = 0;
      team.coreWeakCount = 0;
      team.coreStrongFrac = 0;
      team.coreWeakFrac = 0;

      team.cis_raw = 0;
      team.fas_raw = 0;
      return;
    }

    const P = perfMap.get(team.name) ?? 0.5;
    team.performancePercentile = P;

    const Sf = (17 - s) / 16;
    const Su = (s - 1) / 16;

    const delta = P - Sf;
    const deltaPlus = Math.max(0, delta);
    const APrime = 1 - Math.abs(delta);

    const { fStrong, fWeak, strongCount, weakCount } = getCoreFractions(team);
    team.coreStrongCount = strongCount;
    team.coreWeakCount = weakCount;
    team.coreStrongFrac = fStrong;
    team.coreWeakFrac = fWeak;

    const bCoreCIS = Math.max(0, fStrong - 0.5 * fWeak);
    const bCoreFAS = fStrong * (1 - fWeak);

    const baseTrust = (
      typeof team.resumeBaseTrust === 'number' &&
      Number.isFinite(team.resumeBaseTrust)
    ) ? team.resumeBaseTrust : 1.00;

    const Rplus = Math.max(0, Math.min(1, 0.5 + ((baseTrust - 1.00) / 0.4)));

    const xCIS =
      0.60 * deltaPlus +
      0.25 * bCoreCIS +
      0.15 * Rplus;

    const xFAS =
      0.50 * APrime +
      0.30 * bCoreFAS +
      0.20 * Rplus;

    const cisRaw = Su * xCIS;
    const fasRaw = Sf * xFAS;

    team.cis_raw = cisRaw;
    team.fas_raw = fasRaw;

    if (cisRaw > cisRawMax) cisRawMax = cisRaw;
    if (fasRaw > fasRawMax) fasRawMax = fasRaw;
  });

  const EPS = 1e-6;

  teams.forEach(team => {
    const cisRaw = Number.isFinite(team.cis_raw) ? team.cis_raw : 0;
    const fasRaw = Number.isFinite(team.fas_raw) ? team.fas_raw : 0;

    const cis = (cisRawMax > EPS && cisRaw > 0)
      ? (cisRaw / cisRawMax) * 100
      : 0;

    const fas = (fasRawMax > EPS && fasRaw > 0)
      ? (fasRaw / fasRawMax) * 100
      : 0;

    team.cisStatic_raw = cis;
    team.fasStatic_raw = fas;

    team.cisStatic = miDampenBaselineScore(cis, MI_IDENTITY_V38.capC, MI_IDENTITY_V38.gammaC);
    team.fasStatic = miDampenBaselineScore(fas, MI_IDENTITY_V38.capF, MI_IDENTITY_V38.gammaF);
  });
}

function computeMIBase(team, opts = MI_V2_DEFAULTS, fieldMeanOverride = null) {
  const foundation = Number.isFinite(team.foundation)
    ? team.foundation
    : computeCoreForTeam(team, opts);

  const rawBase = Number.isFinite(foundation) ? foundation : 0;

  team.raw_base = rawBase;
  team.raw_base_v2 = rawBase;

  const baseTrust = opts.useResumeBaseTrust
    ? (Number.isFinite(team.resumeBaseTrust) ? team.resumeBaseTrust : 1.00)
    : 1.00;

  const fieldMean = Number.isFinite(fieldMeanOverride)
    ? fieldMeanOverride
    : computeBaselineFieldMean(opts);

  const miBase =
    (baseTrust * rawBase) +
    ((1 - baseTrust) * fieldMean);

  team.baseTrustApplied = baseTrust;
  team.baseTrustApplied_v2 = baseTrust;

  team.field_mean_base = fieldMean;
  team.field_mean_base_v2 = fieldMean;

  // retired as canonical math, but kept as compatibility mirror
  team.scaled_base = rawBase;
  team.scaled_base_v2 = rawBase;

  team.base = miBase;
  team.mi_base = miBase;
  team.mi_base_v2 = miBase;

  return miBase;
}

function getResumeInteractionFactor(team) {
  if (typeof team.resumeIntTrust === 'number') return team.resumeIntTrust;
  const tier = team.resumeTier || team.resumeRTier || 'Average';
  return getResumeInteractionFactorV2(tier);
}

// Scoring terms and win probability
const MI_SCORE_WEIGHTS = Object.freeze({
  seed: 0.3505685639858073,
  baseline: 0.20946347345061975,
  resume: 0.3128080424890043
});

function miScoringTerms(team, opts = MI_V2_DEFAULTS) {
  const base = team.mi_base ?? computeMIBase(team, opts);
  const baseline = MI_SCORE_WEIGHTS.baseline * base;
  const seed = -MI_SCORE_WEIGHTS.seed * (team.seed / 5);
  const resume = MI_SCORE_WEIGHTS.resume * team.resumeIndex;
  return { baseline, seed, resume, total: baseline + seed + resume };
}

function miWinProbabilities(delta) {
  // Use the same magnitude in either order, even at rounding boundaries.
  const lower = miSigmoid(-Math.abs(delta));
  return {
    probabilityA: delta < 0 ? lower : 1 - lower,
    probabilityB: delta > 0 ? lower : 1 - lower
  };
}

function computeFinalMI(team, interactionAdj, opts = MI_V2_DEFAULTS) {
  team.mi_scoring = miScoringTerms(team, opts);
  const mi_matchup = team.mi_scoring.total;

  // Preserve all five diagnostic edges and their existing résumé scaling.
  const intRaw = (typeof interactionAdj === 'number') ? interactionAdj : 0;

  const rFactor = opts.useResumeInteractionTrust
    ? (typeof team.resumeIntTrust === 'number' ? team.resumeIntTrust : getResumeInteractionFactor(team))
    : 1.00;

  const intAdj = intRaw * rFactor;

  team.mi_matchup = mi_matchup;
  team.mi_matchup_v2 = mi_matchup;

  team.mi_int_raw = intRaw;
  team.mi_int_raw_v2 = intRaw;

  team.mi_int = intAdj;
  team.mi_int_v2 = intAdj;

  team.mi_int_rFact = rFactor;
  team.mi_int_rFact_v2 = rFactor;

  return mi_matchup;
}

// Volatility
function miSigmoid(x, k = 1.0) {
  const n = Number(x);
  if (!Number.isFinite(n)) return 0.5;
  return 1 / (1 + Math.exp(-k * n));
}

function miSafeZ(team, key, inverted = false) {
  return getZ(team, key, inverted) || 0;
}

function miAvg(a, b) {
  return (a + b) / 2;
}

function miAbsGap(a, b) {
  return Math.abs(a - b);
}

function computeThreePointPercentageModifier(a, b) {
  const avg_z_3pp = miAvg(
    miSafeZ(a, 'threepp'),
    miSafeZ(b, 'threepp')
  );

  const avg_z_3pr = miAvg(
    miSafeZ(a, 'threepr'),
    miSafeZ(b, 'threepr')
  );

  return avg_z_3pp * Math.max(0, avg_z_3pr);
}

function computeTempoVolRaw(a, b) {
  const zTempoA = miSafeZ(a, 'tempo');
  const zTempoB = miSafeZ(b, 'tempo');

  const avg_z_tempo = miAvg(zTempoA, zTempoB);
  const abs_z_tempo_gap = miAbsGap(zTempoA, zTempoB);

  return 0.55 * avg_z_tempo + 0.45 * abs_z_tempo_gap;
}

function computeEPRVolRaw(a, b) {
  const zEPRA = miSafeZ(a, 'epr');
  const zEPRB = miSafeZ(b, 'epr');

  const avg_z_epr = miAvg(zEPRA, zEPRB);
  const inverse_avg_z_epr = -avg_z_epr;
  const abs_z_epr_gap = miAbsGap(zEPRA, zEPRB);

  return 0.60 * inverse_avg_z_epr + 0.40 * abs_z_epr_gap;
}

function computeSCPGVolRaw(a, b) {
  const zSCPGA = miSafeZ(a, 'scpg');
  const zSCPGB = miSafeZ(b, 'scpg');

  const avg_z_scpg = miAvg(zSCPGA, zSCPGB);
  const abs_z_scpg_gap = miAbsGap(zSCPGA, zSCPGB);

  return 0.60 * avg_z_scpg + 0.40 * abs_z_scpg_gap;
}

function computeThreePointVolRaw(a, b) {
  const z3PRA = miSafeZ(a, 'threepr');
  const z3PRB = miSafeZ(b, 'threepr');

  const zPct3A = miSafeZ(a, 'pct_pts_3');
  const zPct3B = miSafeZ(b, 'pct_pts_3');

  const avg_z_3pr = miAvg(z3PRA, z3PRB);
  const avg_z_pct_pts_3 = miAvg(zPct3A, zPct3B);
  const abs_z_3pr_gap = miAbsGap(z3PRA, z3PRB);

  const three_point_percentage_modifier =
    computeThreePointPercentageModifier(a, b);

  return (
    0.45 * avg_z_3pr +
    0.35 * avg_z_pct_pts_3 +
    0.15 * abs_z_3pr_gap +
    0.05 * three_point_percentage_modifier
  );
}

function getVolatilityTier(score100) {
  const s = Number(score100) || 1;
  if (s >= 85) return 'Extreme';
  if (s >= 70) return 'High';
  if (s >= 50) return 'Moderate';
  if (s >= 30) return 'Low';
  return 'Stable';
}

function miDriverSide(delta, threshold = 0.18) {
  const d = Number(delta) || 0;
  if (Math.abs(d) < threshold) return 'balanced';
  return d > 0 ? 'A' : 'B';
}

function miDriverLabel(side, aName, bName) {
  if (side === 'A') return `${aName} ▲`;
  if (side === 'B') return `${bName} ▲`;
  return 'Balanced';
}

function miShortDriverLabel(side) {
  if (side === 'A') return '▲ A';
  if (side === 'B') return '▲ B';
  return '=';
}

function computeVolatilityOwnership(a, b) {
  const zTempoA = miSafeZ(a, 'tempo');
  const zTempoB = miSafeZ(b, 'tempo');

  const z3PRA = miSafeZ(a, 'threepr');
  const z3PRB = miSafeZ(b, 'threepr');
  const zPct3A = miSafeZ(a, 'pct_pts_3');
  const zPct3B = miSafeZ(b, 'pct_pts_3');

  const zEPRA = miSafeZ(a, 'epr');
  const zEPRB = miSafeZ(b, 'epr');

  const zSCPGA = miSafeZ(a, 'scpg');
  const zSCPGB = miSafeZ(b, 'scpg');

  const tempoDelta = zTempoA - zTempoB;
  const threeDelta = (0.60 * (z3PRA - z3PRB)) + (0.40 * (zPct3A - zPct3B));
  const eprDelta = zEPRA - zEPRB;
  const scpgDelta = zSCPGA - zSCPGB;

  const tempoSide = miDriverSide(tempoDelta, 0.15);
  const threeSide = miDriverSide(threeDelta, 0.15);
  const eprSide = miDriverSide(eprDelta, 0.15);
  const scpgSide = miDriverSide(scpgDelta, 0.15);

  return {
    tempo: {
      delta: tempoDelta,
      side: tempoSide,
      short: miShortDriverLabel(tempoSide),
      label: miDriverLabel(tempoSide, a.name, b.name)
    },
    threePoint: {
      delta: threeDelta,
      side: threeSide,
      short: miShortDriverLabel(threeSide),
      label: miDriverLabel(threeSide, a.name, b.name)
    },
    epr: {
      delta: eprDelta,
      side: eprSide,
      short: miShortDriverLabel(eprSide),
      label: miDriverLabel(eprSide, a.name, b.name)
    },
    scpg: {
      delta: scpgDelta,
      side: scpgSide,
      short: miShortDriverLabel(scpgSide),
      label: miDriverLabel(scpgSide, a.name, b.name)
    }
  };
}

function computeChaosProfile(a, b, ownership) {
  let aChaosPoints = 0;
  let bChaosPoints = 0;

  if (ownership.tempo.side === 'A') aChaosPoints += 1.0;
  if (ownership.tempo.side === 'B') bChaosPoints += 1.0;

  if (ownership.threePoint.side === 'A') aChaosPoints += 1.2;
  if (ownership.threePoint.side === 'B') bChaosPoints += 1.2;

  if (ownership.epr.side === 'A') aChaosPoints += 0.8;
  if (ownership.epr.side === 'B') bChaosPoints += 0.8;

  if (ownership.scpg.side === 'A') aChaosPoints += 1.0;
  if (ownership.scpg.side === 'B') bChaosPoints += 1.0;

  const diff = aChaosPoints - bChaosPoints;

  let beneficiary = 'balanced';
  if (diff > 0.35) beneficiary = 'A';
  else if (diff < -0.35) beneficiary = 'B';

  const thresholdBase = 54;
  const thresholdShift = Math.min(10, Math.abs(diff) * 4.5);
  const threshold = beneficiary === 'balanced'
    ? 50
    : Math.round(thresholdBase - thresholdShift);

  return {
    beneficiary,
    thresholdScore: miClamp(threshold, 18, 82),
    aChaosPoints,
    bChaosPoints,
    liveSide:
      beneficiary === 'A' ? (a.name || 'Team A')
      : beneficiary === 'B' ? (b.name || 'Team B')
      : 'Neither side'
  };
}

function computeMatchupVolatility(a, b, opts = {}) {
  const k = Number.isFinite(opts.k) ? opts.k : 1.0;

  const tempoRaw = computeTempoVolRaw(a, b);
  const eprRaw = computeEPRVolRaw(a, b);
  const scpgRaw = computeSCPGVolRaw(a, b);
  const threeRaw = computeThreePointVolRaw(a, b);

  const tempoVol = miSigmoid(tempoRaw, k);
  const eprVol = miSigmoid(eprRaw, k);
  const scpgVol = miSigmoid(scpgRaw, k);
  const threeVol = miSigmoid(threeRaw, k);

  // Style readings remain available on the scorecard. Only normalized
  // Bernoulli variance determines outcome uncertainty, before rounding.
  const { probabilityA, probabilityB } = opts.probabilities ??
    miWinProbabilities(miScoringTerms(a).total - miScoringTerms(b).total);
  const volatility01 = 4 * probabilityA * probabilityB;
  const volatility100 = Math.round(1 + 99 * volatility01);

  const ownership = computeVolatilityOwnership(a, b);
  const chaosProfile = computeChaosProfile(a, b, ownership);

  return {
    score01: volatility01,
    score100: volatility100,
    tier: getVolatilityTier(volatility100),

    quarters: {
      tempo: {
        raw: tempoRaw,
        norm: tempoVol,
        ownership: ownership.tempo
      },
      threePoint: {
        raw: threeRaw,
        norm: threeVol,
        modifier: computeThreePointPercentageModifier(a, b),
        ownership: ownership.threePoint
      },
      epr: {
        raw: eprRaw,
        norm: eprVol,
        ownership: ownership.epr
      },
      scpg: {
        raw: scpgRaw,
        norm: scpgVol,
        ownership: ownership.scpg
      }
    },

    chaos: chaosProfile,

    drivers: {
      avg_z_tempo: miAvg(miSafeZ(a, 'tempo'), miSafeZ(b, 'tempo')),
      abs_z_tempo_gap: miAbsGap(miSafeZ(a, 'tempo'), miSafeZ(b, 'tempo')),

      avg_z_3pr: miAvg(miSafeZ(a, 'threepr'), miSafeZ(b, 'threepr')),
      avg_z_pct_pts_3: miAvg(miSafeZ(a, 'pct_pts_3'), miSafeZ(b, 'pct_pts_3')),
      abs_z_3pr_gap: miAbsGap(miSafeZ(a, 'threepr'), miSafeZ(b, 'threepr')),

      avg_z_epr: miAvg(miSafeZ(a, 'epr'), miSafeZ(b, 'epr')),
      inverse_avg_z_epr: -miAvg(miSafeZ(a, 'epr'), miSafeZ(b, 'epr')),
      abs_z_epr_gap: miAbsGap(miSafeZ(a, 'epr'), miSafeZ(b, 'epr')),

      avg_z_scpg: miAvg(miSafeZ(a, 'scpg'), miSafeZ(b, 'scpg')),
      abs_z_scpg_gap: miAbsGap(miSafeZ(a, 'scpg'), miSafeZ(b, 'scpg'))
    }
  };
}

// Team volatility and field leaders
function miClampTeamVol(value, min, max) {
  const n = Number(value);
  if (!Number.isFinite(n)) return min;
  return Math.max(min, Math.min(max, n));
}

function computeTeamThreePointPercentageModifier(team) {
  const z3PP = miSafeZ(team, 'threepp');
  const z3PR = miSafeZ(team, 'threepr');

  // Use the same style modifier as the matchup’s three-point diagnostic.
  // 3P% only matters when 3P volume is already elevated.
  const modifier = z3PP * Math.max(0, z3PR);

  // Keep accuracy as a small flavor modifier, not a quality takeover.
  return miClampTeamVol(modifier, -0.35, 0.35);
}

function computeTeamTempoVolRaw(team) {
  const zTempo = miSafeZ(team, 'tempo');

  // Mirrors matchup formula's avg_z_tempo term.
  // Opponent gap term is omitted because this is single-team.
  return 0.55 * zTempo;
}

function computeTeamEPRVolRaw(team) {
  const zEPR = miSafeZ(team, 'epr');
  const inverseZEPR = -zEPR;

  // Mirrors matchup formula's inverse_avg_z_epr term.
  // Opponent gap term is omitted because this is single-team.
  return 0.60 * inverseZEPR;
}

function computeTeamSCPGVolRaw(team) {
  const zSCPG = miSafeZ(team, 'scpg');

  // Mirrors matchup formula's avg_z_scpg term.
  // Opponent gap term is omitted because this is single-team.
  return 0.60 * zSCPG;
}

function computeTeamThreePointVolRaw(team) {
  const z3PR = miSafeZ(team, 'threepr');
  const zPctPts3 = miSafeZ(team, 'pct_pts_3');

  const threePointPercentageModifier =
    computeTeamThreePointPercentageModifier(team);

  // Mirrors matchup formula:
  // 0.45 avg_z_3pr
  // 0.35 avg_z_pct_pts_3
  // 0.15 abs_z_3pr_gap omitted because no opponent exists
  // 0.05 3P% modifier retained
  return (
    0.45 * z3PR +
    0.35 * zPctPts3 +
    0.05 * threePointPercentageModifier
  );
}

function getTeamVolatilityPrimaryDriver(quarters) {
  if (!quarters) return null;

  const rows = [
    { key: 'tempo', label: 'Tempo', value: quarters.tempo?.norm },
    { key: 'threePoint', label: 'Three-point reliance', value: quarters.threePoint?.norm },
    { key: 'epr', label: 'Possession Stability', value: quarters.epr?.norm },
    { key: 'scpg', label: 'Extra Chances', value: quarters.scpg?.norm }
  ].filter(row => Number.isFinite(row.value));

  if (!rows.length) return null;

  rows.sort((a, b) => b.value - a.value);
  return rows[0];
}

function computeTeamVolatilityProfile(team, opts = {}) {
  const k = Number.isFinite(opts.k) ? opts.k : 1.0;

  if (!team) {
    return {
      raw: 0,
      score01: 0.5,
      score100: 51,
      tier: getVolatilityTier(51),
      quarters: {
        tempo: { raw: 0, norm: 0.5 },
        threePoint: { raw: 0, norm: 0.5, modifier: 0 },
        epr: { raw: 0, norm: 0.5 },
        scpg: { raw: 0, norm: 0.5 }
      },
      drivers: {}
    };
  }

  const tempoRaw = computeTeamTempoVolRaw(team);
  const threeRaw = computeTeamThreePointVolRaw(team);
  const eprRaw = computeTeamEPRVolRaw(team);
  const scpgRaw = computeTeamSCPGVolRaw(team);

  const tempoVol = miSigmoid(tempoRaw, k);
  const threeVol = miSigmoid(threeRaw, k);
  const eprVol = miSigmoid(eprRaw, k);
  const scpgVol = miSigmoid(scpgRaw, k);

  const volatility01 =
    0.25 * tempoVol +
    0.25 * threeVol +
    0.25 * eprVol +
    0.25 * scpgVol;

  const volatility100 = Math.round(1 + 99 * volatility01);

  const quarters = {
    tempo: {
      raw: tempoRaw,
      norm: tempoVol
    },
    threePoint: {
      raw: threeRaw,
      norm: threeVol,
      modifier: computeTeamThreePointPercentageModifier(team)
    },
    epr: {
      raw: eprRaw,
      norm: eprVol
    },
    scpg: {
      raw: scpgRaw,
      norm: scpgVol
    }
  };

  const primaryDriver = getTeamVolatilityPrimaryDriver(quarters);

  return {
    raw: volatility01,
    score01: volatility01,
    score100: volatility100,
    tier: getVolatilityTier(volatility100),

    quarters,

    drivers: {
      z_tempo: miSafeZ(team, 'tempo'),

      z_3pr: miSafeZ(team, 'threepr'),
      z_pct_pts_3: miSafeZ(team, 'pct_pts_3'),
      z_3pp: miSafeZ(team, 'threepp'),

      z_epr: miSafeZ(team, 'epr'),
      inverse_z_epr: -miSafeZ(team, 'epr'),

      z_scpg: miSafeZ(team, 'scpg'),

      primaryDriver
    }
  };
}

function computeAllTeamVolatilityProfiles(opts = {}) {
  Object.values(TEAMS || {}).forEach(team => {
    const result = computeTeamVolatilityProfile(team, opts);

    // Canonical internal name for Field Leaders.
    team.teamVolatility = result;
  });
}

function miGetCanonicalDatasetTeams() {
  const seen = new Set();

  return (TEAM_LIST || [])
    .map(name => TEAMS?.[name])
    .filter(team => {
      if (!team || !team.name) return false;

      // Protect against duplicate object references from encoded-name aliases.
      if (seen.has(team.name)) return false;
      seen.add(team.name);

      return true;
    });
}

function computeSeedDisplacementForAllTeams() {
  const teams = miGetCanonicalDatasetTeams();

  let computed = 0;
  let unavailable = 0;

  teams.forEach(team => {
    if (!team) return;

    const result =
      typeof computeSeedDisplacementForTeam === 'function'
        ? computeSeedDisplacementForTeam(team)
        : null;

    if (result && Number.isFinite(Number(result.displacement_z))) {
      computed += 1;
    } else {
      unavailable += 1;

      // Keep the fields explicit so later render logic can safely test them.
      team.seedDisplacement = null;
      team.seed_displacement = null;
    }
  });

  return {
    total: teams.length,
    computed,
    unavailable
  };
}

function computeTeamVolatilityProfilesForFieldLeaders() {
  const teams = miGetCanonicalDatasetTeams();

  let computed = 0;
  let unavailable = 0;

  teams.forEach(team => {
    if (!team) return;

    if (typeof computeTeamVolatilityProfile !== 'function') {
      team.teamVolatility = null;
      unavailable += 1;
      return;
    }

    const result = computeTeamVolatilityProfile(team);

    if (result && Number.isFinite(Number(result.score100))) {
      team.teamVolatility = result;
      computed += 1;
    } else {
      team.teamVolatility = null;
      unavailable += 1;
    }
  });

  return {
    total: teams.length,
    computed,
    unavailable
  };
}

function miEnrichFieldLeaderMetricsForAllTeams() {
  const teams = miGetCanonicalDatasetTeams();

  if (!teams.length) {
    return {
      total: 0,
      volatility: { total: 0, computed: 0, unavailable: 0 },
      seedFit: { total: 0, computed: 0, unavailable: 0 }
    };
  }

  // Team-level, matchup-independent volatility.
  // Consumed only by the Field Leaders "Style Volatility" tile.
  const volatilitySummary = computeTeamVolatilityProfilesForFieldLeaders();

  // Seed Fit / seed displacement.
  // Depends on team.mi_base, so this must run after computeAllTeamLayers().
  const seedFitSummary = computeSeedDisplacementForAllTeams();

  const summary = {
    total: teams.length,
    volatility: volatilitySummary,
    seedFit: seedFitSummary
  };

  return summary;
}

// Matchup evaluation
function miEvaluatePair(a, b, activeRound, opts = MI_V2_DEFAULTS, roleMode = 'auto') {
  const baseA = a.mi_base;
  const baseB = b.mi_base;
  const fieldMean = a.field_mean_base;
  const seedDisplacementA = computeSeedDisplacementForTeam(a);
  const seedDisplacementB = computeSeedDisplacementForTeam(b);

  const interactions = computeInteractions(a, b);

  const seedMeta = getSeedRoundMeta(
    a.seed,
    b.seed,
    activeRound,
    a.region,
    b.region
  );

  const miA_raw = computeFinalMI(a, interactions.a, opts);
  const miB_raw = computeFinalMI(b, interactions.b, opts);

  const intA = a.mi_int;
  const intB = b.mi_int;

  const base_diff = baseA - baseB;
  const int_diff  = intA - intB;

  const final_delta = miA_raw - miB_raw;
  const probabilities = miWinProbabilities(final_delta);
  const scoring = { a: a.mi_scoring, b: b.mi_scoring, ...probabilities };
  const volatility = computeMatchupVolatility(a, b, { probabilities });

  const activeRoleMode = roleMode || 'auto';
  const roleAssignment = resolveIdentityContext(a, b, activeRound);
  const winnerSide = miWinnerSide(final_delta);

  return {
    predicted: winnerSide === 'a' ? a.name : winnerSide === 'b' ? b.name : 'Push',
    a,
    b,
    baseA,
    baseB,
    interactions,
    scoring,
    volatility,
    miA_raw,
    miB_raw,
    intA,
    intB,
    base_diff,
    int_diff,
    final_delta,

    seedDisplacementA,
    seedDisplacementB,
    seed_displacement: {
      a: seedDisplacementA,
      b: seedDisplacementB,
      diff_raw: seedDisplacementA && seedDisplacementB
        ? seedDisplacementA.displacement_raw - seedDisplacementB.displacement_raw : null,
      diff_z: seedDisplacementA && seedDisplacementB
        ? seedDisplacementA.displacement_z - seedDisplacementB.displacement_z : null
    },

    // Canonical Snap metrics source of truth
    snapMetrics: Object.freeze({
      teamA: Object.freeze({
        name: a.name,
        seed: a.seed,
        baselineMiRaw: baseA,
        matchupMiRaw: miA_raw
      }),
      teamB: Object.freeze({
        name: b.name,
        seed: b.seed,
        baselineMiRaw: baseB,
        matchupMiRaw: miB_raw
      }),
      delta: Object.freeze({
        raw: final_delta,
        absRaw: Math.abs(final_delta)
      })
    }),

    roleMode: activeRoleMode,
    round: activeRound,
    roundCode: activeRound,
    activeRound,
    seedMeta,
    roles: roleAssignment,
    v2: {
      fieldMean,

      // Final baseline values
      baseA,
      baseB,
      rawBaseA: Number.isFinite(a.raw_base) ? a.raw_base : a.foundation,
      rawBaseB: Number.isFinite(b.raw_base) ? b.raw_base : b.foundation,

      // Canonical adjusted foundation
      foundationA: a.foundation,
      foundationB: b.foundation,

      // Resume trust
      resumeA: a.resumeBaseTrust,
      resumeB: b.resumeBaseTrust,

      // Base efficiency signals
      miOffEffBaseA: a.mi_off_eff_base,
      miOffEffBaseB: b.mi_off_eff_base,
      miDefEffBaseA: a.mi_def_eff_base,
      miDefEffBaseB: b.mi_def_eff_base,
      miEffMarginBaseA: a.mi_eff_margin_base,
      miEffMarginBaseB: b.mi_eff_margin_base,

      // Split breadth adjustments
      offBreadthA: a.offBreadth,
      offBreadthB: b.offBreadth,
      defBreadthA: a.defBreadth,
      defBreadthB: b.defBreadth,

      offBreadthSDA: a.offBreadthSD,
      offBreadthSDB: b.offBreadthSD,
      defBreadthSDA: a.defBreadthSD,
      defBreadthSDB: b.defBreadthSD,

      // Adjusted efficiency signals
      miOffEffA: a.mi_off_eff,
      miOffEffB: b.mi_off_eff,
      miDefEffA: a.mi_def_eff,
      miDefEffB: b.mi_def_eff,
      miEffMarginA: a.mi_eff_margin,
      miEffMarginB: b.mi_eff_margin,

      // Compatibility-only aggregate breadth mirrors
      breadthA: a.breadth,
      breadthB: b.breadth,
      breadthSDA: a.breadthSD,
      breadthSDB: b.breadthSD
    }
  };
}

// Round-specific identity
function miClamp01(x) {
  if (!Number.isFinite(x)) return 0;
  return Math.max(0, Math.min(1, x));
}

function miClamp(x, lo, hi) {
  if (!Number.isFinite(x)) return lo;
  return Math.max(lo, Math.min(hi, x));
}

function miSmoothstep01(t) {
  t = miClamp01(t);
  return t * t * (3 - 2 * t);
}

function miNormalizeRoundCode(roundCode) {
  const r = String(roundCode || CURRENT_ROUND || 'R64').trim();

  if (r === 'CH' || r === 'CHAMP' || r === 'CHAMPIONSHIP' || r === 'C') return 'Champ';
  if (r === 'FIRST4' || r === 'FIRST FOUR' || r === 'FIRST_FOUR' || r === 'FF') return 'First4';

  return r;
}

function miWinsToDate(roundCode) {
  const r = miNormalizeRoundCode(roundCode);
  switch (r) {
    case 'Opening':
    case 'First4': return 0; // treat like pre-R64 for stage weighting
    case 'R64':    return 0;
    case 'R32':    return 1;
    case 'S16':    return 2;
    case 'E8':     return 3;
    case 'F4':     return 4;
    case 'Champ':  return 5;
    default:       return 0;
  }
}

function miStageScalar(roundCode) {
  const X = miWinsToDate(roundCode);
  const t = X / 5;               // 0..1 across whole tournament
  return miSmoothstep01(t);      // smooth, bounded, deterministic
}

function miDampenBaselineScore(raw, cap, gamma) {
  const x = miClamp(raw, 0, 100) / 100;
  const y = Math.pow(x, gamma);
  return miClamp(cap * y, 0, 100);
}

function miOpponentAuthorityFromSeed(seedOpp) {
  const s = Number(seedOpp);
  if (!Number.isFinite(s)) return 0.5;
  const t = (Math.min(Math.max(s, 1), 16) - 1) / 15;  // 0..1
  return 1 - t;                                       // 1-seed => ~1, 16 => ~0
}

function miDisplacementFromSeed(seed) {
  const s = Number(seed);
  if (!Number.isFinite(s)) return 0;
  // D = clamp((seed - 4)/12)
  return miClamp01((s - 4) / 12);
}

function miGetCanonicalMode(roundCode, seedA, seedB) {
  const r = miNormalizeRoundCode(roundCode);
  const a = Number(seedA), b = Number(seedB);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return 'neutral_mirror';
  if (a === b) return r === 'F4' || r === 'Champ' ? 'chalk_mirror' : 'neutral_mirror';

  const lo = Math.min(a, b);
  const hi = Math.max(a, b);
  const pair = `${lo}-${hi}`;

  const isDoubleDouble = (lo >= 11 && hi >= 11);

  if (r === 'First4') {
    return 'neutral_mirror';
  }

  if (r === 'R64') {
    if (pair === '7-10' || pair === '8-9') return 'neutral_mirror';
    return 'standard';
  }

  if (r === 'R32') {
    if (pair === '4-5') return 'chalk_mirror';
    if (isDoubleDouble) return 'neutral_mirror';
    return 'standard';
  }

  if (r === 'S16') {
    if (pair === '2-3') return 'chalk_mirror';
    if (pair === '6-7') return 'chaos_mirror';
    if (pair === '7-11') return 'chaos_mirror';
    if (isDoubleDouble) return 'chaos_mirror';
    return 'standard';
  }

  if (r === 'E8') {
    if (pair === '1-2' || pair === '3-4') return 'chalk_mirror';
    return 'standard';
  }

  return 'standard';
}

function miComputeLFI(team, opponent, roundCode) {
  const base = (typeof team.fasStatic === 'number') ? team.fasStatic : 0;
  const stage = miStageScalar(roundCode);
  const oppAuth = miOpponentAuthorityFromSeed(opponent?.seed);

  // EF = 0.85 + 0.15 * OppAuth
  const EF = 0.85 + 0.15 * oppAuth;

  // GF = clamp01(kF * stage * EF)
  const GF = miClamp01(MI_IDENTITY_V38.kF * stage * EF);

  // LFI = base + (100 - base) * GF
  return miClamp(base + (100 - base) * GF, 0, 100);
}

function miComputeLCI(team, opponent, roundCode) {
  const base = (typeof team.cisStatic === 'number') ? team.cisStatic : 0;
  const stage = miStageScalar(roundCode);
  const oppAuth = miOpponentAuthorityFromSeed(opponent?.seed);
  const D = miDisplacementFromSeed(team?.seed);

  // EC = D * (0.6 + 0.4 * OppAuth)
  const EC = D * (0.6 + 0.4 * oppAuth);

  // GC = clamp01(kC * stage * EC)
  const GC = miClamp01(MI_IDENTITY_V38.kC * stage * EC);

  // LCI = base + (100 - base) * GC
  return miClamp(base + (100 - base) * GC, 0, 100);
}

function resolveIdentityContext(teamA, teamB, roundCode) {
  const r = miNormalizeRoundCode(roundCode);
  const seedA = Number(teamA?.seed);
  const seedB = Number(teamB?.seed);

  const mode = miGetCanonicalMode(r, seedA, seedB);

  const X = miWinsToDate(r);
  const isLegitPhase = (X >= 2); // S16+

  // Baselines (already dampened in computeStaticIdentities)
  const cisA = (typeof teamA?.cisStatic === 'number') ? teamA.cisStatic : 0;
  const fasA = (typeof teamA?.fasStatic === 'number') ? teamA.fasStatic : 0;
  const cisB = (typeof teamB?.cisStatic === 'number') ? teamB.cisStatic : 0;
  const fasB = (typeof teamB?.fasStatic === 'number') ? teamB.fasStatic : 0;

  // Helper to pick live vs baseline for a role
  const getFavValue = (t, o) => isLegitPhase ? miComputeLFI(t, o, r) : ((typeof t?.fasStatic === 'number') ? t.fasStatic : 0);
  const getCinValue = (t, o) => isLegitPhase ? miComputeLCI(t, o, r) : ((typeof t?.cisStatic === 'number') ? t.cisStatic : 0);

  // Mirrors first
  if (mode === 'neutral_mirror') {
    return {
      mode,
      roleA: 'none', roleB: 'none',
      metricA: 'CIS', metricB: 'CIS',
      valueA: cisA, valueB: cisB
    };
  }

  if (mode === 'chalk_mirror') {
    // Pre-S16: FAS/FAS; S16+: LFI/LFI
    const metric = isLegitPhase ? 'LFI' : 'FAS';
    return {
      mode,
      roleA: 'none', roleB: 'none',
      metricA: metric, metricB: metric,
      valueA: isLegitPhase ? miComputeLFI(teamA, teamB, r) : fasA,
      valueB: isLegitPhase ? miComputeLFI(teamB, teamA, r) : fasB
    };
  }

  if (mode === 'chaos_mirror') {
    // Pre-S16: CIS/CIS; S16+: LCI/LCI
    const metric = isLegitPhase ? 'LCI' : 'CIS';
    return {
      mode,
      roleA: 'none', roleB: 'none',
      metricA: metric, metricB: metric,
      valueA: isLegitPhase ? miComputeLCI(teamA, teamB, r) : cisA,
      valueB: isLegitPhase ? miComputeLCI(teamB, teamA, r) : cisB
    };
  }

  // Standard: better seed is Favorite; worse seed is Cinderella
  // (ties should be rare; if equal, treat as chalk mirror by later-round rules)
  const aIsFav = (Number.isFinite(seedA) && Number.isFinite(seedB)) ? (seedA < seedB) : true;

  return {
    mode: 'standard',
    roleA: aIsFav ? 'favorite' : 'cinderella',
    roleB: aIsFav ? 'cinderella' : 'favorite',
    metricA: aIsFav ? (isLegitPhase ? 'LFI' : 'FAS') : (isLegitPhase ? 'LCI' : 'CIS'),
    metricB: aIsFav ? (isLegitPhase ? 'LCI' : 'CIS') : (isLegitPhase ? 'LFI' : 'FAS'),
    valueA: aIsFav ? getFavValue(teamA, teamB) : getCinValue(teamA, teamB),
    valueB: aIsFav ? getCinValue(teamB, teamA) : getFavValue(teamB, teamA)
  };
}

function miWinnerSide(delta) {
  return delta > 0 ? 'a' : delta < 0 ? 'b' : null;
}

// Official field validation
const MI_EXPANDED_BRACKETS = Object.freeze({
});

function miTournamentFormat(season) {
  const expanded = Number(season) >= 2027;
  return expanded ? { expanded, teamCount: 76, openingGames: 12 }
                  : { expanded, teamCount: 64, openingGames: 0 };
}

function openingRoundBids(slots, {regions, automatic = [], atLarge = []}) {
  if (typeof regions !== 'string' || [...regions].sort().join('') !== 'EMSW') {
    throw Error('Invalid regional semifinal order.');
  }
  const bids = new Map();
  for (const [label, keys] of [['automatic', automatic], ['at-large', atLarge]]) {
    if (!Array.isArray(keys) || keys.length > 6) {
      throw Error('Expected a list of up to six ' + label + ' Opening Round slots.');
    }
    for (const key of keys) {
      if (slots.get(key)?.length !== 2) throw Error('Bid label must refer to a paired regional seed.');
      if (bids.has(key)) throw Error('Duplicate Opening Round bid label for ' + key + '.');
      bids.set(key, label);
    }
  }
  return bids;
}

function validateOfficialField(headers, rows, season = miGetCurrentDatasetMeta().season, bracket = MI_EXPANDED_BRACKETS[season], decodeName = miDecodeFieldName) {
  const format = miTournamentFormat(season);
  const keys = headers.map(h => HEADER_MAP.get(_normHeader(h))).filter(Boolean);
  const required = new Set(HEADER_MAP.values());
  if (keys.length !== new Set(keys).size) throw Error('Duplicate field columns.');
  const absent = [...required].filter(k => !keys.includes(k));
  if (absent.length) throw Error('Missing column ' + absent[0] + '.');

  const field = rows.filter(row => row.some(cell => cell.trim()));
  if (field.length !== format.teamCount) {
    throw Error('Expected ' + format.teamCount + ' teams, received ' + field.length + '.');
  }
  const index = makeHeaderIndex(headers);
  const names = new Set();
  const slots = new Map();
  const warnings = [];
  const unbounded = new Set(['seed','ts','tempo','epr','scpg','sos','ftr','opp_ftr']);
  for (const row of field) {
    if (row.length !== headers.length) throw Error('Unexpected column count.');
    const name = decodeName(row[index.name]).trim();
    const id = name.toLowerCase();
    if (!name || names.has(id) || id === '__proto__') throw Error('Missing or duplicate team name.');
    names.add(id);
    const region = normalizeRegionValue(row[index.region]);
    const seed = Number(row[index.seed]);
    const slot = region[0] + seed;
    const occupants = slots.get(slot) || [];
    if (!region || !Number.isInteger(seed) || seed < 1 || seed > 16 ||
        occupants.length >= (format.expanded ? 2 : 1)) {
      throw Error('Invalid or duplicate regional seed for ' + name + '.');
    }
    occupants.push(name);
    slots.set(slot, occupants);
    let games = 0;
    for (const key of required) {
      if (key === 'name' || key === 'region') continue;
      const raw = row[index[key]];
      const value = Number(raw);
      const quadrant = /^q[1-4][wl]$/.test(key);
      if (!raw.trim() || !Number.isFinite(value) || (quadrant && !Number.isInteger(value)) ||
          (key !== 'scpg' && value < 0) || (key === 'sos' && value < 1) ||
          (!quadrant && !unbounded.has(key) && value > 1)) {
        throw Error('Invalid ' + key + ' for ' + name + '.');
      }
      if (quadrant) games += value;
      // Free throws per field goal attempt is a ratio. Flag outliers without changing them.
      if ((key === 'ftr' || key === 'opp_ftr') && value > 1) {
        warnings.push(name + ' has an unusual ' + key.toUpperCase() + ' of ' + raw + '.');
      }
    }
    if (!games) throw Error('Missing quadrant record for ' + name + '.');
  }
  if (slots.size !== 64) throw Error('Expected all 64 regional seed slots.');
  if (format.expanded) {
    // 76 entrants, 64 occupied slots and at most two per slot imply 12 pairs.
    for (const occupants of slots.values()) occupants.sort();
    // Stable summation order for the new format. Preserve historical CSV order.
    field.sort((a,b) => a[index.name] < b[index.name] ? -1 : a[index.name] > b[index.name] ? 1 : 0);
  }
  const bids = format.expanded && bracket ? openingRoundBids(slots, bracket) : new Map();
  return { field, warnings, slots, bids };
}
