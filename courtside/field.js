'use strict';
// Each adjacent pair of regions shares a semifinal. Use the field's region names.
const Courtside = (() => {
  const regions = {
    2011:'SMEW', 2012:'SWEM', 2013:'MWSE', 2014:'MWES', 2015:'MWES',
    2016:'SWEM', 2017:'EWMS', 2018:'SWEM', 2019:'EWSM', 2021:'WESM',
    2022:'WESM', 2023:'SEMW', 2024:'EWSM', 2025:'SWEM', 2026:'ESMW'
  };
  const seeds = [1,16,8,9,5,12,4,13,6,11,3,14,7,10,2,15];
  const rounds = ['R64','R32','S16','E8','F4','Champ'];
  const channels = ['perimeter_variance','rim_access','rebounding','turnover','foul'];
  const inputs = {
    three:'threepr', threePoints:'pct_pts_3', oppThree:'opp_3pr', oppPct:'opp_3pp',
    two:'nb2', blocks:'blk', twoPoints:'pct_pts_2', efg:'efg', oppEfg:'def_efg',
    orb:'orb', drb:'drb', to:'to', oppTo:'otpp', steal:'spp', oppAssist:'opp_ast_poss',
    ft:'ftr', oppFt:'opp_ftr', ftPoints:'pct_pts_ft', tempo:'tempo', epr:'epr', extra:'scpg'
  };
  const years = Object.keys(regions).map(Number).reverse();
  const year = Number(new URLSearchParams(location.search).get('year') || years[0]);
  function evaluate(a,b,round) {
    // Final MI writes diagnostics on both teams. Isolate each evaluation.
    return miEvaluatePair({...TEAMS[a]}, {...TEAMS[b]}, rounds[round]);
  }
  function prepare(csv) {
    const {headers,rows} = parseCSV(csv);
    const {field,warnings} = validateOfficialField(headers,rows);
    loadedFieldMeta = Object.freeze({season:year, key:'mi_'+year+'_official',
      filename:'MadnessIndex_'+year+'_Official.csv', label:year+' Official Tournament Field'});
    RAW_ROWS = field;
    buildTeamsFromCSV(headers,field);
    const teams = Object.create(null), stats = Object.create(null), pairs = Object.create(null);
    const color = (s,fallback) => /^#[0-9a-f]{6}$/i.test(s) ? s.toUpperCase() : fallback;
    for (const region of regions[year]) {
      for (const seed of seeds) {
        const name = TEAM_LIST.find(k => TEAMS[k].seed===seed && TEAMS[k].region[0]===region);
        if (!name || /[<>"]/.test(name)) throw Error('Invalid team in field');
        const t = TEAMS[name], brand = getTeamBranding(name) || {};
        const url = /^https:\/\/a\.espncdn\.com\/[\w./-]+$/.test(brand.logo) ? brand.logo : '';
        teams[name] = [seed,t.region,color(brand.primary,'#334155'),color(brand.secondary,'#E1E7EF'),url];
        stats[name] = Object.fromEntries(Object.entries(inputs).map(([key,src])=>[key,t[src]]));
        stats[name].third = color(brand.tertiary,'#9BAEC0');
      }
    }
    const names = Object.keys(teams);
    for (let x=0;x<63;x++) for (let y=x+1;y<64;y++) {
      const key = x+'-'+y;
      Object.defineProperty(pairs,key,{configurable:true,get(){
        const r = evaluate(names[x],names[y],Math.floor(Math.log2(x^y)));
        const edges = channels.map(id=>{
          const c = r.interactions.channels[id+'_pressure'];
          return c.aAdj*r.a.mi_int_rFact - c.bAdj*r.b.mi_int_rFact;
        });
        const values = [r.baseA,r.baseB,r.miA_raw,r.miB_raw,r.volatility.score100,r.volatility.tier,...edges];
        if (!values.every((v,i)=>i===5 ? !!v : Number.isFinite(v)) ||
            Math.abs(edges.reduce((a,b)=>a+b,0)-r.int_diff)>1e-9) throw Error('Invalid MI breakdown');
        // Preserve the raw baseline and channel slots. Append the unrounded
        // score terms and probabilities for the two display orders.
        values.push(r.scoring);
        Object.defineProperty(pairs,key,{value:values});
        return values;
      }});
    }
    const original = [], data = [teams,original,pairs], {game} = buildModel(data);
    let fieldIds = names.map((_,i)=>i);
    while (fieldIds.length>1) {
      const next = [];
      for (let i=0;i<fieldIds.length;i+=2) {
        const a=fieldIds[i], b=fieldIds[i+1], pick=game(a,b).pick;
        if (pick===null) throw Error('An exact tie leaves the projected bracket unresolved.');
        original.push([a,b,pick]);
        next.push(pick);
      }
      fieldIds=next;
    }
    return [data,stats,warnings];
  }
  async function load() {
    if (!years.includes(year)) throw Error('Unknown season');
    const path='data/csvs/mi_'+year+'_official.csv?v='+MI_BUILD;
    const [res]=await Promise.all([fetch(path,{cache:'no-store'}),loadTeamBranding(),loadSeedDisplacementBenchmarks()]);
    if (!res.ok) throw Error('Field unavailable');
    const csv=await res.text(), result=prepare(csv);
    if (res.headers.get('X-MI-Offline')==='1') result[2].push('Offline copy');
    else if (navigator.serviceWorker?.controller && window.caches) {
      caches.open('mi-cache-'+MI_BUILD).then(cache=>cache.put(path,new Response(csv,{headers:{'Content-Type':'text/csv'}})))
        .catch(err=>console.warn('Offline field refresh failed',err));
    }
    return result;
  }
  return {load,prepare,years,year,rounds,evaluate};
})();
