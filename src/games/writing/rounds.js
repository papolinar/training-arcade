/**
 * Builds a Writing World's rounds and the text a round traces.
 * Round spec: { group, text?, hint?, live? }. Name rounds carry `live: 'name'`
 * instead of text: they trace the current Name setting (see core/world.js).
 */
import {
  CATEGORIES, ITEMS_BY_LENGTH, CAPITALS, LOWERCASE, DIGITS, PUNCTUATION, SENTENCES, SCORE_GOALS,
} from './content.js';

const repeated = (glyph) => `${glyph}  ${glyph}  ${glyph}`;

const ITEM_SOURCES = {
  caps: (rng, n) => rng.shuffle(CAPITALS).slice(0, n).map((c) => ({ text: repeated(c) })),
  lower: (rng, n) => rng.shuffle(LOWERCASE).slice(0, n).map((c) => ({ text: repeated(c) })),
  nums: (rng, n) => rng.shuffle(DIGITS).slice(0, n).map((c) => ({ text: repeated(c) })),
  punct: (rng, n) => rng.shuffle(PUNCTUATION).slice(0, n).map(([text, mark]) => ({ text, hint: `Find the ${mark}` })),
  name: (_rng, n) => Array.from({ length: n }, () => ({ live: 'name' })),
  sent: (rng, n) => rng.shuffle(SENTENCES).slice(0, n).map((text) => ({ text })),
};

/**
 * @param {{length?:string}} cfg
 * @param {ReturnType<import('../../core/rng.js').createRng>} rng
 */
export function buildRounds(cfg, rng) {
  const counts = ITEMS_BY_LENGTH[cfg.length] ?? ITEMS_BY_LENGTH.standard;
  return CATEGORIES.flatMap(({ id }) => ITEM_SOURCES[id](rng, counts[id]).map((item) => ({ group: id, ...item })));
}

/**
 * What a round traces right now, or '' when it needs a Name that isn't set.
 * @param {{text?:string, live?:string}} round
 * @param {Record<string, any>} cfg
 */
export function traceText(round, cfg) {
  if (round.live) return String(cfg[round.live] ?? '').trim();
  return round.text ?? '';
}

export const categoryOf = (round) => CATEGORIES.find((c) => c.id === round.group);

/**
 * One line for the results card: names whichever side cost more points.
 * @param {{coverage:number, precision:number}} result
 * @param {number} score
 */
export function feedbackFor({ coverage, precision }, score) {
  if (score >= 95) return 'Neat and complete. Super tracing!';
  const coverageLoss = 1 - Math.min(1, coverage / SCORE_GOALS.coverageGoal);
  const precisionLoss = 1 - Math.min(1, precision / SCORE_GOALS.precisionGoal);
  return coverageLoss >= precisionLoss
    ? 'Orange shows what you missed. Trace every part of each letter.'
    : 'Red shows ink outside. Go slow and stay on the letters.';
}

/**
 * Home-card summary: average per category that has scores, e.g. "ABC 88 · abc 72".
 * @param {Record<string, number|null>} scores from core groupScores()
 */
export function summarizeScores(scores) {
  const parts = CATEGORIES.filter((c) => scores[c.id] != null).map((c) => `${c.short} ${scores[c.id]}`);
  return parts.length ? parts.join(' · ') : 'Trace letters, numbers and sentences';
}
