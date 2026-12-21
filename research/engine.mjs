import assert from 'node:assert/strict';
import vm from 'node:vm';

export function selectSeason(html, fieldPath) {
  const menu = html.match(/<select id="datasetSelect">([\s\S]*?)<\/select>/)?.[1];
  assert(menu, 'Missing datasetSelect');
  const choices = [
    ...menu.matchAll(/<option value="([^"]+)" data-filename="([^"]+)">([^<]+)<\/option>/g),
  ].filter(([, path]) => path === fieldPath);
  assert.equal(choices.length, 1, 'Expected one field option');
  const [[, value, filename, label]] = choices;
  assert.equal(label.trim().slice(0, 4), fieldPath.match(/\d{4}/)[0]);
  return {
    value,
    selectedIndex: 0,
    options: [
      { textContent: label.trim(), getAttribute: (key) => (key === 'data-filename' ? filename : null) },
    ],
  };
}

export function winner(a, b, delta) {
  assert(Number.isFinite(delta), 'Non-finite Delta');
  return delta > 0 ? a : delta < 0 ? b : 'Push';
}

// The pinned browser script runs verbatim. Do not boot the UI or run its network loaders.
export function engine(source, config) {
  const menu = selectSeason(source['index.html'], config.field);
  const noop = () => {};
  const document = {
    readyState: 'loading',
    addEventListener: noop,
    getElementById: (id) => (id === 'datasetSelect' ? menu : null),
    querySelector: () => null,
    querySelectorAll: () => [],
    createElement(tag) {
      assert.equal(tag, 'textarea');
      // The field has literal ampersands in two names.
      return {
        set innerHTML(s) {
          this.value = s.replaceAll('&amp;', '&');
        },
      };
    },
  };
  const context = vm.createContext({
    window: { addEventListener: noop },
    document,
    navigator: {},
    fieldCSV: source[config.field],
    benchmarks: JSON.parse(source[config.benchmarks]),
  });
  const run = (code) => vm.runInContext(code, context);
  vm.runInContext(source['madness_index.js'], context, { filename: 'madness_index.js' });
  assert.equal(run('MI_BUILD'), '45');
  assert.equal(run('miGetCurrentDatasetMeta().season'), config.year);
  assert.equal(run('miGetCurrentResumeSystem()'), config.year < 2020 ? 'legacy' : 'quadrant');
  assert.deepEqual(structuredClone(run('MI_V2_DEFAULTS')), config.defaults);
  run(`
    MI_SEED_DISPLACEMENT_BENCHMARKS = benchmarks;
    const parsedField = parseCSV(fieldCSV);
    buildTeamsFromCSV(parsedField.headers, parsedField.rows);
  `);
  const teams = structuredClone(
    run('TEAM_LIST.map(name => ({name, seed: TEAMS[name].seed, region: TEAMS[name].region}))'),
  );
  const setRound = run('round => { CURRENT_ROUND = round; }');
  // compareTeams publishes LAST_RESULT immediately before its first render call.
  const rendered = Symbol('scoring complete');
  context.renderTeamCards = () => {
    throw rendered;
  };
  function score(a, b, round) {
    setRound(round);
    context.window.LAST_RESULT = null;
    try {
      context.compareTeams(a, b);
      assert.fail('Expected compareTeams to reach the rendering boundary');
    } catch (error) {
      if (error !== rendered) throw error;
    }
    const r = context.window.LAST_RESULT;
    assert.equal(r.a.name, a);
    assert.equal(r.b.name, b);
    // Copy scalar data before the next comparison mutates the model's team objects.
    const channels = {};
    for (const [key, entry] of Object.entries(r.interactions.channels)) {
      const { raw_edge, soft_edge, contribution, aAdj, bAdj } = entry;
      channels[key] = { raw_edge, soft_edge, contribution, aAdj, bAdj };
      assert(Object.values(channels[key]).every(Number.isFinite), key);
    }
    assert.equal(Object.keys(channels).length, 5);
    const gap = r.base_diff;
    const delta = r.final_delta;
    assert(Math.abs(gap + r.int_diff - delta) <= 1e-9);
    return {
      team_A: a,
      team_B: b,
      seed_A: r.a.seed,
      seed_B: r.b.seed,
      baseline_A: r.baseA,
      baseline_B: r.baseB,
      baseline_gap: gap,
      baseline_pick: winner(a, b, gap),
      gate: r.interactions.gate,
      channels,
      pre_trust_A: r.interactions.a,
      pre_trust_B: r.interactions.b,
      trust_A: r.a.resumeIntTrust,
      trust_B: r.b.resumeIntTrust,
      interaction_A: r.intA,
      interaction_B: r.intB,
      interaction_gap: r.int_diff,
      final_A: r.miA_raw,
      final_B: r.miB_raw,
      delta_A_minus_B: delta,
      MI_pick: winner(a, b, delta),
      volatility: r.volatility.score100,
      tier: r.volatility.tier,
      role_A: r.roles.roleA,
      role_B: r.roles.roleB,
      archetype: 'Unassigned',
    };
  }
  // Warm the entire field using the canonical comparison path before the order audit.
  for (let i = 0; i < teams.length; i += 2) score(teams[i].name, teams[i + 1].name, 'R64');
  const diagnostic = run(`(x, y) => {
    const a = TEAMS[x], b = TEAMS[y], inter = computeInteractions(a, b);
    const delta = computeFinalMI(a, inter.a) - computeFinalMI(b, inter.b);
    const half = Object.values(inter.channels).reduce((v, ch) => v + ch.contribution * 0.5, 0);
    return [delta, computeFinalMI(a, half) - computeFinalMI(b, -half)];
  }`);
  // Read-only copies for the input audit. Never expose mutable objects from the scoring VM.
  function snapshot() {
    return structuredClone(
      run(`({
      headers: makeHeaderIndex(parsedField.headers),
      stats: FIELD_STATS,
      teams: TEAM_LIST.map(name => {
        const t=TEAMS[name];
        return {name, seed:t.seed, region:t.region, base:t.mi_base, raw:t.raw_base,
          tier:t.resumeTier, resume:t.resumeIndex, trust:t.resumeBaseTrust, intTrust:t.resumeIntTrust,
          offBreadth:t.offBreadth, defBreadth:t.defBreadth, z:t.internalEffZ,
          turnoverRead:getZ(t,'opp_to'), turnoverSource:getZ(t,'otpp'),
          input:Object.fromEntries([...METRICS_FOR_Z,'wp','sos','close_win_pct',
            'q1w','q1l','q2w','q2l','q3w','q3l','q4w','q4l'].map(k=>[k,t[k]]))}
      })
    })`),
    );
  }
  return { teams, score, diagnostic, snapshot, raw: structuredClone(run('parsedField')) };
}
