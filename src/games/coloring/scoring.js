/**
 * Coloring World building, score maths, feedback and the game-home summary (all pure).
 */
import {
  BASE_WEIGHT, DEFAULT_LEVEL, HABIT_POINTS, PICTURES_PER_WORLD, SCORE_GOALS, TIPS, picturesForLevel,
} from './content.js';
import { habitsPassed } from './habits.js';

/**
 * Rounds = pictures for the level, shuffled with the World's RNG, no repeats.
 * @param {{level?: number|string, length?: string}} cfg
 * @param {{shuffle<T>(list: T[]): T[]}} rng
 */
export function buildRounds(cfg, rng) {
  const level = Number(cfg.level) || DEFAULT_LEVEL;
  const count = PICTURES_PER_WORLD[cfg.length] ?? PICTURES_PER_WORLD.standard;
  const pool = picturesForLevel(level);
  if (pool.length < count) throw new Error(`Coloring level ${level} has ${pool.length} pictures, needs ${count}`);
  return rng.shuffle(pool).slice(0, count).map((p) => ({ picture: p.id, level }));
}

/** Base = 100 × min(1, cov/0.95)^1.2 × min(1, prec/0.97), unrounded. */
export function baseScore({ coverage, precision }) {
  const { coverageGoal, precisionGoal } = SCORE_GOALS;
  return 100 * Math.min(1, coverage / coverageGoal) ** 1.2 * Math.min(1, precision / precisionGoal);
}

/** Final = round(0.85 × base + 5 × habits passed). */
export function finalScore(result, habits) {
  return Math.round(BASE_WEIGHT * baseScore(result) + HABIT_POINTS * habitsPassed(habits));
}

/** One feedback line: the weakest part first, otherwise praise. */
export function feedbackFor({ coverage, precision }, habits) {
  if (coverage < 0.8) return TIPS.coverage;
  if (precision < 0.9) return TIPS.precision;
  if (!habits.noGaps) return TIPS.gaps;
  if (!habits.smooth) return TIPS.scribble;
  if (!habits.edge) return TIPS.edge;
  if (coverage >= SCORE_GOALS.coverageGoal && precision >= SCORE_GOALS.precisionGoal) return TIPS.allPraise;
  return TIPS.edgePraise;
}

/** Game home line, e.g. "Habits: edge 2, smooth 1, no gaps 3". */
export function summarize(world) {
  const details = (world.detail ?? []).filter((d) => d?.habits);
  if (!details.length) return '';
  const count = (key) => details.filter((d) => d.habits[key]).length;
  return `Habits: edge ${count('edge')}, smooth ${count('smooth')}, no gaps ${count('noGaps')}`;
}
