/**
 * The only place rank thresholds live. To retune every game, change RANKS.
 * `color` names a theme token: `--rank-<color>`.
 */
export const RANKS = [
  { min: 95, rank: 'S', msg: 'Super star!', color: 'gold' },
  { min: 85, rank: 'A', msg: 'Awesome!', color: 'blue' },
  { min: 75, rank: 'B', msg: 'Great job!', color: 'teal' },
  { min: 65, rank: 'C', msg: 'Good try!', color: 'orange' },
  { min: 0, rank: 'D', msg: 'Keep practicing!', color: 'grey' },
];

/**
 * Turns a game score into a whole number from 0 to 100.
 * @param {number} score
 * @returns {number}
 */
export function normalizeScore(score) {
  if (typeof score !== 'number' || Number.isNaN(score)) {
    throw new TypeError(`Score must be a number, got ${String(score)}`);
  }
  return Math.min(100, Math.max(0, Math.round(score)));
}

/**
 * @param {number} score 0–100
 * @returns {{min:number, rank:string, msg:string, color:string}}
 */
export function rankOf(score) {
  const value = normalizeScore(score);
  return RANKS.find((entry) => value >= entry.min);
}
