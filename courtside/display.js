'use strict';
const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
const inputSets = [
  [
    ['three', 'Shots taken from three'],
    ['threePoints', 'Points from threes'],
    ['oppThree', 'Opponent shots from three'],
    ['oppPct', 'Opponent three-point accuracy'],
  ],
  [
    ['two', 'Accuracy on unblocked twos'],
    ['blocks', 'Block rate'],
    ['twoPoints', 'Points from twos'],
    ['efg', 'Effective shooting percentage'],
    ['oppEfg', 'Opponent effective shooting'],
  ],
  [
    ['orb', 'Offensive rebound rate'],
    ['drb', 'Defensive rebound rate'],
  ],
  [
    ['to', 'Turnover rate'],
    ['oppTo', 'Turnovers forced per possession'],
    ['steal', 'Steals per possession'],
    ['oppAssist', 'Opponent assists per possession'],
  ],
  [
    ['ft', 'Free throws per 100 shots'],
    ['oppFt', 'Opponent free throws per 100 shots'],
    ['ftPoints', 'Points from free throws'],
  ],
  [
    ['tempo', 'Tempo'],
    ['three', 'Shots taken from three'],
    ['epr', 'Effective possession ratio'],
    ['extra', 'Extra scoring chances per game'],
  ],
];
const channelMeanings = [
  'MI compares how often each team shoots threes and how much it scores from them with the threes the other defense allows.',
  'MI weighs finishing on unblocked twos and overall shooting against shot blocking and shooting defense.',
  'MI compares each offense’s ability to recover misses with the other defense’s ability to end possessions.',
  'This diagnostic combines forced turnovers, steals, opponent assists and turnover rates. The turnover traits inside Baseline MI still count toward the score.',
  'MI compares how often each team gets to the free throw line with how often the other defense sends opponents there.',
];
function valueText(k, v) {
  if (!Number.isFinite(v)) return 'Unavailable';
  if (k === 'tempo' || k === 'extra' || k === 'epr') return v.toFixed(k === 'epr' ? 3 : 1).replace('-', '−');
  return (Math.round(v * 1000) / 10).toFixed(1) + (['ft', 'oppFt'].includes(k) ? '' : '%');
}
function inputTable(index, x, y, stats) {
  return (
    '<table class="stats"><thead><tr><th scope="col">' +
    Courtside.year +
    ' inputs</th><th scope="col">' +
    x +
    '</th><th scope="col">' +
    y +
    '</th></tr></thead><tbody>' +
    inputSets[index]
      .map(
        ([key, label]) =>
          '<tr><th scope="row">' +
          label +
          '</th><td>' +
          valueText(key, stats[x][key]) +
          '</td><td>' +
          valueText(key, stats[y][key]) +
          '</td></tr>'
      )
      .join('') +
    '</tbody></table>'
  );
}
function rgb(hex) {
  return hex.match(/[0-9a-f]{2}/gi).map((s) => parseInt(s, 16));
}
function lum(hex) {
  const [r, g, b] = rgb(hex)
    .map((channel) => channel / 255)
    .map((c) => (c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4)));
  return r * 0.2126 + g * 0.7152 + b * 0.0722;
}
function contrast(x, y) {
  const a = lum(x),
    b = lum(y);
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}
function palette(t, third) {
  const colors = [t[2], t[3], third].filter((c) => /^#[0-9a-f]{6}$/i.test(c));
  const ink =
    [t[3], t[2], third].find((c) => colors.includes(c) && contrast(c, '#ffffff') >= 4.5) || '#101b2a';
  return { ink, colors };
}

// Compare both schools together. Strongly different hues (e.g. blue and orange)
// can have similar luminance. Keep the existing stripe cue for those pairs.
function needsBarPattern(a, b) {
  return contrast(a, b) < 1.45;
}
function distinctBars(a, b) {
  if (!needsBarPattern(a, b)) return true;
  // For similar brightness require a gap of at least 96 on a 0–255 RGB channel.
  const other = rgb(b);
  return rgb(a).some((channel, i) => Math.abs(channel - other[i]) >= 96);
}

function styleColors(first, second) {
  // Break ties by school name so swapping sides keeps each school's color.
  if (first.name > second.name) return styleColors(second, first).reverse();

  function pair(track, dark) {
    const readable = (color) => contrast(color, track) >= 3;
    const a = first.colors.filter(readable);
    const b = second.colors.filter(readable);
    // Try all readable school colors, preferring the lowest combined rank.
    function choose(left, right) {
      for (let rank = 0; rank < left.length + right.length - 1; rank++) {
        for (let i = 0; i <= rank; i++) {
          const x = left[i],
            y = right[rank - i];
          if (x && y && distinctBars(x, y)) return [x, y];
        }
      }
    }
    const original = choose(a, b);
    if (original) return original;

    // Both schools may have only white or only black left. Try shades of
    // their primaries first. The last two colors always work even with no branding.
    const fallback = dark ? ['#8bbaff', '#ffffff'] : ['#18243b', '#ad4900'];
    function alternatives(primary, originals) {
      if (!primary) return fallback;
      const channels = rgb(primary);
      function shade(amount) {
        const mix = (c) => Math.round(c + ((dark ? 255 : 0) - c) * amount);
        return '#' + channels.map((c) => mix(c).toString(16).padStart(2, '0')).join('');
      }
      const variants = [primary, shade(0.25), shade(0.5)].filter(readable);
      return [...new Set([...variants, ...originals, ...fallback])];
    }
    return choose(alternatives(first.colors[0], a), alternatives(second.colors[0], b));
  }

  // Both themes are ready before a theme change, preserving focus and open rows.
  const light = pair('#e9edf3', false);
  const dark = pair('#203044', true);
  return light.map((bar, i) => ({ bar, darkBar: dark[i] }));
}

function setupHints() {
  const hint = document.querySelector('#hint');
  let active;
  const compact = matchMedia('(max-width: 960px)');
  function control(target) {
    return target.closest(compact.matches ? '[data-tip],button[aria-label]:has(.wideText)' : '[data-tip]');
  }
  const hide = () => {
    active = null;
    hint.classList.remove('visible');
  };
  function show(el) {
    if (!el || document.querySelector('dialog[open]')) return hide();
    const rect = el.getBoundingClientRect(),
      w = window.innerWidth;
    hint.textContent = el.dataset.tip || el.getAttribute('aria-label');
    const left = Math.min(
      w - hint.offsetWidth - 6,
      Math.max(6, rect.x + (rect.width - hint.offsetWidth) / 2)
    );
    const top =
      rect.bottom + hint.offsetHeight + 14 > innerHeight ? rect.top - hint.offsetHeight - 6 : rect.bottom + 6;
    if (!active) {
      hint.style.transition = 'none';
      hint.style.transform = 'translate(' + left + 'px,' + top + 'px)';
      void hint.offsetWidth;
      hint.style.transition = '';
    }
    hint.style.transform = 'translate(' + left + 'px,' + top + 'px)';
    hint.classList.add('visible');
    active = el;
  }
  document.addEventListener('pointerover', (e) => {
    if (e.pointerType === 'mouse') show(control(e.target));
  });
  document.addEventListener('pointerout', (e) => {
    if (!e.relatedTarget) hide();
  });
  document.addEventListener('focusin', (e) => {
    if (e.target.matches(':focus-visible')) show(control(e.target));
  });
  document.addEventListener('focusout', (e) => {
    if (!e.relatedTarget?.closest?.('[data-tip]')) hide();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') hide();
  });
  document.addEventListener('click', hide, true);
  window.addEventListener('scroll', hide, true);
  window.addEventListener('resize', hide);
}
function toggleDetail(panel, button, opened, id) {
  const expand = !opened.has(id);
  if (expand) opened.add(id);
  else opened.delete(id);
  button.setAttribute('aria-expanded', expand);
  const from = panel.getBoundingClientRect().height;
  panel.getAnimations().forEach((anim) => anim.cancel());
  panel.hidden = false;
  if (reduced.matches) {
    panel.hidden = !expand;
    return;
  }
  const effect = panel.animate(
    [
      { height: from + 'px', opacity: expand ? 0 : 1 },
      { height: (expand ? panel.scrollHeight : 0) + 'px', opacity: expand ? 1 : 0 },
    ],
    { duration: expand ? 180 : 105, easing: 'cubic-bezier(.2,.7,.25,1)' }
  );
  effect.onfinish = () => {
    panel.hidden = !opened.has(id);
  };
}
function dismissDialog(dialog) {
  if (!dialog.open) return;
  if (reduced.matches) {
    dialog.close();
    return;
  }
  const motion = dialog.animate(
    [
      { opacity: 1, transform: 'translateY(0)' },
      { opacity: 0, transform: 'translateY(4px)' },
    ],
    { duration: 85, easing: 'ease-in' }
  );
  motion.onfinish = () => dialog.close();
}
