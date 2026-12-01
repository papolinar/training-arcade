/**
 * Pure timing maths: matching taps to notes, grades, score, rushing/dragging,
 * calibration and the game-home trend. Times are in seconds unless named *Ms.
 */
import {
  CALIBRATION, CREDIT, EXTRA_TAP_PENALTY, LEAN_MS, LEAN_SHARE, PICKY_SCALE, WINDOWS_MS,
} from './content.js';

/** Timing windows in seconds for a Picky setting. */
export function windowsFor(picky) {
  const scale = PICKY_SCALE[picky] ?? PICKY_SCALE.normal;
  return {
    perfect: (WINDOWS_MS.perfect * scale) / 1000,
    good: (WINDOWS_MS.good * scale) / 1000,
    ok: (WINDOWS_MS.ok * scale) / 1000,
  };
}

// Float subtraction of clock times (2.96 − 3) lands a hair past a window edge; a nanosecond of slack fixes that.
const EDGE_SLACK_S = 1e-9;

/** @returns {'perfect'|'good'|'ok'|'miss'} */
export function gradeOf(offset, windows) {
  const d = Math.abs(offset) - EDGE_SLACK_S;
  if (d <= windows.perfect) return 'perfect';
  if (d <= windows.good) return 'good';
  if (d <= windows.ok) return 'ok';
  return 'miss';
}

/**
 * Pairs taps with notes, closest pairs first; each tap and note is used once and
 * a pair only counts inside the OK window.
 * @param {number[]} onsets note times
 * @param {number[]} taps tap times
 * @param {{perfect:number, good:number, ok:number}} windows
 * @returns {{notes: {time:number, tap:number|null, offset:number|null, grade:string}[], extra:number[]}}
 */
export function matchTaps(onsets, taps, windows) {
  const pairs = [];
  onsets.forEach((onset, n) => taps.forEach((tap, t) => {
    const offset = tap - onset;
    if (Math.abs(offset) - EDGE_SLACK_S <= windows.ok) pairs.push({ n, t, offset });
  }));
  pairs.sort((a, b) => Math.abs(a.offset) - Math.abs(b.offset) || a.n - b.n);

  const noteTap = new Map();
  const usedTaps = new Set();
  for (const { n, t, offset } of pairs) {
    if (noteTap.has(n) || usedTaps.has(t)) continue;
    noteTap.set(n, { t, offset });
    usedTaps.add(t);
  }
  const notes = onsets.map((time, n) => {
    const hit = noteTap.get(n);
    return hit
      ? { time, tap: taps[hit.t], offset: hit.offset, grade: gradeOf(hit.offset, windows) }
      : { time, tap: null, offset: null, grade: 'miss' };
  });
  const extra = taps.filter((_, t) => !usedTaps.has(t));
  return { notes, extra };
}

/** 100 × mean credit, minus 5 per extra tap, clamped to 0–100. */
export function scoreRound({ notes, extra }) {
  if (!notes.length) return 0;
  // Summing whole percents keeps 57.5 from becoming 57.4999… and rounding down.
  const percent = notes.reduce((sum, n) => sum + Math.round(CREDIT[n.grade] * 100), 0) / notes.length;
  const score = Math.round(percent) - EXTRA_TAP_PENALTY * extra.length;
  return Math.max(0, Math.min(100, score));
}

/**
 * Rushing (early) or dragging (late) from the paired taps' signed offsets.
 * @param {number[]} offsetsMs
 * @returns {{lean:'early'|'late'|'on'|'none', meanMs:number|null}}
 */
export function leanOf(offsetsMs) {
  if (!offsetsMs.length) return { lean: 'none', meanMs: null };
  const meanMs = offsetsMs.reduce((a, b) => a + b, 0) / offsetsMs.length;
  if (Math.abs(meanMs) <= LEAN_MS) return { lean: 'on', meanMs };
  const sameSide = offsetsMs.filter((o) => Math.sign(o) === Math.sign(meanMs)).length;
  if (sameSide / offsetsMs.length < LEAN_SHARE) return { lean: 'on', meanMs };
  return { lean: meanMs < 0 ? 'early' : 'late', meanMs };
}

const aboutMs = (ms) => Math.max(10, Math.round(Math.abs(ms) / 10) * 10);

/** The results card's feedback line. */
export function feedbackFor({ lean, meanMs }) {
  if (lean === 'early') return `You're rushing: about ${aboutMs(meanMs)} ms early. Wait for the beat!`;
  if (lean === 'late') return `You're dragging: about ${aboutMs(meanMs)} ms late. Get ready sooner!`;
  if (lean === 'none') return 'Tap the big pad on each note.';
  return 'Right on the beat!';
}

/**
 * Everything a finished round reports: score, feedback, and a small `detail` for the World.
 * @param {number[]} onsets
 * @param {number[]} taps already corrected for latency
 * @param {{perfect:number, good:number, ok:number}} windows
 */
export function judgeRound(onsets, taps, windows) {
  const match = matchTaps(onsets, taps, windows);
  const offsetsMs = match.notes.filter((n) => n.offset != null).map((n) => n.offset * 1000);
  const lean = leanOf(offsetsMs);
  const grades = { perfect: 0, good: 0, ok: 0, miss: 0 };
  for (const n of match.notes) grades[n.grade]++;
  return {
    match,
    score: scoreRound(match),
    detail: {
      feedback: feedbackFor(lean),
      lean: lean.lean,
      meanMs: lean.meanMs == null ? null : Math.round(lean.meanMs),
      grades,
      extra: match.extra.length,
    },
  };
}

/**
 * Median offset (ms) of taps against calibration clicks, or null with too few taps.
 * A tap belongs to its nearest click if within half the gap between clicks.
 * @param {number[]} clicks
 * @param {number[]} taps
 */
export function calibrationOffset(clicks, taps, minTaps = CALIBRATION.minTaps) {
  if (!clicks.length) return null;
  const gap = clicks.length > 1 ? clicks[1] - clicks[0] : 1;
  const offsets = [];
  const used = new Set();
  for (const tap of taps) {
    let best = -1;
    for (let c = 0; c < clicks.length; c++) {
      if (best === -1 || Math.abs(tap - clicks[c]) < Math.abs(tap - clicks[best])) best = c;
    }
    const offset = tap - clicks[best];
    if (Math.abs(offset) < gap / 2 && !used.has(best)) {
      used.add(best);
      offsets.push(offset * 1000);
    }
  }
  if (offsets.length < minTaps) return null;
  return median(offsets);
}

export function median(values) {
  const sorted = values.slice().sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

/** Game-home line from each played round's `detail.lean`. */
export function summarizeTrend(details) {
  const counts = { early: 0, on: 0, late: 0 };
  for (const d of details) if (d && d.lean in counts) counts[d.lean]++;
  if (counts.early + counts.on + counts.late === 0) return 'Listen first, then tap it back.';
  return `Timing so far: ${counts.early} early, ${counts.on} on the beat, ${counts.late} late`;
}
