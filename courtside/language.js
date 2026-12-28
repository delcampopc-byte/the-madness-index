'use strict';
// Presentation only. All decisions and signed contributions come from the selected matchup.
const Readout=(()=>{
 const leanBands=[[.25,'Minimal lean'],[.50,'Very slight lean'],[.75,'Narrow lean'],[1,'Slim lean'],[2,'Modest lean'],[4,'Clear lean'],[Infinity,'Strong lean']];
 const edgeBands=[[.10,'Nearly even'],[.20,'Slight edge'],[.45,'Moderate edge'],[1,'Clear edge'],[Infinity,'Strong edge']];
 const classify=(v,bands,tie)=>!Number.isFinite(v)?'Unavailable':v===0?tie:bands.find(([limit])=>Math.abs(v)<limit)[1];
 const lean=v=>classify(v,leanBands,'Push'),edge=v=>classify(v,edgeBands,'Even');
 const subjects=['perimeter play','rim access','rebounding','turnover pressure','foul pressure'];
 const strengths=['shooting from deep','finishing inside','creating second chances','forcing turnovers','getting to the line'];
 const amount=v=>Math.abs(v)>0&&Math.abs(v)<.0005?'less than 0.1':(100*Math.abs(v)).toFixed(1);
 function biggest(g,t){
   const edges=g.edges.map(v=>v*(g.a===t?1:-1));
   const max=Math.max(...edges);
   return max>0?edges.indexOf(max):-1;
 }
 function channel(g,i,n){
   const v=g.edges[i],t=n[v>0?g.a:g.b],subject=subjects[i];
   if(v===0)return 'Both teams are even on '+subject+'.';
   if(Math.abs(v)<.10)return 'The teams are nearly even on '+subject+'. '+t+' gains just '+amount(v)+' MI.';
   return t+' has a '+edge(v).toLowerCase()+' in '+subject+' (+'+amount(v)+' MI).';
 }
 // Describe the model pick, independent of display order and user scenarios.
 // Compare unrounded values. A small lead can survive even when the two
 // displayed magnitudes look identical.
 function scoringStory(g,n){
   const tenths=v=>Math.sign(v)*Math.round(Math.abs(v)*1000);
   const rounding=tenths(g.gap)+tenths(g.shift)!==tenths(g.delta);
   const approximate=rounding&&Math.abs(g.gap)>=.0005?'about ':'';
   const before=g.base===null?'Both teams start even.':n[g.base]+' starts '+approximate+amount(g.gap)+' MI ahead.';
   const moved=amount(g.shift)+' MI';
   const target=g.shift>0?g.a:g.b;
   if(g.pick===null)return [before,g.base===null?'The five adjustments cancel out. MI makes no pick.':'The adjustments erase the lead exactly. MI makes no pick.'];
   if(g.base===null)return [before,'The matchup adjustments give '+n[g.pick]+' the lead.'];
   if(g.shift===0)return [before,'The five adjustments cancel out, so the pick stays the same.'];
   if(amount(g.shift)===amount(g.gap)&&Math.sign(g.shift)!==Math.sign(g.gap)){
     return [before,'The rounded numbers look even, but '+n[g.pick]+' has a slight lead.'];
   }
   if(Math.abs(g.shift)<.0005)return [before,'A shift of less than 0.1 MI '+(g.base!==g.pick?'puts '+n[g.pick]+' in front.':'leaves '+n[g.pick]+' in front.')];
   if(g.base!==g.pick)return [before,'The '+moved+' shift across five factors puts '+n[g.pick]+' in front.'];
   if(target!==g.base)return [before,'The '+moved+' shift toward '+n[target]+' narrows the gap without changing the pick.'];
   if(amount(g.gap)===amount(g.delta))return [before,'The adjustments add less than 0.1 MI to that lead.'];
   return [before,'The matchup adjustments add another '+moved+' to that lead.'];
 }
 function summary(g,n){
   if(g.pick===null)return 'The two final scores are exactly equal. MI leaves this matchup unresolved.';
   const w=g.pick,l=w===g.a?g.b:g.a,win=n[w],lose=n[l],k=biggest(g,w),j=biggest(g,l);
   const size=Math.abs(g.delta),final=(size<.25?'just ':'')+amount(g.delta)+' MI ahead';
   const causes=['perimeter shooting','finishing inside','second chances','turnovers','free throws'];
   const rival=['from three','at the rim','on the boards','in turnover pressure','at the line'];
   const phrase=size<.25?'barely stays ahead':size<1?'keeps a slim lead':size<2?'keeps a modest lead':size<4?'keeps a clear lead':'keeps a strong lead';
   if(g.base===l){
     const rebuttal=j!==-1&&Math.abs(g.edges[j])>=.20?' and has the edge '+rival[j]:'';
     const cause=Math.abs(g.edges[k])<.1?'Several small adjustments put '+win+' '+final+'.':win+' gains most from '+causes[k]+' and finishes '+final+'.';
     return lose+' starts ahead'+rebuttal+'. '+cause;
   }
   if(g.base===null)return 'The teams start even. '+win+' finishes '+final+'.';
   if(g.shift===0)return 'The matchup adjustments cancel out. '+win+' finishes '+final+'.';
   const narrows=(g.shift>0)!==(g.delta>0);
   if(amount(g.gap)===amount(g.delta))return win+' stays ahead by '+amount(g.delta)+' MI. The combined adjustment changes the gap by less than 0.1 MI.';
   if(narrows)return lose+' cuts the starting gap from '+amount(g.gap)+' to '+amount(g.delta)+' MI'+(j!==-1&&Math.abs(g.edges[j])>=.1?', helped most by '+causes[j]:'')+'. '+win+' '+phrase+'.';
   if(k===-1||Math.abs(g.edges[k])<.10)return win+' starts ahead and the teams are close across the matchup factors. '+win+' finishes '+final+'.';
   return win+' extends its lead from '+amount(g.gap)+' to '+amount(g.delta)+' MI. Its '+edge(g.edges[k]).toLowerCase()+' in '+subjects[k]+' contributes the most.';
 }
 function inputDifference(key,x,y){
   if(!Number.isFinite(x)||!Number.isFinite(y))return 'Unavailable';
   const d=Math.abs(Math.round(x*1000)-Math.round(y*1000))/10;
   if(!d)return 'Equal';
   const suffix=['ft','oppFt'].includes(key)?' per 100 shots':' percentage point'+(d===1?'':'s');
   return d.toFixed(1)+suffix;
 }
 function evidence(g,i,n,stats){
   if(g.edges[i]===0)return channel(g,i,n);
   const w=g.edges[i]>0?g.a:g.b,other=w===g.a?g.b:g.a;
   const keys=[['three','threePoints','oppThree','oppPct'],['two','blocks','twoPoints','efg','oppEfg'],['orb','drb'],['to','oppTo','steal'],['ft','oppFt','ftPoints']][i];
   const down=['oppThree','oppPct','oppEfg','to','oppFt'];
   const descriptions={three:'share of shots taken from three',threePoints:'share of points from threes',oppThree:'share of opponent shots from deep',oppPct:'opponent three-point accuracy',two:'accuracy on unblocked twos',blocks:'block rate',twoPoints:'share of points on twos',efg:'effective field goal percentage',oppEfg:'opponent effective field goal percentage',orb:'offensive rebound rate',drb:'defensive rebound rate',to:'turnover rate',oppTo:'rate of turnovers forced',steal:'steals per possession',ft:'free throw attempts',oppFt:'opponent free throw attempts',ftPoints:'share of points from the line'};
   const x=stats[n[w]],y=stats[n[other]],key=keys.find(k=>(x[k]-y[k])*(down.includes(k)?-1:1)>0);
   const intro=channel(g,i,n);
   if(!key)return intro+' This edge comes from the combined matchup. The individual rates alone do not show the same advantage.';
   const gap=inputDifference(key,x[key],y[key]);
   if(key==='ft'||key==='oppFt')return intro+' '+(key==='oppFt'?n[w]+' allowed ':n[w]+' attempted ')+gap.split(' ')[0]+(key==='oppFt'?' fewer':' more')+' free throws per 100 shots than '+n[other]+'.';
   const direction=down.includes(key)?'lower':'higher';
   const barely=Math.abs(x[key]-y[key])<.00999?'only ':'';
   return intro+' '+n[w]+'’s '+descriptions[key]+' '+(key==='steal'?'were':'was')+' '+barely+gap+' '+direction+' than '+n[other]+'’s.';
 }
 return {leanBands,edgeBands,lean,edge,channel,summary,scoringStory,evidence,inputDifference,biggest,amount,subjects,strengths};
})();
if(typeof module!=='undefined')module.exports=Readout;

