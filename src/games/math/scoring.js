/** Tries, set score, feedback line and home-card summary. Pure: no DOM. */
import { CREDIT, PROBLEMS_PER_SET } from './content.js';

/**
 * Tracks one problem's tries. `submit(value)` → 'right' | 'retry' | 'shown';
 * a timed-out try is `submit(null)`.
 */
export function createTries(answer) {
  let tries = 0;
  let outcome = null;
  return {
    submit(value) {
      if (outcome) return outcome === 'shown' ? 'shown' : 'right';
      tries++;
      if (value === answer) outcome = tries === 1 ? 'first' : 'second';
      else if (tries >= 2) outcome = 'shown';
      if (!outcome) return 'retry';
      return outcome === 'shown' ? 'shown' : 'right';
    },
    get tries() { return tries; },
    /** 'first' | 'second' | 'shown' | null while still open. */
    get outcome() { return outcome; },
  };
}

/** Score 0–100 for a set: 100 × sum of credits ÷ 5. */
export function setScore(outcomes) {
  const sum = outcomes.reduce((total, o) => total + (CREDIT[o] ?? 0), 0);
  return Math.round((100 * sum) / PROBLEMS_PER_SET);
}

const plural = (n, word) => `${n} ${word}`;

/** One feedback line, e.g. "4 right first try, 1 on the second try". */
export function feedbackLine(outcomes) {
  const count = (o) => outcomes.filter((x) => x === o).length;
  const first = count('first');
  const second = count('second');
  const shown = count('shown');
  if (first === outcomes.length) return `All ${first} right on the first try!`;
  const parts = [`${first} right first try`];
  if (second) parts.push(`${second} on the second try`);
  if (shown) parts.push(`${plural(shown, shown === 1 ? 'answer' : 'answers')} shown`);
  return parts.join(', ');
}

/** Home-card line from each round's best `detail`, e.g. "Right first try: 18 of 25". */
export function summarize(details) {
  const outcomes = details.filter((d) => Array.isArray(d?.outcomes)).flatMap((d) => d.outcomes);
  if (!outcomes.length) return 'Sets of 5 problems. Hints are free!';
  return `Right first try: ${outcomes.filter((o) => o === 'first').length} of ${outcomes.length}`;
}
