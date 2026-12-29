'use strict';
function buildModel([teams,original,pairs]){
 const names=Object.keys(teams), info=Object.values(teams);
 const rounds=['Round of 64','Round of 32','Sweet 16','Elite Eight','Final Four','Championship'];
 const starts=[0,32,48,56,60,62];
 const round=i=>starts.findLastIndex(s=>s<=i);
 const channelNames=['Perimeter variance','Rim access','Rebounding','Turnover pressure','Foul pressure'];
 const byPair=(a,b)=>pairs[Math.min(a,b)+'-'+Math.max(a,b)];
 function game(a,b){
   const v=byPair(a,b);
   if(!v)throw Error('Unavailable matchup');
   const flip=a>b,sign=flip?-1:1;
   const model=v.at(-1);
   const [left,right]=flip?[model.b,model.a]:[model.a,model.b];
   const delta=left.total-right.total, gap=left.baseline-right.baseline;
   const seedGap=left.seed-right.seed,resumeGap=left.resume-right.resume;
   const probabilities=flip?[model.probabilityB,model.probabilityA]:[model.probabilityA,model.probabilityB];
   const edges=v.slice(6,-1).map(e=>e===0?0:e*sign);
   const leader=x=>x>0?a:x<0?b:null;
   return {a,b,base:leader(gap),pick:leader(delta),scores:[left.total,right.total],baselines:[left.baseline,right.baseline],
     gap,delta,seedGap,resumeGap,shift:seedGap+resumeGap,probabilities,vol:v[4],tier:v[5],edges};
 }
 function branch(previous,changes,prior={}){
   const tree=[],dropped=[];
   for(let i=0;i<63;i++){
    const r=round(i),j=starts[r-1]+2*(i-starts[r]);
    const a=r?tree[j][2]:original[i][0], b=r?tree[j+1][2]:original[i][1], choice=changes[i];
    if(choice!==undefined&&choice!==a&&choice!==b)dropped.push(i);
    const old=previous[i];
    if(old[0]===a&&old[1]===b&&prior[i]===choice){tree.push(old);continue}
    const p=choice!==undefined&&(choice===a||choice===b)?choice:game(a,b).pick;
    if(p===null)throw Error('A tie needs a pick before advancing.');
    tree.push(old[0]===a&&old[1]===b&&old[2]===p?old:[a,b,p]);
   }
   return {tree,dropped};
 }
 const path=(tree,t)=>tree.flatMap(([a,b,p],i)=>a===t||b===t?[{i,other:a===t?b:a,win:p===t,g:game(t,a===t?b:a)}]:[]);
 const meeting=(a,b)=>Math.floor(Math.log2(a^b));
 const slotFor=(tree,a,b)=>tree.findIndex(([x,y])=>x===Math.min(a,b)&&y===Math.max(a,b));
 return {names,info,original,rounds,starts,round,channelNames,game,branch,path,meeting,slotFor};
}
if(typeof module!=='undefined')module.exports=buildModel;
