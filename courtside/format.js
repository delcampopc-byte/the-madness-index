'use strict';

function miEscapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function getRoundLabelFromCode(code) {
  switch (code) {
    case 'R64':
      return 'Round of 64';
    case 'R32':
      return 'Round of 32';
    case 'S16':
      return 'Sweet Sixteen';
    case 'E8':
      return 'Elite Eight';
    case 'Opening':
      return 'Opening Round';
    case 'First4':
      return 'First Four';
    case 'F4':
      return 'Final Four';
    case 'Champ':
      return 'Championship';
    default:
      return 'Select Round';
  }
}

function getSummaryGapKey(diff) {
  const d = Math.abs(typeof diff === 'number' ? diff : 0);
  if (d === 0) return 'push';

  // Classify small leads separately.
  if (d < 0.25) return 'tiny_0_25';
  if (d < 0.5) return 'tiny_0_50';
  if (d < 0.75) return 'tiny_0_75';
  if (d < 1.0) return 'tiny_1_00';

  // Display bands classify the raw gap before rounding.
  if (d < 2.0) return 'small_gap'; // 1.0–2.0
  if (d < 4.0) return 'medium_gap'; // 2.0–4.0
  return 'large_gap'; // 4.0+
}

function miFormatProbability(p) {
  if (!Number.isFinite(p)) return '—';
  const rounded = (100 * p).toFixed(1);
  if (rounded === '50.0' && p !== 0.5) return p > 0.5 ? 'just over 50%' : 'just under 50%';
  return rounded + '%';
}

function miFormatDisplayTotal(pointsSum) {
  const n = Number(pointsSum);
  if (!Number.isFinite(n)) return '0.0';
  return n > 0 ? `+${n.toFixed(1)}` : n.toFixed(1);
}

function miFormatUiPointsFromMiSpace(miValue) {
  const n = Number(miValue);
  if (!Number.isFinite(n)) return '—';

  // canonical UI scale: MI-space -> points
  const pts = n * 100;

  // avoid "-0.0"
  const clean = Math.abs(pts) < 0.05 ? 0 : pts;

  return miFormatDisplayTotal(clean);
}
