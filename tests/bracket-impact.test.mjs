import test from 'node:test';
import assert from 'node:assert/strict';
import buildImpact from '../courtside/impact.js';
import {tournament} from '../scripts/opening-round.mjs';
import {fixture, bracket} from './fixtures/expanded-field.mjs';

const runtime = tournament(2027);
const {csv,teams} = fixture();
const model = runtime.app.buildModel(runtime.courtside.prepare(csv(), bracket)[0]);
const {original,branch} = model;
const impact = buildImpact(model);
const plain = value => structuredClone(value);
const initial = plain(original);

test('both teams and either R64 matchup link to the same Opening Round game', () => {
  const rows=impact.report(original,{});
  assert.equal(rows.length,12);
  for (const {slot,a,b,rows:[{opponent}]} of rows) {
    assert.deepEqual(impact.linked(a,b,0),[slot]);
    assert.deepEqual(impact.linked(b,a,0),[slot]);
    assert.deepEqual(impact.linked(opponent),[slot]);
    for (const t of [a,b]) {
      assert.deepEqual(plain(impact.linked(t,opponent,1)),[slot]);
      assert.deepEqual(plain(impact.linked(opponent,t,1)),[slot]);
      assert.deepEqual(impact.linked(t,opponent,2),[]);
    }
  }
  assert.deepEqual(plain(impact.counts(rows)),[0,0,0,0,0,0]);
  assert.ok(rows.every(row=>row.status==='same'&&!row.attention));
});

test('every combination of outcomes can be applied, saved and restored without editing the original', () => {
  for (let bits=0;bits<4096;bits++) {
    const outcomes=Object.fromEntries(impact.games.map(({slot})=>[slot,original[slot][bits>>slot&1]]));
    const plan=impact.preview(original,{},outcomes);
    const restore=branch(original,plan.edits);
    assert.equal(restore.dropped.length,0);
    assert.equal(plan.blocked,false);
    assert.equal(plan.affected.length,plan.changed.length);
    for(const {slot,nextSlot,position} of impact.games) {
      assert.equal(plan.copy[slot][2],outcomes[slot]);
      assert.equal(plan.copy[nextSlot][position%2],outcomes[slot]);
    }
    assert.equal(JSON.stringify(plan.copy),JSON.stringify(restore.tree));
    for(let i=model.starts[2];i<75;i++)assert.equal(plan.copy[i],original[i]);
  }
  assert.deepEqual(plain(original),initial);
});

test('a switch can eliminate a user pick even if MI favors the direct entrant in both games',()=>{
  const {slot,current,other,rows:[{i,opponent}]}=impact.compare(original,1);
  const changes={[i]:current}, tree=branch(original,changes).tree;
  const row=impact.report(tree,changes)[slot];
  assert.equal(row.status,'invalid');
  assert.equal(row.rows[0].status,'same');
  assert.ok(row.attention);
  const plan=impact.preview(tree,changes,{[slot]:other});
  assert.equal(plan.affected[0].status,'invalid');
  assert.equal(plan.copy[i][2],opponent);
  assert.equal(plan.edits[i],undefined);
  assert.equal(changes[i],current);
  assert.equal(tree[i][2],current);
  const alternative=impact.preview(tree,changes,{[slot]:other},{[i]:other});
  assert.equal(alternative.copy[i][2],other);
  assert.deepEqual(plain(branch(original,alternative.edits).tree),plain(alternative.copy));
  assert.deepEqual(plain(original),initial);
});

test('a changed recommendation never silently replaces a still-viable pick',()=>{
  const {slot,current,other,rows:[{i,opponent}]}=impact.compare(original,1);
  // Give the alternate winner a controlled edge to exercise a split decision.
  const split=buildImpact({...model,game:(a,b)=>[a,b].includes(other)?{pick:other}:model.game(a,b)});
  const row=split.report(original,{})[slot];
  assert.equal(row.status,'dependent');
  assert.equal(row.review,true);
  assert.equal(row.rows.length,6);
  const paths=split.report(original,{});
  const title=split.downstream(paths,original.length-1);
  assert.ok(title.some(link=>link.slot===slot&&link.status==='dependent'));
  assert.deepEqual(plain(split.counts([row])),[1,1,1,1,1,1]);
  const keep=split.preview(original,{}, {[slot]:other});
  assert.equal(keep.affected.length,1);
  assert.equal(keep.affected[0].status,'review');
  assert.equal(keep.edits[i],opponent);
  assert.equal(keep.copy[i][2],opponent);
  const follow=split.preview(original,{}, {[slot]:other},{[i]:other});
  assert.equal(follow.affected.length,2);
  assert.equal(follow.copy[i][2],other);
  assert.equal(original[slot][2],current);
});

test('opponent changes stop at the same winner and the report counts each affected round once',()=>{
  const {slot,other,rows:[{opponent}]}=impact.compare(original,1);
  const split=buildImpact({...model,game:(a,b)=>[a,b].includes(other)?
    {pick:[a,b].includes(opponent)?other:(a===other?b:a)}:model.game(a,b)});
  const row=split.compare(original,slot);
  assert.equal(row.rows.length,2);
  assert.equal(row.rows[1].status,'same');
  assert.equal(split.downstream(split.report(original,{}),row.rows[1].i).length,0);
  assert.deepEqual(plain(split.counts([row])),[1,0,0,0,0,0]);
});

test('two opening winners can feed the same game and are applied together',()=>{
  const moved=plain(teams);
  const entrant=moved.findLast(r=>r[1]==='16'&&r[2].trim()==='West');
  entrant[1]='6';
  const m=runtime.app.buildModel(runtime.courtside.prepare(csv(moved),bracket)[0]);
  const paired=buildImpact(m), {nextSlot}=paired.games[0];
  const [a,b]=paired.feeders(nextSlot);
  const picks=paired.report(m.original,{});
  assert.deepEqual(plain(paired.linked(picks[a].other,picks[b].other,1)),[a,b]);
  const plan=paired.preview(m.original,{}, {[a]:picks[a].other,[b]:picks[b].other});
  assert.equal(plan.affected.filter(g=>g.i===nextSlot).length,1);
  assert.deepEqual(plain(plan.copy[nextSlot].slice(0,2)),[picks[a].other,picks[b].other]);
  assert.deepEqual(plain(m.branch(m.original,plan.edits).tree),plain(plan.copy));
});

test('no implicit winner on an exact tie, malformed winners rejected',()=>{
  const {slot,other,rows:[{i}]}=impact.compare(original,1);
  const tied=buildImpact({...model,game:(a,b)=>[a,b].includes(other)?{pick:null}:model.game(a,b)});
  assert.equal(tied.compare(original,slot).rows[0].status,'push');
  assert.equal(tied.preview(original,{}, {[slot]:other}).blocked,true);
  assert.equal(tied.preview(original,{}, {[slot]:other},{[i]:original[i][2]}).blocked,false);
  assert.throws(()=>impact.preview(original,{}, {[slot]:-1}),/Invalid/);
  assert.throws(()=>impact.preview(original,{}, {[i]:other}),/Invalid/);
});
