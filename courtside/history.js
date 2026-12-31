'use strict';

// Keep the stored schema compatible with existing matchup logs.
const MI_LOG_STORAGE_KEY = "mi.v4_2.matchupLog";

const MI_LOG_MAX_ENTRIES = 10;

const MI_LOG_MODEL = 'baseline-seed-resume';

const MI_LOG_LASTNEW_KEY = "MI_LOG_LASTNEW_ID_V1";

function miSetLastNewId(id) {
  try {
    if (id) localStorage.setItem(MI_LOG_LASTNEW_KEY, String(id));
    else localStorage.removeItem(MI_LOG_LASTNEW_KEY);
  } catch (e) {}
}

function miLeanTierFromDiff(diff) {
  const key = getSummaryGapKey(diff);
  return key === 'push' ? 0 : key === 'large_gap' ? 4 :
    key === 'medium_gap' ? 3 : key === 'small_gap' ? 2 : 1;
}

function miLoadLog() {
  try {
    const raw = localStorage.getItem(MI_LOG_STORAGE_KEY);
    if (!raw) return [];

    const parsed = JSON.parse(raw);

    if (Array.isArray(parsed)) {
      return parsed
        .filter(Boolean)
        .sort((a, b) => (b.ts || 0) - (a.ts || 0))
        .slice(0, MI_LOG_MAX_ENTRIES);
    }

    if (parsed && typeof parsed === "object") {
      const vals = Object.values(parsed);

      if (vals.length && typeof vals[0] === "object") {
        return vals
          .filter(Boolean)
          .sort((a, b) => (b.ts || 0) - (a.ts || 0))
          .slice(0, MI_LOG_MAX_ENTRIES);
      }

      return [parsed].filter(Boolean).slice(0, MI_LOG_MAX_ENTRIES);
    }

    return [];
  } catch (e) {
    return [];
  }
}

function miSaveLog(arr) {
  try {
    const safe = Array.isArray(arr) ? arr.filter(Boolean) : (arr ? [arr] : []);
    localStorage.setItem(
      MI_LOG_STORAGE_KEY,
      JSON.stringify(safe.slice(0, MI_LOG_MAX_ENTRIES))
    );
  } catch (e) {}
}

function miBuildLogId(result, sandbox) {
  const roundCode = result?.activeRound || result?.round || "NOROUND";
  const mode = sandbox ? "SBX" : roundCode;

  return `${Date.now()}__${mode}__${result?.a?.name || "A"}__${result?.b?.name || "B"}`;
}

function miPushLogFromResult(result, sandbox = false) {
  if (!result || !result.a || !result.b) return;

  const round = sandbox ? null : (result.activeRound || result.round || null);

  const miA =
    (typeof result.miA_raw === "number" && Number.isFinite(result.miA_raw))
      ? result.miA_raw
      : ((typeof result.miA === "number" && Number.isFinite(result.miA)) ? result.miA : null);

  const miB =
    (typeof result.miB_raw === "number" && Number.isFinite(result.miB_raw))
      ? result.miB_raw
      : ((typeof result.miB === "number" && Number.isFinite(result.miB)) ? result.miB : null);

  const diff =
    (typeof result.final_delta === "number" && Number.isFinite(result.final_delta))
      ? result.final_delta
      : (
          (typeof result.diff === "number" && Number.isFinite(result.diff))
            ? result.diff
            : ((Number.isFinite(miA) ? miA : 0) - (Number.isFinite(miB) ? miB : 0))
        );

  const entry = {
    id: miBuildLogId(result, sandbox),
    model: MI_LOG_MODEL,
    season: miGetCurrentDatasetMeta().season,
    ts: Date.now(),
    sandbox,
    round,
    ...(sandbox ? { sandboxRound: result.activeRound || result.round || null } : {}),
    teamA: result.a.name,
    teamB: result.b.name,
    miA,
    miB,
    diff,
    leanSide: miWinnerSide(diff) || 'push',
    leanTier: miLeanTierFromDiff(diff)
  };

  const existing = miLoadLog();
  existing.unshift(entry);
  miSaveLog(existing);

  miSetLastNewId(entry.id);
}
