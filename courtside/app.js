'use strict';
(()=>{
const year=Courtside.year;
const building=document.body.hasAttribute('data-home');
let setup;
const release=year+' field · Build '+MI_BUILD;
function fallbackMark(name){
 const short=getTeamBranding(name)?.shortName||name;
 const letters=name.replace(/[^A-Za-z0-9 ]/g,'').split(' ').map(v=>v[0]).join('').slice(0,3);
 const text=short.length<=10 ? short : letters.length<2?name.replace(/[^A-Za-z]/g,'').slice(0,3):letters;
 const svg='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><circle cx="50" cy="50" r="46" fill="white" stroke="#ccd5e0" stroke-width="3"/><text fill="#152640" text-anchor="middle" x="50" y="61" font-family="sans-serif" font-size="'+Math.min(34,125/text.length)+'" font-weight="bold">'+miEscapeHtml(text)+'</text></svg>';
 return 'data:image/svg+xml,'+encodeURIComponent(svg);
}
document.addEventListener('error',e=>{
 const img=e.target;
 if(img.matches?.('img[data-school]')&&!img.src.startsWith('data:'))img.src=fallbackMark(img.dataset.school);
},true);
const $=s=>document.querySelector(s), dlg=$('dialog');
const icons={
 moon:'M20.8 14.2A9 9 0 0 1 9.8 3.2a9 9 0 1 0 11 11Z',sun:'M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0 M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5',
 down:'M6 9l6 6 6-6',next:'M9 6l6 6-6 6',close:'M6 6l12 12M18 6L6 18',
 share:'M12 15V3m-5 5 5-5 5 5M5 12H3v9h18v-9h-2',
 info:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M12 11v5M12 7.5v.5',
 guide:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M9 9a3 3 0 1 1 4.8 2.4Q12 12.5 12 14M12 17v.2',
 bracket:'M3 4h5v6H3m5-3h5v10H8m-5-3h5v6H3m10-8h8',
 lock:'M6 10h12q2 0 2 2v7q0 2-2 2H6q-2 0-2-2v-7q0-2 2-2M8 10V7a4 4 0 0 1 8 0v3M12 14v3',
 save:'M6 3h12v18l-6-4-6 4Z', undo:'M4 6v6h6M4 12a8 8 0 1 1 3 7',
 calc:'M3 7h8M7 3v8M14 7h7M4 15l6 6M4 21l6-6M14 16h7M14 20h7',
 check:'M4 12l5 5L20 6',copy:'M8 8h13v13H8ZM4 16H3V3h13v1'};
const icon=(id,fill=false)=>'<svg aria-hidden="true" viewBox="0 0 24 24" fill="'+(fill?'currentColor':'none')+'" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="'+icons[id]+'"/></svg>';

const button=(act,title,cl='',other='')=>'<button class="'+cl+'" data-act="'+act+'" '+other+'>'+title+'</button>';
const signed=(n,d=3)=>Math.abs(n)<.5*10**-d&&n!==0?(n>0?'+':'−')+'<'+(10**-d).toFixed(d):(n>0?'+':n<0?'−':'')+Math.abs(n).toFixed(d);
const score=n=>Math.abs(n)<.0005?'0.0':(100*n).toFixed(1).replace('-','−'), unit=n=>signed(100*n,1);
const line=(a,b)=>'<div class="gridline"><span>'+a+'</span><b>'+b+'</b></div>';

const terms=['seed','résumé'];

Object.assign(icons,{
 back:'M15 5l-7 7 7 7',search:'M17 10A7 7 0 1 1 3 10a7 7 0 0 1 14 0m-2 5 6 6',
 chart:'M3 20h18M6 16V9m6 7V4m6 12v-5',
 trophy:'M7 3h10v7a5 5 0 0 1-10 0zM7 5H3v2q0 5 4 5m10-7h4v2q0 5-4 5m-5 3v5m-5 1h10',
 gauge:'M3 17a10 10 0 1 1 18 0M12 14l4-5M4 17h16',
 link:'M10 13a4.5 4.5 0 0 0 7 0l3-3a4.5 4.5 0 0 0-6-7l-2 2M14 11a4.5 4.5 0 0 0-7 0l-3 3a4.5 4.5 0 0 0 6 7l2-2',
 trash:'M3 6h18M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7',
 route:'M5 5h11a4 4 0 0 1 0 8H8a3 3 0 0 0 0 6h11M4 3v4m15 10v4',
 book:'M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14',
 people:'M14 8a4 4 0 1 1-8 0 4 4 0 0 1 8 0M3 20a7 6 0 0 1 14 0m1-15q5 3 0 7m1 3q3 1 3 5',
 plus:'M12 5v14M5 12h14', minus:'M5 12h14', alert:'M12 3 2 21h20ZM12 9v5m0 3v.1',
 filters:'M4 6h16M4 12h16M4 18h16M8 4v4m8 2v4m-7 2v4'
});
let timer;
function toast(s,type='check'){
 const box=$('#toast');clearTimeout(timer);
 box.innerHTML=icon(type)+'<span></span>'+button('clearToast',icon('close'),'','aria-label="Dismiss message"');
 box.querySelector('span').textContent=s;
 timer=setTimeout(()=>box.replaceChildren(),3600)
}
const tips=createQuickGuide({button,icon,dlg});
const stack=[];
const dialogBody=()=>$('#modal .dialogBody');
function modal(title,body,{kicker=year+' tournament',kind='standard',symbol='chart',foot='',push=true,focus=''}={}){
 const host=$('#modal'),transition=dlg.open;
 if(!transition){stack.length=0;$('#toast').replaceChildren()}
 if(transition&&push)stack.push({nodes:[...host.childNodes],kind:dlg.dataset.kind,scroll:dialogBody().scrollTop,focus:document.activeElement});
 dlg.getAnimations().forEach(x=>x.cancel());dlg.dataset.kind=kind;
 const left=stack.length?button('back',icon('back'),'circle','aria-label="Back"'):'<span class="symbol">'+icon(symbol)+'</span>';
 host.innerHTML='<div class="sheetHead">'+left+'<div><span class="eyebrow">'+kicker+'</span><h2 id="title">'+title+'</h2></div>'+button('close',icon('close'),'circle','aria-label="Close"')+'</div><div class="dialogBody">'+body+'</div>'+(foot?'<div class="sheetFoot">'+foot+'</div>':'');
 if(!transition)dlg.showModal();
 if(!reduced.matches)host.animate([{opacity:.25,transform:transition?'translateX(9px)':'translateY(10px)'},{opacity:1,transform:'none'}],{duration:155,easing:'ease-out'});
 const target=(focus&&host.querySelector(focus))||host.querySelector('[autofocus]')||host.querySelector('[data-act=close]');
 target.focus({preventScroll:true});
}
function popSheet(){
 const prev=stack.pop();if(!prev)return dismissDialog(dlg);
 dlg.dataset.kind=prev.kind;$('#modal').replaceChildren(...prev.nodes);dialogBody().scrollTop=prev.scroll;
 prev.focus?.focus({preventScroll:true});
 if(!reduced.matches)$('#modal').animate([{transform:'translateX(-8px)',opacity:.6},{transform:'none',opacity:1}],{duration:115});
}
dlg.addEventListener('close',()=>{if(!dlg.open){stack.length=0;$('#modal').replaceChildren()}});
function disclosures(items){
 return '<div class="folds">'+items.map(([title,contents,open])=>'<details '+(open?'open':'')+'><summary>'+title+icon('down')+'</summary><div>'+contents+'</div></details>').join('')+'</div>';
}
function segments(items,active,label,kind){
 return '<div class="segments" role="group" aria-label="'+label+'">'+items.map((item,i)=>button(kind+i,item,'','aria-pressed="'+(active===i)+'"')).join('')+'</div>';
}


function gauge(v){
 return '<svg class="gauge" viewBox="0 0 120 72" aria-hidden="true">'+['#5d819f','#77b5b6','#f3b52b','#ef762b','#ce3823'].map((color,i)=>{
 const ticks=[0,30,50,70,85,100];
 return '<path d="M8 58a52 52 0 0 1 104 0" fill="none" stroke="'+color+'" stroke-width="12" pathLength="100" stroke-dasharray="'+(ticks[i+1]-ticks[i]-.95)+' 100" stroke-dashoffset="-'+ticks[i]+'"/>'}).join('')+
 '<path class="needle" d="M60 -1l-5 18h10Z" fill="#101a2b" stroke="white" stroke-width="1.6" style="transform:rotate('+(v*1.8-90)+'deg)"/><text x="59" y="61" text-anchor="middle" font-family="Barlow" font-size="34" font-weight="700" fill="#101a2b">'+v+'<tspan font-size="18" fill="#526179"> /100</tspan></text></svg>'
}
function start([data,stats,warnings]){
const opened=new Set();
let night=false;
try{night=localStorage.getItem('mi-courtside')==='dark'}catch{}
const themeButton=$('[data-act=theme]');
function setTheme(){
 document.body.classList.toggle('dark',night);
 themeButton.innerHTML=icon(night?'sun':'moon');
 themeButton.dataset.tip=night?'Light mode':'Dark mode';
 themeButton.setAttribute('aria-label','Switch to '+themeButton.dataset.tip.toLowerCase());
}
setTheme();setupHints();
const model=buildModel(data);
const {names:n,info,original,rounds,starts,round,channelNames:ch,game,branch,path,meeting,slotFor}=model;
const main=$('main'), seed=t=>info[t][0],region=t=>info[t][1],color=t=>info[t][2];
const title=t=>seed(t)+' '+n[t], mini=['R64','R32','Sweet 16','Elite Eight','Final Four','Title'];
const expanded=Courtside.format.expanded;
if(expanded)mini.unshift('Opening');
const nicknames=n.map((name,i)=>{
 const brand=getTeamBranding(name)||{}, school=brand.team||name;
 const full=(brand.aliases||[]).find(v=>v.startsWith(school+' ') && v!==name);
 return full?miEscapeHtml(full.slice(school.length+1)):region(i)+' Region';
});
const logo=(t,cl='')=>'<img alt="" class="'+cl+'" data-school="'+n[t]+'" src="'+(info[t][4]||fallbackMark(n[t]))+'">';
// A result always starts from a real selection, bracket game or validated link.
// Keep the saved-link format independent of the scoring release.
const params=new URLSearchParams(location.search);
const fixtureBuild=51;
let special='',a,b,follow,changes={},tree=original,undo=[],g,slot=-1,route,plan,editSide,r=0,saved=[],storeOK=true;
const key='mi-matchup.v2.'+year+'.'+fixtureBuild,serial=s=>JSON.stringify(s);
const snapshot=()=>({year,build:fixtureBuild,a,b,follow,changes,...(special?{special}:{}),...(special==='sandbox'||(!special&&r!==meeting(a,b))?{round:r}:{})});
const eligible=(x,y,z)=> Number.isInteger(z) && z>=0 && z<rounds.length &&
 (z===meeting(x,y)||getPossibleRoundsForSeeds(seed(x),seed(y),region(x),region(y)).includes(Courtside.rounds[z]));
const validTeam=t=>Number.isInteger(t)&&t>=0&&t<n.length;
const isRound=z=>Number.isInteger(z)&&z>=0&&z<Courtside.rounds.length;
const specialName=kind=>kind==='playin'?'First Four':kind==='sandbox'?'Sandbox':'';
const permitted=(kind,x,y,z)=>{
 if(kind==='sandbox')return isRound(z)&&Courtside.rounds[z]!=='Opening';
 if(kind==='playin')return !expanded&&isFirstFourSeedPlayIn(seed(x),seed(y));
 return !kind && eligible(x,y,z);
};
function recordPair(x,y,z,kind){
 const previous=window.SANDBOX_MODE;
 try{
   window.SANDBOX_MODE=kind==='sandbox';
   miPushLogFromResult(kind==='playin'
     ? miEvaluatePair({...TEAMS[n[x]]},{...TEAMS[n[y]]},'First4')
     : Courtside.evaluate(n[x],n[y],z));
 }finally{window.SANDBOX_MODE=previous}
}
function valid(s){
 if(!s||s.year!==year||s.build!==fixtureBuild||!validTeam(s.a)||!validTeam(s.b)||s.a===s.b||!permitted(s.special,s.a,s.b,s.round??meeting(s.a,s.b))||(s.special==='playin'&&s.round!==undefined)||![s.a,s.b].includes(s.follow)||!s.changes||Object.getPrototypeOf(s.changes)!==Object.prototype)return false;
 return Object.entries(s.changes).every(([i,p])=>String(+i)===i&&Number.isInteger(+i)&&+i>=0&&+i<original.length&&validTeam(p))&&!branch(original,s.changes).dropped.length
}
function restore(s){special=s.special||'';a=s.a;b=s.b;follow=s.follow;r=s.round??meeting(a,b);changes=s.changes;tree=branch(original,changes).tree}
function write(){try{localStorage.setItem(key,serial(saved));storeOK=true}catch{storeOK=false}}
try{saved=JSON.parse(localStorage.getItem(key)||'[]').filter(valid)}catch{saved=[];storeOK=false}
const impact=expanded ? createImpactUI({
 model,year,button,icon,logo,modal,dlg,popSheet,
 getState:()=>({tree,changes}),
 compare:(x,y)=>building?setup.setPair(x,y):openPair(x,y,x),
 apply:applyImpact
}) : null;
function applyImpact(plan,i){
 const [x,y,pick]=plan.copy[i];
 if(building){
   // Drafts never have scenario edits. Carry only the new copy to the results
   // page and give it a one-step undo back to the forecast.
   const s={year,build:fixtureBuild,a:x,b:y,follow:pick,changes:plan.edits};
   return location.assign('matchup.html?year='+year+'&fromForecast=1#mi='+encodeURIComponent(serial(s)));
 }
 if(hasPair())undo.push(snapshot());
 tree=plan.copy; changes=plan.edits;
 openPair(x,y,pick,'undo');
 toast('Scenario updated. Save to keep this copy.');
}
const hasPair=()=>validTeam(a)&&validTeam(b)&&a!==b;
const home=()=>location.assign('index.html?year='+year);
const link=()=>new URL('matchup.html?year='+year,location.href).href+'#mi='+encodeURIComponent(serial(snapshot()));
let invalidLink=false;
if(!building&&location.hash.startsWith('#mi=')){
 try{
   const state=JSON.parse(decodeURIComponent(location.hash.slice(4)));
   if(!valid(state))throw Error();
   restore(state);
   if(expanded&&params.get('fromForecast')==='1'&&meeting(a,b)===0){
     undo.push({...state,changes:{},follow:original[slotFor(original,a,b)][2]});
   }
 }catch{invalidLink=true}
}else if(!building&&(params.has('a')||params.has('b'))){
 const x=n.indexOf(params.get('a')),y=n.indexOf(params.get('b')),z=Courtside.rounds.indexOf(params.get('round'));
 const request=params.get('special')||'';
 const stage=request==='sandbox'&&!params.has('round')?Courtside.rounds.indexOf('R64'):z;
 if(validTeam(x)&&validTeam(y)&&x!==y&&permitted(request,x,y,stage)){
   a=x;b=y;r=request==='playin'?meeting(x,y):stage;follow=a;special=request;
   if(params.get('run')==='1')recordPair(a,b,r,special);
 }else invalidLink=true;
}
function team(t,i){
 const {ink}=palette(info[t],stats[n[t]].third);
 return button('team'+i,logo(t,'crest')+'<span class="nameblock"><span class="seed">Seed '+seed(t)+icon('down')+'</span><span class="school">'+n[t]+'</span><span class="nick">'+nicknames[t]+'</span></span><span class="score"><strong>'+score(g.scores[i])+'</strong><span class="label">Final MI</span></span>','team '+(i?'b ':'')+(n[t].length>9?'long':''),'style="--team:'+color(t)+';--ink:'+ink+'" aria-label="Change '+n[t]+', seed '+seed(t)+', final MI '+score(g.scores[i])+'"')
}
function explanation(){return Readout.summary(g,n)}
function insight(i){return Readout.evidence(g,i,n,stats)}
const order=()=>ch.map((_,i)=>i).sort((i,j)=>Math.abs(g.edges[j])-Math.abs(g.edges[i]));
const edgeName=v=>v===0?'Even':n[v>0?a:b];
const gameContext=()=>special?specialName(special):slot===-1?'Quick comparison':(r<rounds.length-2?region(a)+' · ':'')+rounds[r];
const pickLabel=m=>m.pick===null?'Push':n[m.pick];
function badge(t,detail='',classes=''){
 return '<span class="teamID '+classes+'">'+logo(t)+'<span><b>'+n[t]+'</b><small>'+detail+'</small></span></span>';
}
function boardlet(x=a,y=b,m=game(x,y),labels=['','']){
 return '<div class="miniBoard">'+[x,y].map((t,i)=>'<div style="--stripe:'+color(t)+'">'+logo(t)+'<span><small>Seed '+seed(t)+'</small><strong>'+n[t]+'</strong><span>'+(labels[i]||score(m.scores[i])+' MI')+'</span></span></div>').join('')+'</div>';
}
function ledger(label,v,total=false,who=true){
 return '<div class="ledgerRow '+(total?'total':'')+'"><span>'+label+'</span>'+(who?'<span class="sideName">'+(v===0?'Even':logo(v>0?a:b)+edgeName(v))+'</span>':'')+'<b>'+unit(v)+'</b></div>';
}
function metric(i=3){
 const titles=['Weighted baseline','Seed and résumé','Final Delta','Score math'];
 const tabs=segments(['Baseline','Seed + résumé','Delta','Full math'],i,'Calculation view','calc');
 const rawValues=(rows,caption='')=>disclosures([[i===3?'Raw MI values and rounding':'Raw MI values','<p>Display MI = raw MI × 100.'+caption+'</p>'+rows.map(([label,value])=>line(label,value)).join('')]]);
 const starting=()=>[a,b].map(t=>[n[t],baseline(t).toFixed(6)]);
 const keyline=()=>'<div class="keyline"><span><b>+</b> '+n[a]+'</span><span><b>−</b> '+n[b]+'</span></div>';
 const shiftRows=()=>ledger('Seed',g.seedGap)+ledger('Résumé',g.resumeGap);
 const rawShift=()=>[['Seed',signed(g.seedGap,6)],['Résumé',signed(g.resumeGap,6)]];
 const signedNote=' Signed values use '+n[a]+'’s perspective. MI calculates totals before rounding each displayed value.';
 let body='',raw='';
 if(i===0){
  body='<div class="scoreList">'+[a,b].map(t=>'<div>'+badge(t,'Seed '+seed(t))+'<b>'+score(baseline(t))+' MI</b></div>').join('')+'</div>';
  raw=rawValues(starting(),' The values below already include the baseline weight of '+MI_SCORE_WEIGHTS.baseline+'.');
 }else if(i===1){
  const target=g.shift===0?'No net shift':Readout.amount(g.shift)+' MI toward '+edgeName(g.shift);
  body='<div class="resultBox">'+(g.shift===0?'':logo(g.shift>0?a:b))+'<div><span class="eyebrow">Combined shift</span><strong>'+target+'</strong></div></div>'+keyline()+shiftRows();
  raw=rawValues([...rawShift(),['Net shift',signed(g.shift,6)]],signedNote);
 }else if(i===2){
  const tied=g.pick===null;
  body='<div class="deltaResult">'+(tied?'':logo(g.pick))+'<div><span class="eyebrow">'+(tied?'No pick':Readout.lean(g.delta))+'</span><strong>'+pickLabel(g)+'</strong></div><b>'+(tied?'0.0':unit(Math.abs(g.delta)))+' <small>MI</small></b></div>';
  raw=rawValues([[tied?'Tie':n[g.pick]+' lead',Math.abs(g.delta).toFixed(6)]]);
 }else{
  body=keyline()+ledger('Weighted baseline',g.gap,true)+shiftRows()+ledger('Net shift',g.shift,true)+ledger('Final Delta',g.delta,true);
  raw=rawValues([...starting().map(([label,v])=>[label+' weighted baseline',v]),['Weighted baseline gap',signed(g.gap,6)],...rawShift(),['Net shift',signed(g.shift,6)],[n[a]+' final',g.scores[0].toFixed(6)],[n[b]+' final',g.scores[1].toFixed(6)],['Final Delta',signed(g.delta,6)]],signedNote);
 }
 const replace=dlg.open&&dlg.dataset.kind==='calculation';
 modal(titles[i],tabs+body+raw,{kind:'calculation',symbol:'calc',kicker:gameContext(),push:!replace,focus:replace?'[data-act=calc'+i+']':'',foot:button('guide',icon('book')+'Model guide','quiet')+button('close','Done','solid')});
}
function baseline(t){return g.baselines[t===a?0:1]}
function vol(){
 const levels=['Stable','Low','Moderate','High','Extreme'];
 const chances=[a,b].map((t,i)=>n[t]+' '+miFormatProbability(g.probabilities[i])).join(' · ');
 const scale='<div class="volScale">'+levels.map((t,i)=>'<span class="'+(g.tier===t?'marked':'')+'"><b>'+t+'</b><small>'+['1–29','30–49','50–69','70–84','85–100'][i]+'</small></span>').join('')+'</div>';
 const body='<div class="volHero">'+gauge(g.vol)+'<div><strong>'+g.tier+'</strong><p>'+chances+'</p></div></div>'+scale+
 '<p class="copy">Volatility measures uncertainty about the winner. A 50/50 matchup scores 100. A 90/10 matchup scores 37.</p>'+
 disclosures([['Playing style',inputTable(5,n[a],n[b],stats)+'<p>These four style readings are separate from the win probabilities and the volatility meter.</p>'],['How the rating works','<p>Use either team’s unrounded win probability p, from 0 to 1. Round 1 + 396 × p × (1 − p) to the nearest whole number. Swapping teams leaves volatility unchanged.</p>']]);
 modal('Matchup volatility',body,{symbol:'gauge',kicker:n[a]+' vs '+n[b],kind:'volatility',foot:button('guide',icon('book')+'Model guide','quiet')+button('close','Done','solid')});
}
function guide(){
 const bands=(list,tie)=>'<div class="rules">'+line(tie,'Exactly 0')+list.map(([val,label],i)=>line(label,(i===0?'Above 0':Math.round(list[i-1][0]*100))+(val===Infinity?' and up':' to under '+Math.round(val*100)))).join('')+'</div>';
 modal('Model guide',disclosures([
 ['How to read the pick','<p>Each team’s score combines weighted Baseline MI, tournament seed and the continuous résumé index. A lower seed number helps. The higher unrounded score wins the pick. An exact tie is a Push.</p><p>Full math shows how the three terms add up. Positive values favor the first team. Negative values favor the second.</p><p>The raw score is approximately '+MI_SCORE_WEIGHTS.baseline.toFixed(6)+' × raw Baseline MI + '+MI_SCORE_WEIGHTS.resume.toFixed(6)+' × résumé index − '+MI_SCORE_WEIGHTS.seed.toFixed(6)+' × seed / 5. The model uses full precision and displays scores multiplied by 100.</p>'],
 ['Win probability and volatility','<p>Let L be the first team’s raw score minus the second team’s. Its win probability is 1 / (1 + exp(−L)). The other team gets the remaining probability.</p><p>Volatility measures uncertainty about the winner. With either win probability p, round 1 + 396 × p × (1 − p). A 50/50 matchup scores 100. Team style readings are separate.</p>'],
 ['Final pick labels','<p>The size of the final MI gap determines the lean. MI measures the model’s advantage in index units. It does not predict a basketball point margin.</p>'+bands(Readout.leanBands,'Push')],
 ['Interaction strength','<p>All five channels are diagnostics. They compare playing styles and never change the pick, win probabilities or volatility. Each side of the scale spans 175 diagnostic units and expands equally for larger edges.</p>'+bands(Readout.edgeBands,'Even')+'<p>Labels use full precision. An edge can round to a boundary without reaching it. Exact zero alone is even.</p>'],
 ['Reading the title path','<p>The linked rounds show projected opponents. Each Delta is signed from the followed team’s perspective. A diamond means the opponent had the higher weighted baseline and seed plus résumé reversed that lead.</p>'],
 ['Scenarios and saved picks','<p>Try the other team to preview changes to later games. The model’s bracket stays intact. Undo reverses the last change. Save keeps the matchup and its picks in this browser. Saved matchups and shared links keep the tournament year, teams and your choices. The current model supplies the forecast.</p>'],
 ['Field and limitations','<p>'+release+' uses fixed weights estimated from 2011–2025 tournaments. Historical forecasts can overlap the training data. Some season cutoff dates remain unverified. The bracket shows projections.</p>']
 ]),{symbol:'book',kicker:release,kind:'guide',foot:button('close','Done','solid')});
}


function channels(){
 const scale=Math.max(1.75,...g.edges.map(Math.abs));
 const sorted=order();
 const items=sorted.map((i,rank)=>{
 const e=g.edges[i],who=e>0?n[a]:e<0?n[b]:null;
 const bar=(side,f)=>'<span data-bar="'+i+side+'" class="bar '+side+'" style="width:'+Math.max(0,50*e*f/scale)+'%"></span>';
 const description='<div class="evidence"><p>'+insight(i)+'</p>'+inputTable(i,n[a],n[b],stats)+disclosures([['What MI compares','<p>'+channelMeanings[i]+'</p>']])+'<p class="raw"><b>'+signed(e,3)+' raw diagnostic edge</b> from '+n[a]+'’s perspective. The displayed reading equals this value × 100. It adds no points to either score.</p></div>';
 return button('explain'+i,'<span class="metricName">'+ch[i]+'<small>'+Readout.edge(e)+'</small></span><span class="track" aria-hidden="true">'+bar('left',1)+bar('right',-1)+'</span><span class="edge"><b>'+unit(Math.abs(e)).replace(/^\+/,'')+'</b><span>'+(who||'Even')+'</span></span>'+icon('next'),'channel'+(rank<2?' major':''),'aria-expanded="'+opened.has(i)+'" aria-controls="why'+i+'"')+
 '<div class="detail" id="why'+i+'" '+(opened.has(i)?'':'hidden')+'>'+description+'</div>'
 }).join('');
 const [before,after]=Readout.scoringStory(g,n);
 const inputs=button('metric0','<span class="label">Weighted base</span><span class="starts">'+[a,b].map(t=>'<span><span>'+n[t]+'</span><b>'+score(baseline(t))+'</b></span>').join('')+'</span>','metric baselineTile','aria-label="Weighted baseline MI, '+[a,b].map(t=>n[t]+' '+score(baseline(t))+' MI').join(', ')+'. Show weighted baseline scores."')+
  button('metric1','<span class="label">Seed + résumé</span><b>'+unit(Math.abs(g.shift))+' <small>MI</small></b><span class="toward">'+(g.shift===0?'No change':'Toward '+edgeName(g.shift))+'</span>','metric shiftTile','aria-label="Combined shift from seed and résumé, '+(g.shift===0?'no change':Readout.amount(g.shift)+' MI toward '+edgeName(g.shift))+'. Show details."');
 const outcome=button('metric2',(g.pick===null?'':logo(g.pick))+'<span class="verdict"><span class="label">'+(g.pick===null?'No pick':'Model pick')+'</span><strong>'+pickLabel(g)+'</strong></span><span class="finalLead"><span class="label">Final Delta</span><b>'+unit(Math.abs(g.delta))+'<small> MI</small></b></span>'+icon('next'),'metric finalPick','aria-label="Three-variable model pick, '+(g.pick===null?'Push, tied':n[g.pick]+' by '+Readout.amount(g.delta)+' MI')+'. Show Final Delta."');
 const story='<p class="scoreStory"><svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 5v7a4 4 0 0 0 4 4h12m-5-5 5 5-5 5"/></svg><span><strong>'+before+'</strong> '+after+'</span></p>';
 return '<section class="panel channels"><div class="cap"><h2>Interaction channels</h2>'+button('math',icon('calc')+'Score math','mathTrigger')+'</div><div class="names"><span>Diagnostic</span><div class="row"><b>'+n[a]+'</b><b>'+n[b]+'</b></div><span>Style edge</span></div>'+items+
 '<div class="metrics" role="group" aria-label="How baseline MI, seed and résumé determine the pick">'+inputs+outcome+'</div>'+story+'</section>';
}

function pathView(){
 route=path(tree,follow);
 const favorable=n.filter((_,i)=>i!==follow&&game(follow,i).pick===follow).length;
 const flipped=route.filter(x=>x.win&&x.g.base===x.other&&x.g.pick===follow);
 const lead=flipped.map(({g})=>g.seedGap===g.resumeGap?-1:g.seedGap>g.resumeGap?0:1);
 const counts=terms.map((_,i)=>lead.filter(z=>z===i).length), max=Math.max(...counts);
 const note=max>1?'In '+(max===flipped.length?'all '+max:max+' of '+flipped.length)+' marked games, <strong>'+terms[counts.indexOf(max)]+'</strong> gives '+n[follow]+' its biggest boost.':
 (route.at(-1).win?'<strong>Projected champion.</strong> '+n[follow]+' wins all '+(route.length===7?'seven':'six')+' games.':'<strong>Projected exit.</strong> '+n[follow]+' falls to '+n[route.at(-1).other]+' in the '+rounds[round(route.at(-1).i)]+'.');
 const alt=slot<0?null:tree[slot][2]===a?b:a;
 return '<section class="path panel"><div class="cap"><h2>Path to the title</h2>'+button('follow',logo(follow)+'<span>'+n[follow]+'</span>'+icon('down'),'','aria-label="Follow a team, currently '+n[follow]+'"')+'</div><div class="legend"><span>'+(flipped.length?'<i></i> '+'Seed and résumé reverse the baseline lead in marked games':'Projected opponents')+'</span><span>Δ MI</span></div><div class="routes">'+route.map(({i,other,win,g:m})=>button('route'+i,'<span class="stage'+(win&&m.base===other&&m.pick===follow?' reversal':'')+'">'+mini[round(i)]+'</span>'+logo(other)+'<span>'+n[other]+'</span><b>'+(changes[i]!==undefined?(win?'Picked':'Out'):unit(m.delta))+'</b>'+icon('next'),'route '+(slot===i?'selected':''),(slot===i?'aria-current="step" ':'')+'aria-label="'+rounds[round(i)]+' versus '+n[other]+', '+(win?'advances':'eliminated')+(win&&m.base===other&&m.pick===follow?', '+n[other]+' led on Baseline MI but MI favors '+n[follow]+' after seed and résumé':'')+', Delta '+unit(m.delta)+'"')).join('')+'</div><p class="note">'+(favorable===n.length-1?'MI favors '+n[follow]+' against all '+favorable+' opponents. ':'')+note+'</p>'+
 (slot<0?'<p class="note">'+(special?'This comparison is separate from the projected bracket.':'These teams do not meet on this path.')+'</p>'+button('bracket',icon('bracket')+'View projected games','cta'):button('try',icon('route')+'Try '+n[alt]+' instead','cta'))+'</section>';
}
const savedIndex=()=>saved.findIndex(s=>serial(s)===serial(snapshot()));
const isScenario=()=>Object.keys(changes).length>0;
const mode=()=>special?specialName(special):isScenario()?'My scenario':hasPair()&&slot<0?'Head-to-head':'MI forecast';
function render(focus,announce=true){
 if(building){setup.draw(focus);return}
 $('.share').disabled=!hasPair();
 if(!hasPair()){
   main.innerHTML='<section class="panel recover"><h1>'+year+' tournament</h1>'+
    (invalidLink?'<p role="alert">This link could not be opened. Choose a matchup or open a saved one.</p>':'')+
    button('home','Set up a matchup','solid')+button('bracket','View bracket','quiet')+button('saved','Saved matchups','quiet')+'</section>';
   return;
 }
 // Refresh preserves the selected teams and round. Only Compare writes a new log entry.
 history.replaceState(null,'',link());
 g=game(a,b);slot=!special&&r===meeting(a,b)?slotFor(tree,a,b):-1;
 const isSaved=savedIndex()>=0, old=Object.fromEntries([...main.querySelectorAll('.bar')].map(el=>[el.dataset.bar,el.style.width])),prev=main.querySelector('.needle')?.style.transform;
 const side=slot<0?'Quick comparison':r<rounds.length-2?region(a):'National';
 main.style.setProperty('--left',color(a));main.style.setProperty('--right',color(b));
 const left=palette(info[a],stats[n[a]].third),right=palette(info[b],stats[n[b]].third);
 main.style.setProperty('--lstroke',left.bar);main.style.setProperty('--rstroke',right.bar);
 main.classList.toggle('pattern',contrast(color(a),color(b))<1.45);
 main.innerHTML=(warnings.length?'<p class="note" role="status">'+warnings.map(miEscapeHtml).join(' · ')+'</p>':'')+'<div class="context">'+button('bracket',icon('bracket')+year+' '+icon('next')+(special?specialName(special):side+icon('next')+rounds[r])+icon('down'),'crumb')+'<div class="actions">'+(undo.length?button('undo',icon('undo')+'Undo'):'')+(isScenario()?button('reset',icon('lock')+'Model','','aria-label="Restore model forecast"'):'<span>'+icon('lock')+mode()+'</span>')+button('save',icon('save',isSaved)+'<span class="saveText">'+(isSaved?'Saved':'Save')+'</span>',isSaved?'isSaved':'','data-tip="'+(isSaved?'Remove bookmark':'Save this matchup')+'" aria-label="'+(isSaved?'Remove saved matchup':'Save matchup')+'" aria-pressed="'+isSaved+'"')+'</div></div>'+
 '<h1 class="sr">'+n[a]+' versus '+n[b]+'</h1>'+
 (isScenario()?'<div class="status">My scenario · '+n[tree.at(-1)[2]]+' wins the title'+(slot>=0&&changes[slot]!==undefined?' · You picked '+n[tree[slot][2]]:'')+'</div>':'')+
 '<section class="board panel"><div class="arena">'+team(a,0)+team(b,1)+'</div>'+
 '<div class="summary">'+button('metric2',(g.pick===null?'':logo(g.pick))+'<span><span class="label">Model pick '+icon('info')+'</span><strong>'+pickLabel(g)+'</strong><small>'+Readout.lean(g.delta)+'</small></span>','pick','aria-label="Model pick '+pickLabel(g)+', '+Readout.lean(g.delta)+'. Inspect the final gap"')+'<p>'+explanation()+'</p>'+
 button('vol',gauge(g.vol)+'<span><span class="label">Volatility '+icon('info')+'</span><strong>'+g.tier+'</strong></span>','vol','aria-label="Volatility '+g.vol+' of 100, '+g.tier+'. Uncertainty about the winner. Learn more"')+'</div></section>'+
 (impact&&!special&&r===meeting(a,b)?impact.notice(a,b,r):'')+
 '<nav class="resultTools" aria-label="Matchup tools">'+button('editSetup',icon('people')+'Edit matchup')+button('scorecard',icon('chart')+'Full scorecard')+button('log',icon('undo')+'Matchup log')+button('home',icon('bracket')+'New matchup')+'</nav>'+
 '<div class="grid">'+channels()+pathView()+'</div><div class="foot"><span>'+release+' &nbsp;·&nbsp; '+mode()+'</span>'+button('guide','Model guide '+icon('info'))+'</div>';
 function animate(el,prop,before){if(!before||before===el.style[prop])return;const after=el.style[prop];el.style[prop]=before;void el.offsetWidth;el.style[prop]=after}
 main.querySelectorAll('.bar').forEach((el,i)=>animate(el,'width',old[el.dataset.bar]));animate($('.needle'),'transform',prev);
 if(focus)main.querySelector('[data-act="'+focus+'"]')?.focus({preventScroll:true});
 if(announce)$('#announce').textContent=n[a]+' versus '+n[b]+'. MI pick '+(n[g.pick]||'Push')+'. '+Readout.lean(g.delta)+'. Matchup volatility '+g.vol+' out of 100, '+g.tier+'. '+mode()+'.';
 main.querySelectorAll('button').forEach(el=>{if(/^(team[01]|follow|guide|try|share|bracket|vol|metric[0-2]|math)$/.test(el.dataset.act))el.setAttribute('aria-haspopup','dialog')});
 tips.result({matchup:[a,b,r,special].join('/'),onPath:slot>=0,opening:expanded&&r===0,
   championship:r===rounds.length-1,push:g.pick===null,changed:focus==='undo'});
 document.title=n[a]+' vs '+n[b]+' | Madness Index';
}

function picker(i){
 editSide=i;
 const slots=[a,b];
 const pair='<div class="selectPair">'+slots.map((t,j)=>button('edit'+j,badge(t,'Seed '+seed(t)+' · '+region(t))+icon('down'),'pickSide','aria-pressed="'+(i===j)+'"')).join('')+'</div>';
 const search='<label class="find">'+icon('search')+'<input type="search" placeholder="School or nickname" autocomplete="off" aria-label="Search the '+year+' field" autofocus id="search"></label>';
 const regions=['All','East','Midwest','South','West'];
 modal('Change team',pair+search+segments(regions,0,'Filter by region','region')+'<div class="listHead" id="count" role="status"></div><div id="options" class="optionList"></div>',{kind:'picker',symbol:'people',kicker:year+' field · '+n.length+' teams',push:!dlg.open});
 let filter=0;
 const options=()=>{
 const q=$('#search').value.toLowerCase().trim();
 const matches=n.map((_,t)=>t).filter(t=>(!filter||region(t)===regions[filter])&&(n[t]+' '+nicknames[t]+' '+region(t)).toLowerCase().includes(q)).sort((x,y)=>n[x].localeCompare(n[y]));
 $('#count').textContent=matches.length+' '+(matches.length===1?'team':'teams')+' · Replacing '+n[slots[i]];
 $('#options').innerHTML=matches.map(t=>{
   const current=t===slots[i],blocked=t===slots[1-i];
   return button('select'+t,'<span class="seedNo">'+seed(t)+'</span>'+logo(t)+'<span class="optName">'+n[t]+'</span><span class="optMeta">'+(blocked?'Opponent':current?'Selected':region(t))+'</span>'+icon(current?'check':blocked?'lock':'next'),'teamOption'+(current?' current':''),blocked||current?'disabled':'');
 }).join('')||'<div class="empty"><b>No matching teams</b><p>Try another name or region.</p>'+button('clearFilter','Show all teams','quiet')+'</div>';
 $('#options').scrollTop=0;
 if($('#modal [data-act=clearFilter]'))$('#modal [data-act=clearFilter]').onclick=()=>{$('#search').value='';setRegion(0);$('#search').focus()};
 };
 function setRegion(z){filter=z;$('#modal .segments').querySelectorAll('button').forEach((el,k)=>el.setAttribute('aria-pressed',k===z));options()}
 $('#modal .segments').querySelectorAll('button').forEach((b,k)=>b.onclick=()=>setRegion(k));
 options();$('#search').oninput=options;
 $('#search').onkeydown=e=>{if(['ArrowDown','Enter'].includes(e.key)&&!e.isComposing){e.preventDefault();const first=$('#options button:enabled');if(e.key==='Enter')first?.click();else first?.focus()}};
 $('#options').onkeydown=e=>{
  if(!['ArrowUp','ArrowDown'].includes(e.key))return;
  const rows=[...$('#options').querySelectorAll('button:enabled')],p=rows.indexOf(e.target);e.preventDefault();
  (rows[p+(e.key==='ArrowUp'?-1:1)]||(e.key==='ArrowUp'?$('#search'):e.target)).focus();
 };
}
function gamesCard(x,y,p,i,z,rows){
 const match=game(x,y),override=changes[i]!==undefined;
 return button('game'+i,'<span class="gameCardHeader"><span>'+(z<rounds.length-2?region(x):rounds[z])+'</span><span>'+Readout.lean(match.delta)+' · '+Readout.amount(match.delta)+' MI</span></span>'+
 [x,y].map(t=>'<span class="gameTeam"><span class="seedNo">'+seed(t)+'</span>'+logo(t)+'<span>'+n[t]+'</span>'+(t===p?'<b>'+icon('check')+(override?'Your pick':'MI pick')+'</b>':'')+'</span>').join('')+(impact?impact.card(i,rows):''),'gameCard'+(i===slot?' current':''),i===slot?'aria-current="true"':'');
}


function bracket(){
 let z=impact&&!hasPair()?impact.firstRound():r;
 const rows=impact?.data();
 const report=impact?button('dependencies',icon('route')+'Bracket dependency report'+icon('next'),'impactLink','aria-haspopup="dialog"'):'';
 const labels=['R64','R32','S16','E8','F4','Title'];
 if(expanded)labels.unshift('OR');
 const tabs=labels.map((label,i)=>button('round'+i,label,'round','aria-label="'+rounds[i]+'" aria-pressed="'+(i===z)+'"')).join('');
 modal(year+' bracket','<div class="champion">'+badge(tree.at(-1)[2],'Projected champion')+icon('trophy')+'</div>'+report+'<div id="rounds"  role="group" aria-label="Choose a round" style="--pos:'+z+'">'+tabs+'</div><div id="gamesTitle" aria-live="polite"></div><div id="games"></div>',{kind:'bracket',kicker:mode(),symbol:'bracket'});
 const strip=$('#rounds'),buttons=[...strip.querySelectorAll('button')],last=buttons.length-1;
 if(expanded)strip.style.setProperty('--round-count',buttons.length);
 function games(next){
 z=next;strip.style.setProperty('--pos',z);
 buttons.forEach((b,i)=>{b.setAttribute('aria-pressed',i===z);b.tabIndex=i===z?0:-1});
 const count=(starts[z+1]??tree.length)-starts[z];
 $('#gamesTitle').textContent=rounds[z]+' · '+count+(count===1?' game':' games');
 $('#games').innerHTML=tree.map(([x,y,p],i)=>round(i)!==z?'':gamesCard(x,y,p,i,z,rows)).join('');$('#games').scrollTop=0;
 }
 games(z);
 buttons.forEach((b,i)=>b.onclick=()=>games(i));
 strip.onkeydown=e=>{
 const target={ArrowRight:Math.min(last,z+1),ArrowLeft:Math.max(0,z-1),Home:0,End:last}[e.key];
 if(typeof target!=='number')return;
 e.preventDefault();games(target);buttons[target].focus();
 };
 let startX=null,dragging=false,skip=false;
 const nearest=x=>Math.max(0,Math.min(last,Math.floor(buttons.length*(x-strip.getBoundingClientRect().left)/strip.clientWidth)));
 strip.onpointerdown=e=>{if(e.button===0){startX=e.clientX;skip=false}};
 strip.onpointermove=e=>{
 if(startX===null||!dragging&&Math.abs(e.clientX-startX)<6)return;
 dragging=true;strip.setPointerCapture(e.pointerId);
 strip.style.setProperty('--pos',nearest(e.clientX));
 };
 strip.onpointerup=e=>{if(dragging){games(nearest(e.clientX));buttons[z].focus();skip=true}dragging=false;startX=null};
 strip.onpointercancel=()=>{dragging=false;startX=null;strip.style.setProperty('--pos',z)};
 strip.addEventListener('click',e=>{if(skip&&e.detail){e.stopImmediatePropagation();skip=false}},true)
}


function attempt(){
 const current=tree[slot][2],next=current===a?b:a, edits={...changes,[slot]:next};
 if(g.pick===next) delete edits[slot];
 if(impact&&round(slot)===0)return impact.preview({[slot]:next});
 const {tree:copy,dropped}=branch(tree,edits,changes);
 dropped.forEach(i=>delete edits[i]);plan={copy,edits};
 const diffs=copy.flatMap(([x,y,p],i)=>copy[i]===tree[i]?[]:[
 '<div class="changeStep"><span class="stepRound">'+rounds[round(i)]+'</span>'+badge(p,n[x]+' vs '+n[y])+'<span class="stepMeta">'+(i===slot?'Your choice':edits[i]!==undefined?'Your pick':tree[i][2]===p?'Pick holds':'MI pick')+'</span></div>']);
 const champ='<div class="beforeAfter"><div><small>Current champion</small>'+badge(tree.at(-1)[2])+'</div><div><small>New projection</small>'+badge(copy.at(-1)[2])+'</div></div>';
 const warning=dropped.length?'<div class="notice">'+icon('alert')+'<div><b>These picks would be removed</b><p>'+dropped.map(i=>rounds[round(i)]+' · '+n[changes[i]]).join('<br>')+'</p>These teams can no longer advance.</div></div>':'';
 const compactPreview=diffs.length>3||(diffs.length>1&&matchMedia('(max-width:660px) and (max-height:700px)').matches);
 modal('Advance '+n[next]+'?',champ+(compactPreview?disclosures([[diffs.length+' games affected',diffs.join('')]]):'<div class="listHead">'+diffs.length+' of '+tree.length+' games affected</div>'+diffs.join(''))+warning+'<p class="caption">'+(Object.keys(edits).length?'This changes your scenario only. You can undo it.':'This restores the model forecast.')+'</p>',{symbol:'route',kind:'scenario',kicker:'Scenario preview · '+rounds[r],foot:button('close','Cancel','quiet')+button('apply','Apply changes','solid')});
}
function followSheet(){
 modal('Follow a team','<p class="copy">Choose a team to see its projected opponents. Positive Delta values favor the team you follow.</p>'+[a,b].map(t=>{
  const trail=path(tree,t),last=trail.at(-1),wins=trail.filter(x=>x.win).length;
  return button('track'+t,badge(t,wins+' '+(wins===1?'win':'wins')+' · '+(last.win?'Projected champion':'Out in the '+rounds[round(last.i)]))+icon(follow===t?'check':'next'),'followChoice'+(follow===t?' current':''),'aria-pressed="'+(follow===t)+'"');
 }).join(''),{symbol:'route',kicker:'Path to the title',kind:'follow'});
}
function removeSheet(i){
 const s=saved[i];if(!s)return;
 modal('Remove saved matchup?',boardlet(s.a,s.b)+'<p class="copy">This removes the saved copy from this browser. Your open matchup and the model forecast stay intact.</p>',{symbol:'trash',kicker:'Saved matchups',kind:'remove',foot:button(stack.length||dlg.open?'back':'close','Cancel','quiet')+button('remove'+i,icon('trash')+'Remove','danger')});
}
function save(){
 const at=savedIndex();if(at>=0)return removeSheet(at);
 saved.unshift(snapshot());write();render('save',false);toast(storeOK?'Matchup saved in this browser.':'Storage unavailable. Saved for this session only.',storeOK?'save':'alert');
}
function savedSheet(){
 const cards=saved.map((s,i)=>{
 const match=game(s.a,s.b),scenario=Object.keys(s.changes).length,champ=branch(original,s.changes).tree.at(-1)[2];
 return '<div class="savedRow">'+button('load'+i,'<span class="savedTeams">'+logo(s.a)+logo(s.b)+'</span><span class="savedText"><b>'+n[s.a]+' vs '+n[s.b]+'</b><small>'+(specialName(s.special)||(scenario?'Scenario':'MI forecast'))+' · '+pickLabel(match)+' · '+Readout.lean(match.delta)+'</small><small>Champion · '+n[champ]+'</small></span>'+icon('next'),'savedItem')+button('forget'+i,icon('trash'),'circle','aria-label="Remove '+n[s.a]+' vs '+n[s.b]+'"')+'</div>'
 }).join('');
 modal('Saved matchups',cards||'<div class="empty">'+icon('save')+'<b>Keep a matchup for later</b><p>Save both teams and all your bracket choices together in this browser.</p>'+(hasPair()?boardlet():'')+'</div>',{kind:'saved',symbol:'save',kicker:saved.length+' saved · '+(storeOK?'This browser':'Session only'),push:false,foot:hasPair()&&savedIndex()===-1?button('saveHere',icon('save')+'Save this matchup','solid'):button('close','Done','solid')});
}
function share(){
 const text=n[a]+' '+score(g.scores[0])+' vs '+n[b]+' '+score(g.scores[1])+' MI\nModel pick · '+pickLabel(g)+' · '+Readout.lean(g.delta)+'\n'+explanation()+'\nVolatility · '+g.tier+' ('+g.vol+'/100)\n'+mode()+' · Projected champion '+n[tree.at(-1)[2]]+(slot>=0&&changes[slot]!==undefined?'\nYour pick · '+n[tree[slot][2]]:'')+'\n'+release;
 const url=link();
 modal('Share matchup',boardlet()+'<div class="sharePreview"><b>'+pickLabel(g)+' · '+Readout.lean(g.delta)+'</b><p>'+explanation()+'</p>'+line('Volatility',g.tier+' · '+g.vol+'/100')+line('Projected champion',n[tree.at(-1)[2]])+(slot>=0&&changes[slot]!==undefined?line('Your pick',n[tree[slot][2]]):'')+'</div><p class="caption">'+icon('lock')+'Anyone with this link can open the matchup and see your scenario.</p><div id="copied" role="status"></div>',{kind:'share',symbol:'share',kicker:mode(),foot:button('copy',icon('copy')+'Copy summary','quiet')+button('link',icon('link')+'Copy link','solid')});
 const status=$('#copied');
 for(const id of ['copy','link'])$('#modal [data-act='+id+']').onclick=async()=>{
  const value=id==='copy'?text:url;try{await navigator.clipboard.writeText(value);status.innerHTML=icon('check')+(id==='copy'?'Summary copied':'Link copied')}
  catch{status.innerHTML='<label>Use Copy on the selected text.<textarea readonly rows="4"></textarea></label>';const field=status.querySelector('textarea');field.value=value;field.focus();field.select()}
 };
}


// Leave the draft intact in browser history when opening a bracket game.
function openPair(x,y,t,f='team0',z=meeting(x,y),kind=''){
 if(building){
   const q=new URLSearchParams({year,a:n[x],b:n[y],round:Courtside.rounds[z],run:1});
   return location.assign('matchup.html?'+q);
 }
 if(x!==a||y!==b||r!==z||special!==kind)recordPair(x,y,z,kind);
 special=kind;
 a=x;b=y;follow=t;r=z;dlg.close();render(f);window.scrollTo(0,0)}
function openSaved(s){
 if(building)return location.assign('matchup.html?year='+year+'#mi='+encodeURIComponent(serial(s)));
 if(hasPair())undo.push(snapshot());restore(s);dlg.close();render('team0');window.scrollTo(0,0)}
function more(){
 const item=(id,heading,desc,symbol)=>button(id,icon(symbol)+'<span><b>'+heading+'</b><small>'+desc+'</small></span>'+icon('next'),'menuLine');
 modal('More',(hasPair()?item('scorecard','Full scorecard','Tournament Identity, Seed Fit, Profile Marks and glossary','chart'):item('home','Set up a matchup','Choose teams, round or Sandbox','people'))+
  (impact?item('dependencies','Bracket dependency report','Opening Round results and affected picks','route'):'')+
  item('leaders','Field Leaders','Top teams in the '+year+' field','trophy')+
  item('log','Matchup log','Recent comparisons on this device','undo')+
  item('season','Tournament year',year+' · Change the field','bracket')+
  tips.menu()+item('guide','Model guide','Scoring, volatility and bracket scenarios','book'),{symbol:'book'});
}
function selection(){
 const args=new URLSearchParams({year,a:n[a],b:n[b],round:special==='playin'?'First4':Courtside.rounds[r]});
 if(special==='sandbox')args.set('sandbox','1');
 return args;
}
function editSetup(){
 const args=selection();
 location.assign('index.html?'+args);
}
function scorecard(){
 if(!hasPair())return home();
 const args=selection();
 args.set('view','scorecard');args.set('expand','1');
 if(special)args.set('special',special);
 location.assign('detail.html?'+args+'#mi='+encodeURIComponent(serial(snapshot())));
}
function leaders(){
 const groups=miBuildFieldLeaderViewModels();
 const rows=groups.map(group=>[miEscapeHtml(group.label),group.leaders.map(l=>{
   const team=n.indexOf(l.team.name);
   return '<div class="leaderRow">'+badge(team,'Seed '+seed(team)+' · '+region(team))+'<b>'+miEscapeHtml(l.valueText)+'</b></div>';
 }).join('')]);
 modal('Field Leaders',disclosures(rows)+'<p class="copy">Style Volatility compares individual teams. Matchup volatility measures uncertainty about the winner.</p>',{symbol:'trophy'});
}
function log(){
 const rows=miLoadLog().map((entry,i)=>{
   const x=n.indexOf(entry.teamA), y=n.indexOf(entry.teamB);
   const label=miEscapeHtml(entry.teamA)+' vs '+miEscapeHtml(entry.teamB);
   const detail=(Number(entry.season)||'Earlier entry')+' · '+(entry.sandbox?'Sandbox':miEscapeHtml(getRoundLabelFromCode(entry.round)||'Comparison'));
   const body='<span><b>'+label+'</b><small>'+detail+'</small></span>';
   return !building && entry.season===year && x>=0 && y>=0 && x!==y && !entry.sandbox && entry.round!=='First4' ?
    button('recent'+((x*n.length+y)*rounds.length+(eligible(x,y,Courtside.rounds.indexOf(entry.round))?Courtside.rounds.indexOf(entry.round):meeting(x,y))),body+icon('next'),'menuLine'):Courtside.years.includes(Number(entry.season))?button('history'+i,body+icon('next'),'menuLine'):'<div class="menuLine">'+body+'</div>';
 }).join('');
 modal('Matchup log',(rows||'<p>Choose a team or open a bracket game to start your log.</p>')+
   '<p class="copy">Open a matchup from this field to compare it again. The full scorecard has the complete log and sandbox.</p>',
   {symbol:'undo',foot:hasPair()?button('scorecard','Full scorecard','solid'):button('close','Done','solid')});
}
function revisit(entry){
 if(!entry)return;
 const q=new URLSearchParams({year:entry.season,a:entry.teamA,b:entry.teamB});
 if(entry.sandbox){
   q.set('special','sandbox');
   if(Courtside.rounds.includes(entry.sandboxRound))q.set('round',entry.sandboxRound);
 }
 else if(entry.round==='First4')q.set('special','playin');
 else q.set('round',entry.round);
 location.assign('matchup.html?'+q);
}
function season(){
 modal('Tournament year','<div class="yearGrid">'+Courtside.years.map(y=>button('year'+y,y,'','aria-pressed="'+(y===year)+'"')).join('')+'</div>'+
 '<p class="copy">Saved matchups stay with their tournament year. Save your scenario before changing fields.</p>',{symbol:'bracket',
 foot:isScenario()&&savedIndex()<0?button('saveHere','Save scenario','solid'):''});
}
const actions={
 ...tips.actions,more,scorecard,leaders,log,season,editSetup,
 dependencies:()=>impact?.report(),round64:()=>impact?.browse(1),
 theme:()=>{night=!night;setTheme();try{localStorage.setItem('mi-courtside',night?'dark':'light')}catch{}render(null,false)},
 close:()=>dismissDialog(dlg),home,match:()=>{if(!hasPair())return home();$('.team').focus();window.scrollTo(0,0)},share,guide,math:()=>metric(3),bracket,save,
 team0:()=>picker(0),team1:()=>picker(1),
 vol,
 follow:followSheet,
 try:attempt,apply:()=>{undo.push(snapshot());tree=plan.copy;changes=plan.edits;follow=tree[slot][2];dlg.close();render('undo');window.scrollTo(0,0);toast('Projected champion · '+n[tree.at(-1)[2]])},
 undo:()=>{if(!undo.length)return;restore(undo.pop());render('team0');window.scrollTo(0,0);toast('Restored '+mode()+' · '+n[tree.at(-1)[2]])},
 reset:()=>{undo.push(snapshot());changes={};tree=original;openPair(a,b,follow,'team0',r,special);toast('Model forecast restored. Undo to return.')},
 saved:savedSheet,back:popSheet,clearToast:()=>$('#toast').replaceChildren(),
 saveHere:()=>{dlg.close();save()}
};
document.addEventListener('click',e=>{
 const btn=e.target.closest('[data-act]');if(!btn||btn.disabled)return;
 const id=btn.dataset.act;if(Object.hasOwn(actions,id)){actions[id]();return}
 const m=id.match(/^([a-z]+)(\d+)$/);if(!m)return;const i=Number(m[2]);
 switch(m[1]){
 case 'impact':impact?.details(i);break;
 case 'history':revisit(miLoadLog()[i]);break;
 case 'recent':{const x=Math.floor(i/(n.length*rounds.length)),y=Math.floor(i/rounds.length)%n.length;openPair(x,y,x,'team0',i%rounds.length);break}
 case 'year':if(i===year)dlg.close();else if(Courtside.years.includes(i))location.assign('index.html?year='+i);break;
 case 'select':{
   const x=editSide?a:i,y=editSide?i:b;
   const kind=permitted(special,x,y,r)?special:'';
   openPair(x,y,i,'team'+editSide,kind==='sandbox'?r:meeting(x,y),kind);break
 }
 case 'track':follow=i;dlg.close();render('follow');break;
 case 'load':openSaved(saved[i]);break;
 case 'game':openPair(tree[i][0],tree[i][1],tree[i][2]);break;
 case 'route':openPair(follow,route.find(x=>x.i===i).other,follow);break;
 case 'calc':case 'metric':metric(i);break;
 case 'edit':picker(i);break;
 case 'forget':removeSheet(i);break;
 case 'remove':{
   saved.splice(i,1);write();
   if(stack.length){stack.length=0;savedSheet();render(null,false)}
   else {dlg.close();render('save',false);toast(storeOK?'Removed from saved matchups.':'Browser storage unavailable.')}
   break
 }
 case 'explain':{toggleDetail($('#why'+i),btn,opened,i);break}
 }
});
dlg.addEventListener('cancel',e=>{e.preventDefault();popSheet()});
dlg.addEventListener('click',e=>{if(e.target===dlg){const d=dlg.getBoundingClientRect();if(e.clientX<d.left||e.clientX>d.right||e.clientY<d.top||e.clientY>d.bottom)dismissDialog(dlg)}});
document.addEventListener('keydown',e=>{if(!dlg.open&&(e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='z'&&undo.length){e.preventDefault();actions.undo()}});
$('.tools button').innerHTML=icon('book');$('.share').innerHTML=icon('share')+'<span>Share</span>';
for(const [key,symbol] of [['match','chart'],['bracket','bracket'],['saved','save'],['more','down']]){
 const el=$('nav [data-act='+key+']');el.innerHTML=icon(symbol)+el.textContent;
}
document.querySelectorAll('header [data-act=bracket],header [data-act=guide],header [data-act=saved],header [data-act=share]').forEach(el=>el.setAttribute('aria-haspopup','dialog'));
if(building){
 setup=createSetup({tips,year,main,info,n,original,round,stats,warnings,nicknames,seed,region,color,logo,rounds,meeting,params,validTeam,
     impact,button,icon,icons,modal,dlg,$,toast,stack,disclosures,segments,actions,log,guide,bracket,savedSheet,season,release,night:()=>night});
}
render(null,false);
if(!hasPair()&&!invalidLink){
 if(params.get('open')==='bracket')bracket();
 if(params.get('open')==='saved')savedSheet();
}
}
if(building&&!new URLSearchParams(location.search).has('year')){
 setupHints();
 createEntry({tips,$,dlg,fallbackMark,button,icon,icons,modal,toast,popSheet,disclosures,segments,stack});
}else Courtside.load().then(start).catch(err=>{
 console.error(err);
 $('header').hidden=true;
 $('#main').innerHTML='<section class="panel recover"><h1>Matchup unavailable</h1><p></p><button class="solid" onclick="location.reload()">Retry</button> <a href="index.html">Return to setup</a></section>';
 $('#main p').textContent=err.message.startsWith('An exact tie')?err.message:'The field could not load. Saved picks are unchanged.';
});
})();
