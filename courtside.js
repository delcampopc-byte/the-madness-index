// Presentation only. Positive values here favor A, just as in final_delta.
function courtsideFactors({ a, b, interactions }) {
  const labels = {
    perimeter_variance_pressure: 'Perimeter play', rim_access_pressure: 'Rim access',
    rebounding_pressure: 'Rebounding', turnover_pressure: 'Turnovers', foul_pressure: 'Foul pressure'
  };
  return Object.entries(labels).map(([key, label]) => {
    const ch = interactions.channels[key];
    if (!Number.isFinite(ch?.aAdj) || !Number.isFinite(ch?.bAdj)) return { label, value: NaN };
    const applied = miAppliedChannel(ch, { a, b }, a.name, b.name);
    return { label, value: applied.aAdj - applied.bAdj };
  }).sort((x, y) => Math.abs(y.value) - Math.abs(x.value));
}

// sRGB to CIELAB (D65), then CIEDE2000 with unit weights for comparing team bars.
function csLab(hex) {
  const [r,g,b] = hex.slice(1).match(/../g).map(x => parseInt(x,16)/255)
    .map(v => v <= .04045 ? v/12.92 : ((v+.055)/1.055)**2.4);
  const f = v => v > 216/24389 ? Math.cbrt(v) : (24389/27*v+16)/116;
  const x = f((.4124564*r+.3575761*g+.1804375*b)/.95047);
  const y = f(.2126729*r+.7151522*g+.072175*b);
  const z = f((.0193339*r+.119192*g+.9503041*b)/1.08883);
  return [116*y-16,500*(x-y),200*(y-z)];
}

function csDeltaE([l1,a1,b1],[l2,a2,b2]) {
  const { hypot, sqrt, sin, cos, atan2, exp, PI } = Math;
  const rad = PI/180;
  const weight = c => sqrt(c**7/(c**7+25**7));
  const gain = 1 + (1-weight((hypot(a1,b1)+hypot(a2,b2))/2))/2;
  const c1 = hypot(a1*gain,b1), c2 = hypot(a2*gain,b2);
  const hue = (a,b) => (atan2(b,a*gain)/rad+360)%360;
  const h1 = hue(a1,b1), h2 = hue(a2,b2);
  const wrap = Math.abs(h2-h1)>180;
  const dh = !c1 || !c2 ? 0 : h2-h1-(wrap ? 360*Math.sign(h2-h1) : 0);
  const h = !c1 || !c2 ? h1+h2 : (h1+h2+(wrap ? (h1+h2<360 ? 360 : -360) : 0))/2;
  const t = 1-.17*cos((h-30)*rad)+.24*cos(2*h*rad)+.32*cos((3*h+6)*rad)-.2*cos((4*h-63)*rad);
  const c = (c1+c2)/2, light = ((l1+l2)/2-50)**2;
  const dl = (l2-l1)/(1+.015*light/sqrt(20+light));
  const dc = (c2-c1)/(1+.045*c);
  const dH = 2*sqrt(c1*c2)*sin(dh*rad/2)/(1+.015*c*t);
  const rt = -2*weight(c)*sin(60*rad*exp(-(((h-275)/25)**2)));
  return sqrt(dl*dl+dc*dc+dH*dH+rt*dc*dH);
}

function csPalette(brand) {
  const colors = [brand.primary,brand.secondary,brand.tertiary];
  const luminance = hex => miRelativeLuminanceFromRgbString(miHexToRgbString(hex));
  const eligible = (hex, bg, ratio) => {
    if (!/^#[0-9a-f]{6}$/i.test(hex)) return false;
    const a = luminance(hex), b = luminance(bg);
    return (Math.max(a,b)+.05)/(Math.min(a,b)+.05) >= ratio;
  };
  const bars = colors.filter(x => eligible(x,'#090F18',3));
  const field = [colors[1],colors[0],colors[2]].find(x => eligible(x,'#ffffff',4.5));
  return { bars, bar: bars[0] || '#B9C6D4', field: field || '#101B2A',
    text: colors.find(x => eligible(x,'#090F18',4.5)) || '#B9C6D4' };
}

function csCodes(teams) {
  const names = teams.map(t => t.name.trim().toUpperCase());
  const codes = names.map(n => n === 'VIRGINIA' ? 'UVA' : n.replace(/[^A-Z0-9]/g,'').slice(0,4));
  if (!codes[0] || !codes[1] || codes[0] === codes[1]) {
    const first = names[0] < names[1] ? 0 : 1;
    return first === 0 ? ['T1','T2'] : ['T2','T1'];
  }
  return codes;
}

function csEdge(value, codes) {
  if (!Number.isFinite(value)) return ['N/A',''];
  if (value === 0) return ['0.000','even'];
  const magnitude = Math.abs(value);
  return [magnitude < .0005 ? '<0.001' : '+'+magnitude.toFixed(3), codes[value>0 ? 0 : 1]];
}

function csReason(r, rows) {
  const {a,b,base_diff:base,int_diff:shift,final_delta:delta,predicted:w} = r;
  if (!delta) return 'The teams finish with the same MI score.';
  if (!rows.every(row => Number.isFinite(row.value))) return 'Some factor values are unavailable.';
  const loser = delta>0 ? b.name : a.name;
  if (!base) return 'The baseline is even. The matchup gives ' + w + ' the edge.';
  if (!shift) return w + ' keeps the baseline lead after the matchup adjustments cancel out.';
  if (base*shift>0) return w + ' leads at the baseline and the matchup adds to it.';
  const key = rows.find(row => row.value*shift>0)?.label.toLowerCase() || 'matchup play';
  if (base*delta<0) return loser + ' starts ahead, but ' + w + ' takes the lead with the biggest lift from ' + key + '.';
  const strengths = [['Defense',a.mi_def_eff-b.mi_def_eff],['Offense',a.mi_off_eff-b.mi_off_eff],
    ['Résumé strength',(a.mi_base-a.raw_base)-(b.mi_base-b.raw_base)]];
  const lead = strengths.sort((x,y)=>(y[1]-x[1])*Math.sign(delta))[0][0];
  const gap = Math.abs(delta)<.0005 ? 'less than 0.001' : Math.abs(delta).toFixed(3);
  return lead+' gives '+w+' the biggest baseline advantage. Led by '+key+', '+loser+' cuts the gap to '+gap+' MI units.';
}
function renderCourtside(result) {
  const root = document.getElementById('courtside');
  const { a, b, predicted, base_diff, int_diff, final_delta } = result;
  const teams = [a, b];
  const brands = teams.map(team => miNormalizeTeamBranding(team.name));
  const rows = courtsideFactors(result);
  function add(parent, tag, cls, text) {
    const el = document.createElement(tag);
    el.className = cls;
    if (text != null) el.textContent = text;
    parent.append(el);
    return el;
  }

  root.replaceChildren();
  const head = add(root, 'div', 'cs-head');
  const logo = add(head, 'img', '');
  logo.src = 'assets/img/logos/madness-index-home-logo.png';
  logo.alt = 'The Madness Index';
  const codes = csCodes(teams);
  const palettes = teams.map(t => csPalette(getTeamBranding(t.name)));
  const distinct = color => csDeltaE(csLab(palettes[0].bar),csLab(color)) >= 15;
  if (!distinct(palettes[1].bar)) {
    palettes[1].bar = palettes[1].bars.find(distinct) || '#B9C6D4';
  }
  function button(parent, label, action, cls='') {
    const btn = add(parent,'button',cls,label);
    btn.type = 'button';
    btn.onclick = action;
    return btn;
  }
  function jump(el) {
    el.focus({preventScroll:true});
    el.scrollIntoView({block:'start'});
  }
  function edit() {
    const trigger = document.getElementById('editMatchupBtn');
    if (!document.getElementById('matchupBar').classList.contains('is-editing')) trigger.click();
    jump(trigger);
  }
  function dialog(title) {
    const box = add(root,'dialog','cs-dialog');
    box.setAttribute('aria-label',title);
    button(box,'Close',()=>box.close());
    add(box,'h3','',title);
    box.onclose = () => box.remove();
    return box;
  }
  function leaders() {
    const box = dialog('Field leaders');
    const groups = miComputeFieldLeaders();
    if (!groups.length) add(box,'p','','No rankings available for this field.');
    for (const group of groups) {
      add(box,'h4','',group.label);
      const list = add(box,'ol','');
      for (const {team,value} of group.leaders) {
        add(list,'li','',team.name+' · '+miFormatFieldLeaderValue(group.key,value,team));
      }
    }
    box.showModal();
  }
  function log(event) {
    event.stopPropagation(); // The existing shelf closes on outside clicks.
    const entries = miLoadLog();
    const trigger = document.getElementById('miLogShelfToggle');
    if (entries.length && matchMedia('(min-width:721px)').matches) {
      miSetLogIntroduced();
      miRenderShelf();
      if (trigger.getClientRects().length) {
        if (trigger.getAttribute('aria-expanded') !== 'true') trigger.click();
        jump(trigger);
        return;
      }
    }
    // The original shelf is hidden on phones. Read the same saved entries.
    const box = dialog('Matchup log');
    if (!entries.length) add(box,'p','','No saved comparisons in this browser.');
    for (const entry of entries) {
      const item = add(box,'p','');
      add(item,'strong','',entry.teamA+' vs '+entry.teamB);
      const pick = entry.leanSide==='a' ? entry.teamA : entry.leanSide==='b' ? entry.teamB : 'Push';
      add(item,'span','',(entry.sandbox ? 'Sandbox' : getRoundLabelFromCode(entry.round))+' · '+pick+' · Δ '+Math.abs(entry.diff).toFixed(3));
    }
    box.showModal();
  }
  const nav = add(head,'nav','cs-nav');
  nav.setAttribute('aria-label','Matchup tools');
  const compare = button(nav,'Compare',()=>jump(pick));
  compare.setAttribute('aria-current','page');
  button(nav,'Field leaders',leaders);
  button(nav,'Matchup log',log);
  const meta = miGetCurrentDatasetMeta();
  button(head,[meta.season || 'Custom field',miSandboxOn() ? 'Sandbox' : 'Original MI'].join(' / ')+' ▾',edit,'cs-mode');
  const context = add(root,'div','cs-contextbar');
  const region = a.region && a.region===b.region ? a.region : '';
  add(context,'strong','',[region, miSandboxOn() ? 'Quick comparison' : getRoundLabelFromCode(result.roundCode)].filter(Boolean).join(' / '));
  const links = add(context,'nav','cs-links');
  const score = document.getElementById('volatilityScoreValue').textContent.trim();
  const tier = document.getElementById('volatilityTierPill').textContent.trim();
  for (const [label,id] of [['Interaction channels','interactionsSection'],['Volatility '+score+' · '+tier,'volatilityPanel']]) {
    button(links,label+' ↓',()=>jump(document.getElementById(id)));
  }
  const strip = add(root, 'div', 'cs-strip');
  teams.forEach((team, i) => {
    const brand = brands[i];
    const side = add(strip, 'div', 'cs-side');
    side.style.backgroundColor = palettes[i].field;
    side.style.borderColor = brand.primary;
    side.style.setProperty('--stripe',brand.primary);
    side.style.color = '#fff';
    const plate = add(side, 'div', 'cs-plate');
    plate.setAttribute('aria-hidden', 'true');
    const fallback = () => {
      plate.textContent = brand.shortName || team.name;
      plate.style.color = '#101b2a';
    };
    if (!brand.logo) fallback();
    else {
      const img = add(plate, 'img', '');
      img.alt = '';
      img.onerror = fallback;
      img.src = brand.logo;
    }
    const name = add(side, 'div', team.name.length > 10 ? 'cs-name cs-long' : 'cs-name');
    add(name, 'span', '', team.seed ? 'No. ' + team.seed + ' seed' : 'Unseeded');
    add(name, 'strong', '', team.name);
    const alias = brand.aliases?.find(x => typeof x === 'string' && x.startsWith(team.name+' '));
    if (alias) add(name,'span','cs-nick',alias.slice(team.name.length+1));
  });
  const pick = add(root,'h2','',final_delta===0 ? 'MI calls it even' : 'MI picks '+predicted);
  pick.tabIndex = -1;
  add(root,'p','cs-why',csReason(result,rows));
  const body = add(root,'div','cs-body');
  const chart = add(body,'div','cs-chart');
  add(chart,'h3','','What moved the pick');
  const legend = add(chart,'div','cs-row cs-labels');
  add(legend,'span','','Factor');
  const axis = add(legend,'div','');
  brands.forEach((brand,i)=>{
    add(axis,'span','',i ? brand.shortName+' ▶' : '◀ '+brand.shortName).style.color = palettes[i].text;
  });
  add(legend,'span','','Edge');
  const max = Math.max(.05,...rows.map(row=>Math.abs(row.value)||0),Math.abs(int_diff));
  const scale = Math.ceil(max*20)/20;
  function edge(parent,value) {
    const [number,code] = csEdge(value,codes);
    const amount = add(parent,'span','cs-edge',number);
    add(amount,'span','',code);
  }
  const complete = rows.every(row=>Number.isFinite(row.value));
  [...rows,{label:'Net adjustment',value:int_diff}].forEach(({label,value},i)=>{
    const row = add(chart,'div',i===rows.length ? 'cs-row cs-total' : i<2 ? 'cs-row cs-major' : 'cs-row');
    add(row,'span','',label);
    const track = add(row,'div','cs-track');
    if (Number.isFinite(value) && value!==0) {
      const bar = add(track,'div','');
      bar.style[value>0 ? 'right' : 'left'] = '50%';
      bar.style.width = Math.min(50,50*Math.abs(value)/scale)+'%';
      bar.style.background = palettes[value>0 ? 0 : 1].bar;
    }
    edge(row,value);
  });
  add(chart,'small','',complete ? 'Each row is rounded separately. Totals use full precision.' : 'Some factor values are unavailable.');
  const summary = add(body,'div','cs-summary');
  add(summary,'h3','',final_delta===0 ? 'Even matchup' : predicted+'’s edge');
  const metrics = add(summary,'div','cs-metrics');
  for (const [label,value] of [['Baseline gap',base_diff],['Matchup adjustment',int_diff],['[Δ] Final Delta',final_delta]]) {
    const line = add(metrics,'div','');
    add(line,'span','',label);
    edge(line,value);
  }
  add(summary,'p','',!final_delta ? 'Neither team finishes ahead.' : !int_diff ? 'The adjustments balance out.' :
    !base_diff ? 'The matchup breaks a baseline tie.' : base_diff*final_delta<0 ? 'The matchup reverses the baseline pick.' :
    base_diff*int_diff<0 ? 'The matchup narrows the baseline lead.' : 'The matchup extends the baseline lead.');
  const actions = add(summary,'div','cs-actions');
  button(actions,'Edit matchup',edit,'cs-primary');
  button(actions,'Open matchup log',log);
  const tile = document.getElementById('interactionsFlipTile');
  tile.classList.remove('flipped');
  tile.onkeydown = event => {
    if (event.target === tile && ['Enter', ' '].includes(event.key)) {
      event.preventDefault();
      if (!event.repeat) tile.click();
    }
  };
  const toggle = add(actions, 'button', '', 'View matchup details');
  const details = root.nextElementSibling;
  details.id = 'cs-details';
  toggle.type = 'button';
  toggle.setAttribute('aria-controls', details.id);
  function expand(open) {
    details.hidden = !open;
    toggle.setAttribute('aria-expanded', String(open));
    toggle.textContent = open ? 'Hide matchup details' : 'View matchup details';
  }
  toggle.onclick = () => expand(details.hidden);
  expand(document.getElementById('miEvidenceToggle').getAttribute('aria-expanded') === 'true');
  const foot = add(root,'div','cs-foot');
  add(foot,'span','','Delta measures the edge in MI units, not basketball points. '+codes[0]+' = '+a.name+' · '+codes[1]+' = '+b.name+'.');
  button(foot,'Matchup glossary',()=>document.getElementById('glossaryHandle').click());
}
