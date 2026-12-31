// Build 70 (ae441ae) snapshot and narrative helpers, retained only for the
// historical presentation assertions in scoring-integrity.test.mjs.
// These compatibility fixtures use the current engine and formatters.
function miIsValidHexColor(value) {
  return typeof value === 'string' && /^#([0-9a-fA-F]{6})$/.test(value.trim());
}

function miHexToRgbString(hex, fallback = '107 114 128') {
  if (!miIsValidHexColor(hex)) return fallback;

  const clean = hex.trim().slice(1);
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);

  return `${r} ${g} ${b}`;
}

function miRgbStringToChannels(rgbString, fallback = [107, 114, 128]) {
  if (typeof rgbString !== 'string') return fallback;

  const parts = rgbString
    .trim()
    .split(/\s+/)
    .map(Number)
    .filter(n => Number.isFinite(n));

  if (parts.length !== 3) return fallback;
  return parts.map(n => miClamp(Math.round(n), 0, 255));
}

function miMixRgbStrings(rgbA, rgbB, weightA = 0.5) {
  const a = miRgbStringToChannels(rgbA);
  const b = miRgbStringToChannels(rgbB);
  const wa = miClamp(Number(weightA), 0, 1);
  const wb = 1 - wa;

  const mixed = [
    Math.round((a[0] * wa) + (b[0] * wb)),
    Math.round((a[1] * wa) + (b[1] * wb)),
    Math.round((a[2] * wa) + (b[2] * wb))
  ];

  return `${mixed[0]} ${mixed[1]} ${mixed[2]}`;
}

function miRelativeLuminanceFromRgbString(rgbString) {
  const [r, g, b] = miRgbStringToChannels(rgbString).map(v => {
    const channel = v / 255;
    return channel <= 0.03928
      ? channel / 12.92
      : Math.pow((channel + 0.055) / 1.055, 2.4);
  });

  return (0.2126 * r) + (0.7152 * g) + (0.0722 * b);
}

function miNormalizeTeamBranding(teamName) {
  const raw = getTeamBranding(teamName);

  const safePrimary = miIsValidHexColor(raw?.primary) ? raw.primary.trim() : '#6b7280';
  const rawSecondary = miIsValidHexColor(raw?.secondary) ? raw.secondary.trim() : '';
  const rawTertiary = miIsValidHexColor(raw?.tertiary) ? raw.tertiary.trim() : '';

  const primaryRgb = miHexToRgbString(safePrimary, '107 114 128');

  let safeSecondary = rawSecondary;
  if (!safeSecondary) {
    safeSecondary = safePrimary;
  }

  let safeTertiary = rawTertiary;
  if (!safeTertiary) {
    // Prefer an explicitly distinct third layer when available,
    // but preserve existing behavior by falling back safely.
    safeTertiary = safeSecondary || safePrimary;
  }

  const secondaryRgb = miHexToRgbString(safeSecondary, primaryRgb);
  const tertiaryRgb = miHexToRgbString(safeTertiary, secondaryRgb || primaryRgb);

  const secondaryLum = miRelativeLuminanceFromRgbString(secondaryRgb);
  const tertiaryLum = miRelativeLuminanceFromRgbString(tertiaryRgb);

  // If secondary is essentially white/very bright, keep it as a highlight color,
  // but derive a more useful ambient blend color so the glow still has depth.
  const ambientSecondaryRgb =
    secondaryLum > 0.88
      ? miMixRgbStrings(primaryRgb, '255 255 255', 0.72)
      : secondaryRgb;

  // Same idea for tertiary so downstream styling can use it safely
  // even when the tertiary color is near-white.
  const ambientTertiaryRgb =
    tertiaryLum > 0.88
      ? miMixRgbStrings(primaryRgb, '255 255 255', 0.58)
      : tertiaryRgb;

  // Preserve existing glow behavior exactly as anchored to primary + ambient secondary.
  const glowMidRgb = miMixRgbStrings(primaryRgb, ambientSecondaryRgb, 0.58);
  const glowEdgeRgb = miMixRgbStrings(primaryRgb, ambientSecondaryRgb, 0.32);

  return {
    ...raw,
    team: raw?.team || teamName || 'Unknown Team',
    shortName: raw?.shortName || raw?.team || teamName || 'Unknown Team',
    primary: safePrimary,
    secondary: safeSecondary,
    tertiary: safeTertiary,
    primaryRgb,
    secondaryRgb,
    tertiaryRgb,
    ambientSecondaryRgb,
    ambientTertiaryRgb,
    glowMidRgb,
    glowEdgeRgb
  };
}

function buildMadnessBackTextForTeam(side, result, copy) {
  const team = side === 'A' ? result?.a : result?.b;
  const score = side === 'A' ? result?.miA_raw : result?.miB_raw;
  const probability = side === 'A' ? result?.scoring?.probabilityA : result?.scoring?.probabilityB;
  const cfg = copy?.madness_explain;
  if (!team || !Number.isFinite(score) || !Number.isFinite(probability)) {
    return cfg?.fallback_template || 'The score combines weighted Baseline MI, seed and résumé.';
  }
  return miFillTemplate(cfg?.template || '{{team}} has a win probability of {{probability}}.', {
    team: team.name, score: miFormatMI(score), probability: miFormatProbability(probability)
  });
}

function miFillTemplate(tpl, vars) {
  if (!tpl) return '';
  return String(tpl).replace(/{{\s*([\w]+)\s*}}/g, (_, key) => {
    const v = vars && Object.prototype.hasOwnProperty.call(vars, key) ? vars[key] : '';
    return (v == null ? '' : String(v));
  });
}

function getTeamByName(name) {
  return TEAMS[name] || null;
}

function getLeanBand(diff) {
  if (diff === 0) return 'Push';
  return window.MI_COPY?.summary_phrases?.[getSummaryGapKey(diff)]?.label || 'Lean';
}

function miFormatMI(x) {
  return Number.isFinite(x) ? miFormatUiPointsFromMiSpace(x) : "—";
}

function miLogForecast(entry) {
  if (entry?.model === MI_LOG_MODEL) return entry;
  const season = miGetCurrentDatasetMeta().season;
  if (!season || Number(entry?.season) !== season) return null;
  const a = getTeamByName(entry.teamA);
  const b = getTeamByName(entry.teamB);
  if (!a || !b || a === b) return null;
  const miA = miScoringTerms(a).total;
  const miB = miScoringTerms(b).total;
  const diff = miA - miB;
  if (!Number.isFinite(diff)) return null;
  return { miA, miB, leanSide: miWinnerSide(diff) || 'push', leanTier: miLeanTierFromDiff(diff) };
}

function miDescribeForecast(result, metrics = {}) {
  const delta = result.final_delta;
  const side = miWinnerSide(delta);
  if (!side) return {
    headline: 'Push',
    explanation: metrics.push || 'The unrounded scores are equal. Each team has a 50% chance to win.'
  };

  const other = side === 'a' ? 'b' : 'a';
  const scoring = result.scoring;
  const left = scoring?.[side] ?? miScoringTerms(result[side]);
  const right = scoring?.[other] ?? miScoringTerms(result[other]);
  const gaps = [left.baseline - right.baseline, left.seed - right.seed, left.resume - right.resume];
  const largest = Math.max(...gaps);
  const factor = ['weighted baseline', 'tournament seed', 'résumé'][gaps.indexOf(largest)];
  const probability = scoring ? (side === 'a' ? scoring.probabilityA : scoring.probabilityB)
    : miWinProbabilities(Math.abs(delta)).probabilityA;
  const fields = {
    winner: result[side].name, loser: result[other].name,
    gap: miFormatUiAbsPointsFromMiSpace(delta).replace('<0.1', 'less than 0.1'),
    chance: miFormatProbability(probability),
    advantage: gaps.filter(gap => gap === largest).length > 1
      ? 'The largest contributions to the lead are tied.'
      : `Its largest advantage comes from its ${factor}.`
  };
  return {
    headline: miFillTemplate(metrics.primary_text || '{{winner}} leads {{loser}} by {{gap}} MI.', fields),
    explanation: miFillTemplate(metrics.explanation || '{{winner}} has a win probability of {{chance}}. {{advantage}}', fields)
  };
}

const MI_INTERACTION_UI_ORDER = [
  "turnover_pressure",
  "perimeter_variance_pressure",
  "rim_access_pressure",
  "rebounding_pressure",
  "foul_pressure"
];

const MI_INTERACTION_UI_LABELS = {
  turnover_pressure: "Turnover Pressure",
  perimeter_variance_pressure: "Perimeter Variance",
  rim_access_pressure: "Rim Access",
  rebounding_pressure: "Rebounding Pressure",
  foul_pressure: "Foul Pressure"
};

function miNormalizeInteractionEntry(raw, aName = "Team A", bName = "Team B") {
  let aAdj = 0;
  let bAdj = 0;
  let edgeText = "EVEN";
  let winner = null;
  let displayStrength = "none";

  if (typeof raw === "number") {
    aAdj = raw;
    bAdj = -raw;
    winner = raw > 0 ? "A" : raw < 0 ? "B" : null;
    edgeText =
      raw > 0 ? `FAVORS ${aName}` :
      raw < 0 ? `FAVORS ${bName}` :
      "EVEN";
  } else if (raw && typeof raw === "object") {
    aAdj = Number(raw.aAdj ?? 0);
    bAdj = Number(raw.bAdj ?? 0);
    winner = raw.winner ?? (aAdj > 0 ? "A" : aAdj < 0 ? "B" : null);
    displayStrength = raw.display_strength || "none";

    edgeText =
      raw.edge ||
      (winner === "A" ? `FAVORS ${aName}` :
       winner === "B" ? `FAVORS ${bName}` :
       "EVEN");
  }

  return {
    aAdj,
    bAdj,
    edgeText,
    winner,
    displayStrength
  };
}

function miAppliedChannel(raw, result, aName, bName) {
  const channel = miNormalizeInteractionEntry(raw, aName, bName);
  channel.aAdj *= result.a.mi_int_rFact ?? 1;
  channel.bAdj *= result.b.mi_int_rFact ?? 1;
  return channel;
}

const INT_CONSOLE_KEYMAP = {
  turnover_pressure: "turnover_pressure",
  perimeter_variance_pressure: "three_pt_tension",
  rim_access_pressure: "paint_tension",
  rebounding_pressure: "glass_tension",
  foul_pressure: "ft_pressure"
};

function miHash32(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function miStrength(absAdj) {
  if (absAdj >= 0.50) return 'major';
  if (absAdj >= 0.25) return 'moderate';
  if (absAdj >  0.00) return 'thin';
  return 'none';
}

function miFillTeamTokens(text, aName, bName, tokenA = "{{TEAM_A}}", tokenB = "{{TEAM_B}}") {
  if (!text) return "";
  return String(text)
    .split(tokenA).join(aName)
    .split(tokenB).join(bName);
}

function miPickPool({ seedBase, rerunIndex, hasAlt }) {
  // stable flip only on rerun; if no alt, always primary
  if (!hasAlt) return 'primary';
  const h = miHash32(seedBase);
  const preferAlt = ((h + (rerunIndex || 0)) % 2) === 1;
  return preferAlt ? 'alt' : 'primary';
}

function miPickLine(lines, seedBase, rerunIndex, salt) {
  if (!Array.isArray(lines) || lines.length === 0) return "";
  const h = miHash32(seedBase + "::" + salt);
  const idx = (h + (rerunIndex || 0)) % lines.length;
  return lines[idx];
}

function miPairsToRender({ card, isTopDriver, defaults }) {
  let pairs = Number(defaults?.pair_count_default ?? 1);

  if (isTopDriver) {
    pairs = Math.max(pairs, Number(defaults?.pair_count_if_top_driver ?? 2));
  }

  const threshold = String(defaults?.pair_count_if_strength_at_least ?? 'moderate').toLowerCase();
  const s = miStrength(Math.abs(card.adj));

  const meetsThreshold =
    threshold === 'thin' ||
    (threshold === 'moderate' && (s === 'moderate' || s === 'major')) ||
    (threshold === 'major' && s === 'major');

  if (meetsThreshold) pairs = Math.max(pairs, 2);

  // Even interactions: keep them single-line unless they’re also a true driver
  if (card.case === 'even' && !(isTopDriver && s !== 'none')) pairs = 1;

  return Math.max(1, Math.min(2, pairs));
}

function renderInteractionsConsole(result) {
  const host = document.getElementById("interactionsNarrativeHost");
  if (!host) return;

  const breakdown = result?.interactions?.breakdown || null;

  if (!breakdown) {
    host.innerHTML = `
      <div class="int-console-card is-placeholder">
        <div class="int-console-label">
          <span class="int-console-title">READY</span>
        </div>
        <div class="int-console-text">
          Run a matchup to populate the interaction channel narratives.
        </div>
      </div>
    `;
    return;
  }

  const copyRoot = window.MI_COPY?.interactions_console || null;
  const defaults = copyRoot?.meta?.defaults || {};
  const aName = result?.a?.name || result?.teamA?.name || result?.a?.team || "Team A";
  const bName = result?.b?.name || result?.teamB?.name || result?.b?.team || "Team B";

  host.innerHTML = "";

  const cardsMeta = MI_INTERACTION_UI_ORDER.map((key) => {
    const raw = breakdown?.[key];
    const normalized = miAppliedChannel(raw, result, aName, bName);
    const adj = Math.max(Math.abs(normalized.aAdj), Math.abs(normalized.bAdj));

    return {
      key,
      raw,
      normalized,
      adj
    };
  });

  const sortedByAdj = [...cardsMeta].sort((a, b) => b.adj - a.adj);
  const topDriverKey = sortedByAdj[0]?.adj > 0 ? sortedByAdj[0]?.key : null;

  cardsMeta.forEach((meta, idx) => {
    const { key, normalized, adj } = meta;

    const copyKey = INT_CONSOLE_KEYMAP[key] || key;
    const copyCh = copyRoot?.channels?.[copyKey] || null;

    const title =
      MI_INTERACTION_UI_LABELS[key] ||
      copyCh?.label ||
      key;

    // Choose a single narrative independent of the controls. Bind the copy's
    // A/B tokens to the same named teams in both orientations.
    const [first, second] = [aName, bName].sort();
    const favored = normalized.winner === 'A' ? aName : normalized.winner === 'B' ? bName : null;
    const resolvedCaseKey = !favored ? 'even' : favored === first ? 'a_adv' : 'b_adv';

    const caseObj = copyCh?.cases?.[resolvedCaseKey] || null;

    const seedBase = [
      first, second,
      result?.activeRound || result?.round || "",
      key,
      resolvedCaseKey
    ].join("::");

    const hasAlt = !!(caseObj?.alt || caseObj?.sentence_sets?.alt);

    const variant = miPickPool({
      seedBase,
      rerunIndex: 0,
      hasAlt
    });

    const pools =
      caseObj?.[variant] ||
      caseObj?.primary ||
      caseObj?.sentence_sets?.[variant] ||
      caseObj?.sentence_sets?.primary ||
      null;

    const isTopDriver = key === topDriverKey;
    const pairsToRender = miPairsToRender({
      card: { adj, case: resolvedCaseKey },
      isTopDriver,
      defaults
    });

    const line1 = pools?.s1
      ? miFillTeamTokens(
          miPickLine(pools.s1, seedBase, 0, `${key}::${resolvedCaseKey}::s1`),
          first,
          second
        )
      : "";

    const line2 = (pairsToRender >= 2 && pools?.s2?.length)
      ? miFillTeamTokens(
          miPickLine(pools.s2, seedBase, 0, `${key}::${resolvedCaseKey}::s2`),
          first,
          second
        )
      : "";

    const text = [line1, line2].filter(Boolean).join(" ");

    const card = document.createElement("div");
    card.className = "int-console-card";
    card.dataset.intKey = key;

    const labelEl = document.createElement("div");
    labelEl.className = "int-console-label";

    const titleSpan = document.createElement("span");
    titleSpan.className = "int-console-title";
    titleSpan.textContent = title.toUpperCase();

    const pill = document.createElement("span");
    pill.classList.add("int-edge-pill");

    if (normalized.winner === "A") {
      pill.classList.add("int-edge-A");
      pill.textContent = `FAVORS ${aName}`;
    } else if (normalized.winner === "B") {
      pill.classList.add("int-edge-B");
      pill.textContent = `FAVORS ${bName}`;
    } else {
      pill.classList.add("int-edge-even");
      pill.textContent = "EVEN";
    }

    labelEl.appendChild(titleSpan);
    labelEl.appendChild(pill);

    const textEl = document.createElement("div");
    textEl.className = "int-console-text";
    textEl.textContent = text || "—";

    card.appendChild(labelEl);
    card.appendChild(textEl);
    host.appendChild(card);
  });
}

function miFormatUiAbsPointsFromMiSpace(miValue) {
  const n = Number(miValue);
  if (!Number.isFinite(n)) return '—';

  // MI-space -> points, absolute magnitude for separation-style displays (gap/delta)
  const pts = Math.abs(n * 100);

  // avoid "-0.0" and tiny noise
  return pts > 0 && pts < 0.05 ? '<0.1' : pts.toFixed(1);
}

function miSafeNumber(value, fallback = 0) {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

function miFormatSnapMi(value) {
  return miFormatUiPointsFromMiSpace(value);
}

function miFormatSnapDelta(value) {
  return miFormatUiAbsPointsFromMiSpace(value);
}

function miGetRoundLabelSafe(roundCode) {
  if (typeof getRoundLabelFromCode === 'function' && roundCode) {
    return getRoundLabelFromCode(roundCode);
  }
  return roundCode || 'Round';
}

function miGetLeanInfoFromResult(result) {
  const diff = result.final_delta ?? result.delta ?? result.diff ?? 0;
  return { key: getSummaryGapKey(diff), label: getLeanBand(diff) };
}

function miGetSnapTeamsFromResult(result) {
  const a = result?.a || {};
  const b = result?.b || {};

  const nameA =
    a.name ||
    result?.teamA ||
    document.getElementById('miScorebugTeamA')?.textContent?.trim() ||
    document.getElementById('matchupCinderName')?.textContent?.trim() ||
    'Team A';

  const nameB =
    b.name ||
    result?.teamB ||
    document.getElementById('miScorebugTeamB')?.textContent?.trim() ||
    document.getElementById('matchupFavoriteName')?.textContent?.trim() ||
    'Team B';

  return {
    a: {
      side: 'a',
      name: nameA,
      shortName: miNormalizeTeamBranding(nameA).shortName || nameA,
      displayName: nameA,
      seed: Number.isFinite(Number(a.seed)) ? Number(a.seed) : null,
      role: a.role || null
    },
    b: {
      side: 'b',
      name: nameB,
      shortName: miNormalizeTeamBranding(nameB).shortName || nameB,
      displayName: nameB,
      seed: Number.isFinite(Number(b.seed)) ? Number(b.seed) : null,
      role: b.role || null
    }
  };
}

function miGetSnapMetricsFromResult(result) {
  const snap = result?.snapMetrics || null;

  if (snap) {
    const baselineMiA = miSafeNumber(snap.teamA?.baselineMiRaw, 0);
    const baselineMiB = miSafeNumber(snap.teamB?.baselineMiRaw, 0);
    const matchupMiA = miSafeNumber(snap.teamA?.matchupMiRaw, 0);
    const matchupMiB = miSafeNumber(snap.teamB?.matchupMiRaw, 0);
    const rawDelta = miSafeNumber(snap.delta?.raw, matchupMiA - matchupMiB);

    return {
      delta: {
        raw: rawDelta,
        absRaw: Math.abs(rawDelta),
        display: miFormatSnapDelta(rawDelta),
        absDisplay: miFormatSnapDelta(rawDelta)
      },
      teamA: {
        baselineMiRaw: baselineMiA,
        baselineMiDisplay: miFormatSnapMi(baselineMiA),
        matchupMiRaw: matchupMiA,
        matchupMiDisplay: miFormatSnapMi(matchupMiA)
      },
      teamB: {
        baselineMiRaw: baselineMiB,
        baselineMiDisplay: miFormatSnapMi(baselineMiB),
        matchupMiRaw: matchupMiB,
        matchupMiDisplay: miFormatSnapMi(matchupMiB)
      }
    };
  }

  // Fallback only if snapMetrics somehow does not exist
  const rawBaseA = miSafeNumber(result?.baseA, 0);
  const rawBaseB = miSafeNumber(result?.baseB, 0);
  const rawMatchupA = miSafeNumber(result?.miA_raw, 0);
  const rawMatchupB = miSafeNumber(result?.miB_raw, 0);
  const rawDelta = miSafeNumber(
    result?.final_delta,
    rawMatchupA - rawMatchupB
  );

  return {
    delta: {
      raw: rawDelta,
      absRaw: Math.abs(rawDelta),
      display: miFormatSnapDelta(rawDelta),
      absDisplay: miFormatSnapDelta(rawDelta)
    },
    teamA: {
      baselineMiRaw: rawBaseA,
      baselineMiDisplay: miFormatSnapMi(rawBaseA),
      matchupMiRaw: rawMatchupA,
      matchupMiDisplay: miFormatSnapMi(rawMatchupA)
    },
    teamB: {
      baselineMiRaw: rawBaseB,
      baselineMiDisplay: miFormatSnapMi(rawBaseB),
      matchupMiRaw: rawMatchupB,
      matchupMiDisplay: miFormatSnapMi(rawMatchupB)
    }
  };
}

function miBuildSnapPayload(result, options = {}) {
  if (!result) return null;

  const layout = options.layout || 'landscape';
  const teams = miGetSnapTeamsFromResult(result);
  const metrics = miGetSnapMetricsFromResult(result);
  const dataset = miGetCurrentDatasetMeta();

  const roundCode =
    result?.round ||
    result?.roundCode ||
    window.CURRENT_ROUND ||
    CURRENT_ROUND ||
    '';

  const roundLabel = miGetRoundLabelSafe(roundCode);

  const winnerSide = miWinnerSide(metrics.delta.raw);
  const winnerName = winnerSide ? teams[winnerSide].name : null;
  const loserName = winnerSide ? teams[winnerSide === 'a' ? 'b' : 'a'].name : null;
  const lean = miGetLeanInfoFromResult({ delta: metrics.delta.raw });

  const brandA = miNormalizeTeamBranding(teams.a.name);
  const brandB = miNormalizeTeamBranding(teams.b.name);
  const winnerBrand = winnerSide === 'a' ? brandA : winnerSide === 'b' ? brandB : miNormalizeTeamBranding('');

  const now = new Date();
  const generatedAtIso = now.toISOString();
  const generatedAtDisplay = now.toLocaleString([], {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit'
  });

  const winChance = miFormatProbability(result.scoring
    ? Math.max(result.scoring.probabilityA, result.scoring.probabilityB)
    : miWinProbabilities(Math.abs(metrics.delta.raw)).probabilityA);
  const headline = winnerSide ? `${winnerName} is the model pick` : 'Push';
  const subline = `${lean.label} • ΔMI ${metrics.delta.display}`;

  const sizeMap = {
    landscape: { width: 1200, height: 630 },
    portrait: { width: 1080, height: 1350 },
    square: { width: 1080, height: 1080 }
  };

  const size = sizeMap[layout] || sizeMap.landscape;

  const payload = {
    meta: {
      appName: 'The Madness Index',
      artifactName: 'MI Snap',
      snapVersion: '1.0',
      build: typeof MI_BUILD !== 'undefined' ? String(MI_BUILD) : '',
      generatedAtIso,
      generatedAtDisplay,
      source: 'matchup_result'
    },

    matchup: {
      round: {
        code: roundCode || '',
        label: roundLabel
      },
      dataset,
      teamA: teams.a,
      teamB: teams.b
    },

    verdict: {
      winnerSide,
      winnerName,
      loserName,
      edgeKey: lean.key,
      edgeLabel: lean.label,
      headline,
      subline,
      winChance,
      volatility: result.volatility?.score100,
      winnerDisplay: winnerName || 'Push',
      isTossUp: !winnerSide
    },

    metrics,

    branding: {
      teamA: {
        primary: brandA.primary,
        secondary: brandA.secondary,
        primaryRgb: brandA.primaryRgb,
        secondaryRgb: brandA.secondaryRgb,
        ambientSecondaryRgb: brandA.ambientSecondaryRgb,
        glowMidRgb: brandA.glowMidRgb,
        glowEdgeRgb: brandA.glowEdgeRgb,
        logo: brandA.logo || '',
        hasLogo: !!brandA.logo
      },
      teamB: {
        primary: brandB.primary,
        secondary: brandB.secondary,
        primaryRgb: brandB.primaryRgb,
        secondaryRgb: brandB.secondaryRgb,
        ambientSecondaryRgb: brandB.ambientSecondaryRgb,
        glowMidRgb: brandB.glowMidRgb,
        glowEdgeRgb: brandB.glowEdgeRgb,
        logo: brandB.logo || '',
        hasLogo: !!brandB.logo
      },
      winner: {
        side: winnerSide,
        primary: winnerBrand.primary,
        secondary: winnerBrand.secondary,
        primaryRgb: winnerBrand.primaryRgb,
        secondaryRgb: winnerBrand.secondaryRgb,
        logo: winnerBrand.logo || ''
      }
    },

    export: {
      layout,
      width: size.width,
      height: size.height,
      filename: '',
      shareText: ''
    }
  };

  payload.export.filename = miBuildSnapFilename(payload);
  payload.export.shareText = miBuildSnapShareText(payload);

  return payload;
}

function miBuildSnapShareText(payload) {
  if (!payload) return '';

  const round = payload.matchup?.round?.label || 'Round';
  const teamA = payload.matchup?.teamA?.name || 'Team A';
  const teamB = payload.matchup?.teamB?.name || 'Team B';
  const edge = payload.verdict?.edgeLabel || 'Lean';
  const winner = payload.verdict?.winnerName || 'Push';
  const delta = payload.metrics?.delta?.display || '0.000';
  const miA = payload.metrics?.teamA?.matchupMiDisplay || '0.000';
  const miB = payload.metrics?.teamB?.matchupMiDisplay || '0.000';

  return [
    `${teamA} vs ${teamB}`,
    `${round} • ${edge} (ΔMI ${delta})`,
    `Final MI · ${teamA} ${miA} | ${teamB} ${miB}`,
    `Model pick · ${winner} · ${payload.verdict.winChance} win probability`,
    ...(Number.isFinite(payload.verdict.volatility) ? [`Matchup volatility · ${payload.verdict.volatility}/100`] : []),
    `Generated with The Madness Index`
  ].join('\n');
}

function miBuildSnapFilename(payload) {
  if (!payload) return 'MI-Snap.png';

  const datasetYear =
    payload?.matchup?.dataset?.year ||
    payload?.matchup?.dataset?.season ||
    '';

  const seedA =
    payload?.matchup?.teamA?.seed != null
      ? `(${payload.matchup.teamA.seed})`
      : '';

  const seedB =
    payload?.matchup?.teamB?.seed != null
      ? `(${payload.matchup.teamB.seed})`
      : '';

  const safeA = String(payload?.matchup?.teamA?.name || 'TeamA')
    .replace(/[^a-z0-9]+/gi, '_')
    .replace(/^_+|_+$/g, '');

  const safeB = String(payload?.matchup?.teamB?.name || 'TeamB')
    .replace(/[^a-z0-9]+/gi, '_')
    .replace(/^_+|_+$/g, '');

  const yearPrefix = datasetYear ? `${datasetYear}-` : '';

  return `MI-Snap-${yearPrefix}${seedA}${safeA}_vs_${seedB}${safeB}.png`;
}
