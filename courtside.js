// Presentation only. Keep the selected teams in the same order as the scorecard.
function courtsideFactors({ a, b, interactions }) {
  const labels = {
    perimeter_variance_pressure: 'Perimeter play', rim_access_pressure: 'Rim access',
    rebounding_pressure: 'Rebounding', turnover_pressure: 'Turnovers', foul_pressure: 'Foul pressure'
  };
  return Object.entries(labels).map(([key, label]) => {
    const ch = interactions.channels[key];
    // Positive values favor the right team. Use the trust factors actually applied.
    if (!Number.isFinite(ch?.aAdj) || !Number.isFinite(ch?.bAdj)) return { label, value: NaN };
    const applied = miAppliedChannel(ch, { a, b }, a.name, b.name);
    const value = applied.bAdj - applied.aAdj;
    return { label, value };
  }).sort((x, y) => Math.abs(y.value) - Math.abs(x.value));
}

function renderCourtside(result) {
  const root = document.getElementById('courtside');
  const { a, b, predicted, base_diff, int_diff, final_delta } = result;
  const teams = [a, b];
  const brands = teams.map(team => miNormalizeTeamBranding(team.name));
  const rows = courtsideFactors(result);
  const signed = n => !Number.isFinite(n) ? 'N/A' : n === 0 ? '0.000' :
    (n > 0 ? '+' : '−') + (Math.abs(n) < .0005 ? '<0.001' : Math.abs(n).toFixed(3));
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
  add(head, 'span', '', [miGetCurrentDatasetMeta().season, getRoundLabelFromCode(result.roundCode)].filter(Boolean).join(' · '));
  const strip = add(root, 'div', 'cs-strip');
  teams.forEach((team, i) => {
    const brand = brands[i];
    const side = add(strip, 'div', 'cs-side');
    side.style.backgroundColor = brand.secondary;
    side.style.borderColor = brand.primary;
    side.style.color = miRelativeLuminanceFromRgbString(brand.secondaryRgb) > .179 ? '#000' : '#fff';
    const plate = add(side, 'div', 'cs-plate');
    plate.setAttribute('aria-hidden', 'true');
    const fallback = () => {
      plate.textContent = team.name.slice(0, 3).toUpperCase();
      plate.style.color = '#101b2a';
    };
    if (!brand.logo) fallback();
    else {
      const img = add(plate, 'img', '');
      img.alt = '';
      img.onerror = fallback;
      img.src = brand.logo;
    }
    const name = add(side, 'div', 'cs-name');
    add(name, 'span', '', team.seed ? 'No. ' + team.seed + ' seed' : 'Unseeded');
    add(name, 'strong', '', team.name);
  });

  const top = rows[0];
  const valid = rows.every(row => Number.isFinite(row.value));
  const reversal = base_diff * final_delta < 0;
  const leader = base_diff > 0 ? a.name : b.name;
  const reason = !valid ? 'Some factor values are unavailable.' :
    !top.value ? 'Neither team gains a matchup advantage.' :
    final_delta !== 0 && !reversal && base_diff * int_diff < 0 ?
      (top.value * base_diff > 0 ? top.label + ' helps ' + (top.value > 0 ? b.name : a.name) + ' close the gap' : 'The matchup narrows the gap') +
      ', but ' + leader + ' keeps the baseline lead.' :
    top.label + ' gives ' + (top.value > 0 ? b.name : a.name) + ' the largest lift' +
    (reversal ? ', and the combined adjustments reverse the baseline pick.' : '.');
  add(root, 'h2', '', final_delta === 0 ? 'Push · No pick' : 'MI picks ' + predicted);
  add(root, 'p', 'cs-why', reason);
  const body = add(root, 'div', 'cs-body');
  const chart = add(body, 'div', 'cs-chart');
  add(chart, 'h3', '', 'What moved the pick');
  const legend = add(chart, 'div', 'cs-row cs-labels');
  add(legend, 'span', '', 'Factor');
  const axis = add(legend, 'div', '');
  brands.forEach(brand => add(axis, 'span', '', brand.shortName));
  add(legend, 'span', '', 'Impact');
  const scale = Math.max(...rows.map(r => Math.abs(r.value) || 0));
  rows.forEach(({ label, value }) => {
    const row = add(chart, 'div', 'cs-row');
    add(row, 'span', '', label);
    const track = add(row, 'div', 'cs-track');
    if (Number.isFinite(value) && value !== 0) {
      const bar = add(track, 'div', '');
      bar.style[value > 0 ? 'left' : 'right'] = '50%';
      bar.style.width = (49 * Math.abs(value) / scale) + '%';
      bar.style.background = brands[value > 0 ? 1 : 0].primary;
    }
    add(row, 'span', '', signed(value));
  });
  add(chart, 'small', '', 'Positive favors ' + b.name + '. Negative favors ' + a.name + '. Values rounded independently.');
  const summary = add(body, 'div', 'cs-summary');
  add(summary, 'h3', '', b.name + '’s perspective');
  const metrics = add(summary, 'div', 'cs-metrics');
  for (const [label, value] of [['Baseline', -base_diff], ['Matchup shift', -int_diff], ['Final Delta', -final_delta]]) {
    const line = add(metrics, 'div', '');
    add(line, 'span', '', label);
    add(line, 'strong', '', signed(value));
  }
  add(summary, 'small', '', 'Delta is the gap in MI scores, not a point spread.');
  const actions = add(body, 'div', 'cs-actions');
  const links = add(actions, 'nav', 'cs-links');
  links.setAttribute('aria-label', 'Matchup analysis');
  const score = document.getElementById('volatilityScoreValue').textContent.trim();
  const tier = document.getElementById('volatilityTierPill').textContent.trim();
  for (const [label, id] of [['Interaction channels', 'interactionsSection'],
    ['Volatility ' + score + ' · ' + tier, 'volatilityPanel']]) {
    const link = add(links, 'a', '', label + ' ↓');
    link.href = '#' + id;
    link.onclick = event => {
      event.preventDefault();
      const panel = document.getElementById(id);
      panel.focus({ preventScroll: true });
      panel.scrollIntoView({ block: 'start' });
    };
  }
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
}
