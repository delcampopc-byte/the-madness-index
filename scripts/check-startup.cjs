// Run from the repository root with Node 20+. The browser test covers real selectors and effects.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const read = p => fs.readFileSync(p, 'utf8');
const home = read('index.html'), match = read('matchup.html');
const detail=read('detail.html');
const engine = read('madness_index.js');
const build = engine.match(/const MI_BUILD = '(\d+)'/)[1];
for(const id of ['welcome','enter','main','modal'])assert.ok(home.includes('id="'+id+'"'), id);
assert.ok(home.includes('data-home') && home.includes('courtside/home.js?v='+build));
for(const id of ['preMatchupHub','datasetSelect','teamA','teamB',
  'roundSelectBtn','sandboxModeToggle','compareBtn','fieldLeadersShell','glossaryDrawer']) {
  assert.ok(detail.includes('id="'+id+'"'), id);
}
assert.ok(home.includes('data-courtside'));
assert.ok(!detail.includes('data-courtside'));
assert.ok(match.includes('data-courtside'));
for (const page of [home,match,detail]) {
  assert.ok(page.includes('madness_index.js?v='+build));
  for (const [,path,version] of page.matchAll(/(?:src|href)="([\w./-]+)\?v=(\d+)"/g)) {
    assert.equal(version,build,path);
    assert.ok(fs.existsSync(path),path);
  }
}
const redirect = home.match(/<script>([\s\S]*?)<\/script>/)[1];
for(const [search,hash,expected] of [
  ['','',null],['?year=2026','',null],['?resume=1','',null],
  ['?view=scorecard&year=2025','#mi=test','detail.html?view=scorecard&year=2025#mi=test'],
  ['?year=2025','#mi=test','matchup.html?year=2025#mi=test']
]) {
  let to=null;
  vm.runInNewContext(redirect,{document:{documentElement:{dataset:{}}},URLSearchParams,location:{search,hash,replace:value=>to=value}});
  assert.equal(to,expected);
}

async function checkOffline(){
  const events={}, scope='https://example.com/test/', shell=new Set(), removed=[];
  const cache={
    addAll:async requests=>{
      for(const req of requests){
        const path=new URL(req.url).pathname.slice('/test/'.length);
        assert.ok(fs.existsSync(path),path);
        shell.add(req.url);
      }
    },
    match:async key=>shell.has(key)?key:undefined
  };
  vm.runInNewContext(read('service-worker.js'),{
    URL,Request,Response,fetch:async()=>{throw Error('offline')},
    caches:{
      open:async key=>{assert.equal(key,'mi-cache-'+build);return cache},
      match:async (url,{cacheName})=>{
        assert.equal(cacheName,'mi-cache-'+build);
        assert.equal(url,scope+'courtside/fields.json?v='+build);
        assert.ok(shell.has(url));
        return new Response(read('courtside/fields.json'));
      },
      keys:async()=>['other','mi-cache-51','mi-cache-'+build],delete:async k=>removed.push(k)},
    self:{registration:{scope},addEventListener:(event,fn)=>events[event]=fn,skipWaiting(){},clients:{claim(){}}}
  });
  for (const key of ['install','activate']){
    let done;
    events[key]({waitUntil:p=>done=p});
    await done;
  }
  assert.deepEqual(removed,['mi-cache-51']);
  for(const page of ['','index.html','scorecard.html','matchup.html','detail.html']){
    let output;
    events.fetch({request:{url:scope+page+'?year=2025',method:'GET',mode:'navigate'},respondWith:p=>output=p});
    assert.equal(await output,scope+(page||'index.html'));
  }
  for(const page of [home,match,detail]){
    for(const [,path] of page.matchAll(/(?:src|href)="([\w./-]+\?v=\d+)"/g))
      assert.ok(shell.has(scope+path),'Not cached '+path);
  }
  assert.ok(shell.has(scope+'courtside/fields.json?v='+build));
  for(const year of Object.keys(JSON.parse(read('courtside/fields.json')))){
    assert.ok(shell.has(scope+'data/csvs/mi_'+year+'_official.csv?v='+build));
  }
  console.log('Startup, links, '+shell.size+' cached files, upgrade and offline routes passed.');
}
checkOffline().catch(err=>{console.error(err);process.exitCode=1});
