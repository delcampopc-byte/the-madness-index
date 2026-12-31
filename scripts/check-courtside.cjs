'use strict';
// Run from the repository root. Optionally supply a pre-change engine path.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const read = (path) => fs.readFileSync(path, 'utf8');
const noop = () => {};
const reference = process.argv[2] || 'madness_index.js';

function runtime(year, engine, scorecardOnly = false) {
  const ctx = vm.createContext({
    navigator: {},
    window: { addEventListener: noop },
    location: { search: '?year=' + year },
    URLSearchParams,
    document: {
      readyState: 'loading',
      getElementById: () => null,
      querySelector: () => null,
      querySelectorAll: () => [],
      addEventListener: noop,
      createElement: () => ({
        set innerHTML(str) {
          this.value = str.replaceAll('&amp;', '&');
        },
      }),
    },
    brand: JSON.parse(read('data/branding/team_branding.json')),
    bench: JSON.parse(read('data/metadata/seed_displacement_benchmarks.json')),
    csv: read('data/csvs/mi_' + year + '_official.csv'),
  });
  const run = (code) => vm.runInContext(code, ctx);
  for (const file of scorecardOnly
    ? [engine]
    : [
        engine,
        'courtside/branding.js',
        'courtside/format.js',
        'courtside/model.js',
        'courtside/field.js',
        'courtside/language.js',
        'courtside/results.js',
      ]) {
    vm.runInContext(read(file), ctx, { filename: file });
  }
  if (!scorecardOnly || run("typeof compareTeams === 'function'")) run('MI_TEAM_BRANDING=brand');
  run('MI_SEED_DISPLACEMENT_BENCHMARKS=bench;');
  return run;
}

const years = runtime(2026, 'madness_index.js')('Courtside.years');
let pairs = 0,
  edits = 0;
for (const year of years) {
  const before = runtime(year, reference, true);
  const after = runtime(year, 'madness_index.js');
  // Exercise the original Compare path right up to its first UI write.
  const scorecard = before(`
    const fieldData=parseCSV(csv);
    loadedFieldMeta=Object.freeze({season:${year},key:'mi_${year}_official'});
    buildTeamsFromCSV(fieldData.headers,validateOfficialField(fieldData.headers,fieldData.rows,${year}).field);
    const stop=Symbol('ready');
    renderTeamCards=()=>{throw stop};
    (a,b,round)=>{
      let v;
      if (typeof compareTeams === 'function') {
        CURRENT_ROUND=round;
        try {compareTeams(a,b)} catch(err) {if(err!==stop)throw err}
        v=window.LAST_RESULT;
      } else {
        v=miEvaluatePair({...TEAMS[a]}, {...TEAMS[b]}, round);
      }
      const edges=['perimeter_variance','rim_access','rebounding','turnover','foul'].map(id=>{
        const c=v.interactions.channels[id+'_pressure'];
        return c.aAdj*v.a.mi_int_rFact-c.bAdj*v.b.mi_int_rFact;
      });
      return [v.baseA,v.baseB,v.miA_raw,v.miB_raw,v.final_delta,v.volatility.score100,
        v.volatility.tier,v.predicted,...edges,
        v.scoring.a.baseline,v.scoring.b.baseline,v.scoring.a.seed-v.scoring.b.seed,
        v.scoring.a.resume-v.scoring.b.resume,v.scoring.probabilityA,v.scoring.probabilityB,
        JSON.stringify([v.roles,v.seed_displacement,
        v.a.profileMarks,v.b.profileMarks])];
    }
  `);
  const matchup = after(`
    const [data,stats]=Courtside.prepare(csv), m=buildModel(data);
    // Exercise the displayed explanation in both team orders for every game.
    const results=createResults({model:m,stats,button:(_,body)=>body,logo:()=>'',gauge:()=>'',icon:()=>''});
    (x,y)=>{
      const g=m.game(x,y), pair=data[2][Math.min(x,y)+'-'+Math.max(x,y)];
      const v=Courtside.evaluate(m.names[x],m.names[y],m.meeting(x,y));
      if (g.edges.length!==5 || Math.abs(g.gap+g.shift-g.delta)>1e-12 ||
          Math.abs(g.probabilities[0]+g.probabilities[1]-1)>1e-12) throw Error('Invalid forecast breakdown');
      const copy=[results.forecast(g),Readout.summary(g,m.names),...Readout.scoringStory(g,m.names),
        ...g.edges.map((_,i)=>Readout.evidence(g,i,m.names,stats))];
      if (/undefined|NaN|Infinity|Equal (higher|lower)/.test(copy.join(' '))) throw Error(copy);
      return [pair[+(x>y)],pair[+(x<y)],...g.scores,g.delta,g.vol,g.tier,
        m.names[g.pick]||'Push',...g.edges,...g.baselines,g.seedGap,g.resumeGap,...g.probabilities,
        JSON.stringify([v.roles,v.seed_displacement,
        v.a.profileMarks,v.b.profileMarks])];
    }
  `);
  const names = after('m.names'),
    rounds = after('Courtside.rounds');
  assert.equal(names.length, year >= 2027 ? 76 : 64);
  assert.equal(after('m.original.length'), names.length - 1);
  edits += names.length - 1;
  const meeting = after('m.meeting');
  for (let x = 0; x < names.length; x++)
    for (let y = 0; y < names.length; y++) {
      if (x === y) continue;
      const round = rounds[year >= 2027 ? meeting(x, y) : Math.floor(Math.log2(x ^ y))];
      assert.deepEqual(
        [...matchup(x, y)],
        [...scorecard(names[x], names[y], round)],
        [year, names[x], names[y], round].join(' ')
      );
      pairs++;
    }
  assert.ok(
    after(`
    m.original.every(([a,b,p],i)=>{
      const change={[i]:p===a?b:a};
      const next=m.branch(m.original,change);
      const reset=m.branch(next.tree,{},change);
      return next.tree[i][2]!==p && next.tree.filter((v,j)=>v!==m.original[j]).length<=m.rounds.length-m.round(i)
        && JSON.stringify(reset.tree)===JSON.stringify(m.original);
    })
  `)
  );
  console.log(year + ' passed');
}
const model = require('../courtside/model.js');
const terms = { baseline: 0.5, seed: -0.1, resume: 0.1, total: 0.5 };
const tie = model([
  { A: [], B: [] },
  [],
  {
    '0-1': [
      1,
      1,
      0.5,
      0.5,
      100,
      'Extreme',
      -1,
      0,
      0,
      0,
      0,
      { a: terms, b: terms, probabilityA: 0.5, probabilityB: 0.5 },
    ],
  },
]);
assert.equal(tie.game(0, 1).pick, null);
assert.throws(() => tie.game(0, 2), /Unavailable/);
console.log(pairs + ' ordered comparisons and ' + edits + ' bracket edits verified.');
