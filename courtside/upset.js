'use strict';

// Read-only scouting rules. Rank the entire loaded field once, including
// Opening Round entrants. A tie at a cutoff qualifies on either side.
const UPSET_THRESHOLD = 20;
function createUpsetWatch({names,info},stats){
  const quarter=names.length/4,half=names.length/2;
  const ranks=names.map(()=>({}));
  for(const key of ['oppTo','to','threePct','three','oppThree','extra','oppEfg','blocks','threePoints']){
    const column=names.map(name=>stats[name]?.[key]);
    if(!column.every(Number.isFinite))continue; // Skip rules needing an incomplete column.
    column.forEach((v,i)=>{
      ranks[i][key]={
        high:1+column.filter(x=>x>v).length,
        low:1+column.filter(x=>x<v).length
      };
    });
  }

  return function inspect(g){
    const a=info[g.a]?.[0],b=info[g.b]?.[0];
    if(!Number.isInteger(a)||!Number.isInteger(b)||a===b||g.pick==null||
       !g.edges || g.edges.length<4 || !g.edges.slice(0,4).every(Number.isFinite))return null;
    // Seed order defines the upset, even when MI already picks the worse seed.
    const [dog,favorite]=a>b?[g.a,g.b]:[g.b,g.a];
    const d=ranks[dog],f=ranks[favorite];
    const [perimeter,rim,boards,pressure]=g.edges.map(e=>e*(dog===g.a?100:-100));
    const paths=[];
    const add=(id,family,channel,units)=>{
      if(Number.isFinite(units))paths.push({id,family,channel,units});
    };
    // Channel indices follow buildModel. Only the corresponding edge counts.
    // The poor-shooting rule already requires pressure at the elevated level.
    if(d.oppTo?.high<=quarter){
      if(f.threePct?.low<=quarter && pressure>=UPSET_THRESHOLD)add('F','pressure',3,pressure);
      if(f.to?.high<=half)add('P','pressure',3,pressure);
    }
    if(d.oppEfg?.low<=quarter && d.blocks?.high<=half && f.threePoints?.low<=half)
      add('D','defense',1,rim);
    if(f.oppThree?.high<=half){
      if(d.threePct?.high<=quarter && d.three?.high<=half)add('T','threes',0,perimeter);
      if(d.three?.high<=quarter && d.threePct?.high<=half)add('V','threes',0,perimeter);
    }
    if(d.extra?.high<=quarter && f.extra?.low<=half)
      add('E','chances',pressure>=boards?3:2,Math.max(pressure,boards));
    if(!paths.length)return null;
    paths.sort((x,y)=>y.units-x.units);
    return {dog,favorite,paths,elevated:paths[0].units>=UPSET_THRESHOLD};
  };
}

// Draw one cue. Keep overlapping pressure and three-point paths together
// and give the strongest relevant matchup first billing in the explanation.
function createUpsetView({model,stats,button,icon,modal,disclosures}){
  const inspect=createUpsetWatch(model,stats);
  const {names,info,channelNames}=model;
  const title=w=>w.elevated?'Elevated upset potential':'Path to an upset';
  function cue(w){
    return button('upset',icon('route')+'<span>'+title(w)+'</span>'+icon('next'),'upsetCue',
      'aria-haspopup="dialog" aria-label="'+title(w)+' for '+names[w.dog]+'"');
  }

  function open(g){
    const w=inspect(g);
    if(!w)return;
    const dog=names[w.dog],favorite=names[w.favorite];
    const d=key=>valueText(key,stats[dog][key]),f=key=>valueText(key,stats[favorite][key]);
    const has=id=>w.paths.some(p=>p.id===id);
    function story({family}){
      switch(family){
        case 'pressure':
          return ['Force turnovers',dog+' forces turnovers on '+d('oppTo')+' of opponent possessions. '+
            (has('F')?favorite+' shoots '+f('threePct')+' from three, in the bottom quarter of this field. Lost possessions could be hard to make up from outside.':
              favorite+' turns it over on '+f('to')+' of its possessions. Ball pressure could take away shots before the offense gets set.')];
        case 'defense':
          return ['Protect the basket',dog+' holds opponents to an effective field goal percentage of '+d('oppEfg')+' and ranks in the top half for blocks. '+favorite+' gets '+f('threePoints')+' of its points from threes, so contested shots inside could matter.'];
        case 'threes':
          return ['Win from deep',dog+' takes '+d('three')+' of its shots from three and makes '+d('threePct')+' of them. Against '+favorite+', opponents take '+f('oppThree')+' of their shots from deep. A hot stretch could swing the game.'];
        case 'chances':
          return ['Create extra shots',dog+' ranks in the top quarter for extra scoring chances per game ('+d('extra')+'). '+favorite+' ranks in the bottom half ('+f('extra')+'). More attempts could help '+dog+' survive a cold stretch.'];
      }
    }
    function reading(p){
      const channel=channelNames[p.channel];
      if(!p.units)return channel+' is even.';
      const amount=p.units<UPSET_THRESHOLD && Number(p.units.toFixed(1))===UPSET_THRESHOLD
        ?'just under '+UPSET_THRESHOLD:Readout.amount(p.units/100);
      return channel+' favors '+(p.units>0?dog:favorite)+' by '+amount+' diagnostic units.';
    }
    const distinct=w.paths.filter((p,i,list)=>list.findIndex(x=>x.family===p.family)===i);
    const [lead,...others]=distinct;
    const [heading,body]=story(lead);
    const folds=others.map(p=>{
      const [name,text]=story(p);
      return [name,'<p>'+text+'</p><p>'+reading(p)+'</p>'];
    });
    const criterion={
      F:dog+' ranks in the top quarter for forcing turnovers. '+favorite+' ranks in the bottom quarter for three-point accuracy.'+
        (has('P')?' It also ranks in the worse half for protecting the ball.':''),
      P:dog+' ranks in the top quarter for forcing turnovers. '+favorite+' ranks in the worse half for protecting the ball.',
      D:dog+' ranks in the best quarter for defending shots and the top half for block rate. '+favorite+' is in the lower half for share of points from threes.',
      T:dog+' ranks in the top quarter for three-point accuracy and the top '+(has('V')?'quarter':'half')+' for share of shots from three.',
      V:dog+' ranks in the top quarter for share of shots from three and the top half for accuracy.',
      E:'MI checks both turnover pressure and rebounding for an edge that could lead to extra chances.'
    };
    const explanation=criterion[lead.id]+(lead.family==='threes'?' Opponents take a high share of threes against '+favorite+' (top half).':'');
    folds.push(['Why this level?', '<p>Among the '+names.length+' teams in this field, MI checks for six upset paths. '+explanation+'</p>'+
      '<p>To elevate a path, the matching style edge must reach '+UPSET_THRESHOLD+' diagnostic units for '+dog+' before rounding. '+
      (w.elevated?'The '+channelNames[lead.channel].toLowerCase()+' edge meets that mark.':'No matching edge reaches that mark.')+'</p>'+
      '<p>This check leaves scores, volatility and bracket picks unchanged.</p>']);
    const pick=g.pick===w.dog?'MI already picks '+dog+' over the better seed.':'MI still picks '+favorite+'.';
    modal(title(w),'<div class="upsetStory"><h3>'+heading+'</h3><p>'+body+'</p><p>'+reading(lead)+'</p></div>'+
      '<p class="caption">'+icon('info')+'<span><strong>'+pick+'</strong> The win probability stays the same.</span></p>'+
      disclosures(folds),{kind:'upset',kicker:'No. '+info[w.dog][0]+' '+dog,symbol:'route',foot:button('close','Done','solid')});
  }
  return {inspect,cue,open};
}
