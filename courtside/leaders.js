'use strict';

const MI_FIELD_LEADER_TOP_N = 3;

const MI_FIELD_LEADER_DEFS = [
  {
    key: 'bestBaseline',
    label: 'Best Baseline',
    note: 'Highest Baseline MI in the field',
    direction: 'max',
    getValue: (team) => team?.mi_base,
  },
  {
    key: 'topCinderella',
    label: 'Top Cinderella',
    note: 'Best underdog identity score',
    direction: 'max',
    getValue: (team) => team?.cisStatic,
  },
  {
    key: 'topFavorite',
    label: 'Top Favorite',
    note: 'Best favorite identity score',
    direction: 'max',
    getValue: (team) => team?.fasStatic,
  },
  {
    key: 'mostVolatile',
    label: 'Style Volatility',
    note: 'Team style only, independent of the opponent',
    direction: 'max',
    getValue: (team) => team?.teamVolatility?.score100,
  },
  {
    key: 'bestSeedFit',
    label: 'Most Above Seed',
    note: 'Most above seed expectation',
    direction: 'max',
    getValue: (team) => team?.seedDisplacement?.displacement_z,
  },
  {
    key: 'worstSeedFit',
    label: 'Most Below Seed',
    note: 'Most below seed expectation',
    direction: 'min',
    getValue: (team) => team?.seedDisplacement?.displacement_z,
  },
];

function miGetFiniteFieldLeaderValue(def, team) {
  if (!def || typeof def.getValue !== 'function' || !team) return null;

  const value = def.getValue(team);
  return Number.isFinite(value) ? value : null;
}

function miPickFieldLeadersForDef(def, teams, limit = MI_FIELD_LEADER_TOP_N) {
  if (!def || !Array.isArray(teams) || !teams.length) return [];

  const candidates = teams
    .map((team) => {
      const value = miGetFiniteFieldLeaderValue(def, team);
      if (!Number.isFinite(value)) return null;

      return {
        key: def.key,
        label: def.label,
        note: def.note,
        direction: def.direction,
        team,
        value,
      };
    })
    .filter(Boolean);

  if (!candidates.length) return [];

  candidates.sort((a, b) => {
    if (def.direction === 'min') {
      return a.value - b.value;
    }

    return b.value - a.value;
  });

  return candidates.slice(0, Math.max(1, Number(limit) || MI_FIELD_LEADER_TOP_N));
}

function miComputeFieldLeaders() {
  const teams = miGetCanonicalDatasetTeams();

  if (!teams.length) {
    return [];
  }

  const leaderGroups = MI_FIELD_LEADER_DEFS.map((def) => {
    const leaders = miPickFieldLeadersForDef(def, teams, MI_FIELD_LEADER_TOP_N);

    if (!leaders.length) return null;

    return {
      key: def.key,
      label: def.label,
      note: def.note,
      direction: def.direction,
      leaders,
    };
  }).filter(Boolean);

  return leaderGroups;
}

function miFormatSignedDecimal(value, digits = 1, suffix = '') {
  const n = Number(value);
  if (!Number.isFinite(n)) return '—';

  const sign = n > 0 ? '+' : '';
  return `${sign}${n.toFixed(digits)}${suffix}`;
}

function miFormatFieldLeaderValue(key, value, team = null) {
  const n = Number(value);
  if (!Number.isFinite(n)) return '—';

  switch (key) {
    case 'bestBaseline':
      return typeof miFormatUiPointsFromMiSpace === 'function'
        ? miFormatUiPointsFromMiSpace(n)
        : miFormatSignedDecimal(n, 1);

    case 'topCinderella':
    case 'topFavorite':
      return String(Math.round(n));

    case 'mostVolatile':
      return String(Math.round(n));

    case 'bestSeedFit':
    case 'worstSeedFit':
      return miFormatSignedDecimal(n, 1, 'z');

    default:
      return miFormatSignedDecimal(n, 1);
  }
}

// Both the matchup dialog and the setup table use the same ordering and text.
function miBuildFieldLeaderViewModels() {
  return miComputeFieldLeaders().map(({ key, label, leaders }) => ({
    key,
    label,
    leaders: leaders.map(({ team, value }) => ({
      team,
      valueText: miFormatFieldLeaderValue(key, value, team),
    })),
  }));
}
