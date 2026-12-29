import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { read } from '../scripts/official-field.mjs';
import { openingRound, tournament } from '../scripts/opening-round.mjs';
import { bracket, fixture, labels } from './fixtures/expanded-field.mjs';

const {csv,teams,headers} = fixture();
const plain = value => structuredClone(value);
const historical = read('data/csvs/mi_2026_official.csv');
const model = (runtime, input=csv()) => runtime.app.buildModel(runtime.courtside.prepare(input,bracket)[0]);

test('year selects the format independent of data availability and row count', () => {
  const {app,courtside} = tournament(2026);
  const {headers,rows} = app.parseCSV(historical);
  assert.equal(app.validateOfficialField(headers,rows,2026).field.length,64);
  assert.throws(()=>app.validateOfficialField(headers,teams,2026),/64 teams/);
  assert.deepEqual(plain(courtside.openingRound(historical)),[]);
  assert.throws(()=>openingRound(2026),/2027 onward/);
  assert.equal(courtside.prepare(historical)[0][1].length,63);
  for (const year of [2027,2028,2035]) {
    const runtime = tournament(year);
    assert.throws(()=>app.validateOfficialField(headers,rows,year),/76 teams/);
    assert.equal(model(runtime).names.length,76);
    assert.equal(runtime.courtside.rounds[0],'Opening');
    if (!runtime.courtside.years.includes(year)) {
      assert.throws(()=>openingRound(year),/No published bracket/);
      assert.throws(()=>runtime.courtside.prepare(csv()),/Missing Final Four region order/);
    }
  }
});

test('require 64 occupied slots and 12 pairs with only Final Four pairings configured', () => {
  const {app} = tournament(2027);
  const validate = (rows,plan=bracket)=>app.validateOfficialField(headers,rows,2027,plan);
  const {slots} = validate([...teams,['']]);
  assert.equal(slots.size,64);
  assert.equal([...slots.values()].filter(g=>g.length===2).length,12);
  assert.equal([...slots.values()].filter(g=>g.length===1).length,52);
  assert.throws(()=>validate(teams.slice(1)),/76 teams/);
  assert.throws(()=>validate([...teams,teams[0]]),/76 teams/);
  const bad = (i,values)=>teams.map((r,j)=>i===j?Object.assign([...r],values):r);
  assert.throws(()=>validate(bad(0,{0:teams[1][0]})),/duplicate team/);
  assert.throws(()=>validate(bad(0,{1:'16'})),/duplicate regional seed/);
  assert.throws(()=>validate(bad(0,{1:'2'})),/64 regional seed slots/);
  assert.throws(()=>validate(bad(0,{3:''})),/Invalid/);
  assert.throws(()=>validate(teams,{...bracket,regions:'EEWS'}),/semifinal order/);
  assert.throws(()=>validate(teams,{}),/semifinal order/);
});

test('optional labels can describe only existing pairs and cannot conflict', () => {
  const {app} = tournament(2027);
  const validate = extra=>app.validateOfficialField(headers,teams,2027,{...bracket,...extra});
  assert.throws(()=>validate({automatic:'E16'}),/list of up to six/);
  assert.throws(()=>validate({atLarge:[...labels.atLarge,'E15']}),/list of up to six/);
  assert.throws(()=>validate({automatic:['E16','E16']}),/Duplicate Opening Round/);
  assert.throws(()=>validate({automatic:['S10'],atLarge:['S10']}),/Duplicate Opening Round/);
  assert.throws(()=>validate({atLarge:['M9']}),/paired regional seed/);
  assert.throws(()=>validate({automatic:['X16']}),/paired regional seed/);
});

test('missing, partial and full bid labels leave all matchups, scores and picks identical', () => {
  const r = tournament(2027);
  const baseline = model(r);
  const report = plain(baseline.openingRound());
  assert.ok(report.every(game=>game.bid===null));
  for(const supplied of [{automatic:[],atLarge:[]},{automatic:['W16']},{atLarge:['S10']},labels]){
    const [data]=r.courtside.prepare(csv(),{...bracket,...supplied});
    const m=r.app.buildModel(data);
    assert.deepEqual(plain(m.original),plain(baseline.original));
    const expected=report.map(game=>{
      const key=game.region[0]+game.seed;
      const bid=supplied.automatic?.includes(key)?'automatic':supplied.atLarge?.includes(key)?'at-large':null;
      return {...game,bid};
    });
    assert.deepEqual(plain(m.openingRound()),expected);
  }
});

test('a changed shared seed in the CSV moves just that pair without any configuration edit', () => {
  const r=tournament(2027);
  const rows=plain(teams);
  const entrant=rows.findLast(row=>row[1]==='10'&&row[2].trim()==='South');
  entrant[1]='12';
  entrant[2]=' south ';
  const expected=rows.filter(row=>row[1]==='12'&&row[2].trim().toLowerCase()==='south').map(row=>row[0]).sort();
  const games=r.courtside.openingRound(csv(rows.reverse()),bracket);
  assert.equal(games.length,12);
  assert.ok(!games.some(g=>g.region==='South'&&g.seed===10));
  const game=games.find(g=>g.region==='South'&&g.seed===12);
  assert.deepEqual([game.teamA,game.teamB],expected);
  assert.equal(game.bid,null);
  const m=model(r,csv(rows));
  const [a,b]=m.original[game.nextSlot];
  assert.equal(m.names[b],game.winner);
  assert.equal(m.info[a][0],5);
});

test('the standalone report evaluates exactly the twelve scheduled pairs using the whole field', () => {
  const r = tournament(2027);
  const calls = [], evaluate = r.app.miEvaluatePair;
  r.app.miEvaluatePair = (a,b,round,...args)=>{
    calls.push(round);
    return evaluate(a,b,round,...args);
  };
  const games = r.courtside.openingRound(csv(),bracket);
  assert.deepEqual(calls,Array(12).fill('Opening'));
  assert.equal(vm.runInContext('TEAM_LIST.length',r.app),76);
  assert.ok(games.every(g=>g.bid===null));
  assert.equal(new Set(games.flatMap(g=>[g.teamA,g.teamB])).size,24);
  assert.deepEqual(new Set(games.map(g=>g.region[0]+g.seed)),new Set([...labels.automatic,...labels.atLarge]));
  const m = model(r);
  assert.deepEqual(plain(games),plain(m.openingRound()));
  for (const g of games) {
    const [a,b,pick] = m.original[g.slot];
    assert.equal(m.names[pick],g.winner);
    assert.equal(g.nextSlot,12+Math.floor(g.position/2));
    assert.equal(m.game(a,b).seedGap,0);
    assert.equal(m.original[12+Math.floor(g.position/2)][g.position%2],pick);
    assert.equal(m.meeting(a,b),0);
  }
  assert.deepEqual(plain(r.app.getPossibleRoundsForSeeds(15,15,'West','West')),['Opening']);
  assert.deepEqual(plain(r.app.getPossibleRoundsForSeeds(11,11,'East','West')),['F4','Champ']);
});

test('shuffled inputs retain all 75 picks, first meetings and team-order symmetry', () => {
  const r = tournament(2027);
  const m = model(r);
  const reverse = model(tournament(2027),csv([...teams].reverse()));
  assert.deepEqual(plain(reverse.names),plain(m.names));
  assert.deepEqual(plain(reverse.original),plain(m.original));
  assert.deepEqual(plain(m.starts),[0,12,44,60,68,72,74]);
  const entrants=new Set();
  for (const [i,[a,b,pick]] of m.original.entries()) {
    assert.equal(m.meeting(a,b),m.round(i));
    assert.equal(m.slotFor(m.original,b,a),i);
    assert.equal(m.game(a,b).pick,pick);
    if (m.round(i)===1) {entrants.add(a);entrants.add(b)}
  }
  assert.equal(entrants.size,64);
  const one = region=>m.info.findIndex(([seed,r])=>seed===1&&r===region);
  assert.equal(m.meeting(one('West'),one('East')),5);
  assert.equal(m.meeting(one('Midwest'),one('East')),6);
  let pairs=0;
  for(let a=0;a<76;a++)for(let b=a+1;b<76;b++){
    const ab=m.game(a,b),ba=m.game(b,a);
    assert.equal(ab.pick,ba.pick);
    assert.equal(ab.delta,-ba.delta);
    assert.equal(ab.vol,ba.vol);
    assert.equal(ab.edges.length,5);
    assert.equal(ab.delta,reverse.game(a,b).delta);
    pairs++;
  }
  assert.equal(pairs,2850);
});

test('all 4,096 outcomes feed only assigned slots without refitting, losing picks or mutating MI', () => {
  const {app,courtside}=tournament(2027);
  const m=app.buildModel(courtside.prepare(csv(),bracket)[0]);
  const original=plain(m.original);
  const report=m.openingRound();
  const reference=()=>vm.runInContext('JSON.stringify([FIELD_STATS,TEAM_LIST.map(n=>[TEAMS[n].mi_base,TEAMS[n].resumeIndex])])',app);
  const before=reference();
  app.computeFieldStats=()=>assert.fail('Unexpected refit');
  for(let mask=0;mask<4096;mask++){
    const changes={};
    for(let i=0;i<12;i++)changes[i]=original[i][(mask>>i)&1];
    const {tree,dropped}=m.branch(m.original,changes);
    assert.equal(dropped.length,0);
    for(const {slot,position} of report){
      assert.equal(tree[12+(position>>1)][position%2],changes[slot]);
    }
    assert.equal(tree.length,75);
  }
  assert.equal(reference(),before);
  assert.deepEqual(plain(m.original),original);
  for(const [i,[a,b,p]] of original.entries()){
    const change={[i]:p===a?b:a};
    const {tree}=m.branch(m.original,change);
    assert.equal(tree[i][2],change[i]);
    assert.ok(tree.filter((game,j)=>game!==m.original[j]).length<=7-m.round(i));
    assert.deepEqual(plain(m.branch(tree,{},change).tree),original);
  }
  const [a,b]=original[0], next=12+(report[0].position>>1);
  const prior={0:a,[next]:a};
  const scenario=m.branch(m.original,prior).tree;
  const updated=m.branch(scenario,{...prior,0:b},prior);
  assert.deepEqual(plain(updated.dropped),[next]);
  assert.equal(scenario[next][2],a);
});

test('an exact tie leaves the Opening Round unsolved and blocks advancement', () => {
  const r=tournament(2027);
  const rows=plain(teams);
  const twin=rows.findIndex(([_,s,region])=>s==='16'&&region.trim()==='West');
  const other=rows.findLastIndex(([_,s,region])=>s==='16'&&region.trim()==='West');
  rows[other]=[rows[other][0],...rows[twin].slice(1)];
  const report=r.courtside.openingRound(csv(rows),bracket);
  assert.equal(report.length,12);
  assert.equal(report[0].winner,null);
  assert.equal(report[0].delta,0);
  assert.throws(()=>model(r,csv(rows)),/exact tie/);
});
