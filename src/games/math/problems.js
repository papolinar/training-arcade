/**
 * Problem pools per level and World building. Pure: no DOM.
 *
 * A problem is { op, a, b, c, hide, layout? } where `a op b = c` and `hide`
 * names the number the child types ('c' for a plain problem, 'a' or 'b' for a
 * missing-number one). `layout` is 'groups' or 'array' for ×.
 */
import {
  DEFAULT_LEVEL, DIVIDE, FALLBACK_OPERATION, LEVELS, MULTIPLY, OPERATIONS,
  PROBLEMS_PER_SET, SETS_BY_LENGTH, SPECIAL_SHARE,
} from './content.js';

const SIGNS = Object.fromEntries(OPERATIONS.map((o) => [o.id, o.sign]));
const PLUS_MINUS = new Set(['add', 'sub']);

const add = (a, b) => ({ op: 'add', a, b, c: a + b, hide: 'c' });
const sub = (a, b) => ({ op: 'sub', a, b, c: a - b, hide: 'c' });
const range = (lo, hi) => Array.from({ length: hi - lo + 1 }, (_, i) => lo + i);
const pairs = (as, bs, keep) => as.flatMap((a) => bs.filter((b) => keep(a, b)).map((b) => [a, b]));

/** The number the child must type. */
export const answerOf = (p) => p[p.hide];

/** Unique key for "the same problem". */
export const keyOf = (p) => `${p.op}:${p.a}:${p.b}:${p.hide}`;

/** Number sentence parts, with null where the answer goes: e.g. [8, '+', null, '=', 15]. */
export function sentenceOf(p) {
  const show = (part) => (p.hide === part ? null : p[part]);
  return [show('a'), SIGNS[p.op], show('b'), '=', show('c')];
}

/** True when + or − crosses 10 using single-digit steps (8 + 5, 13 − 5). */
export function bridgesTen(p) {
  if (p.op === 'add') return p.a <= 9 && p.b <= 9 && p.c > 10;
  if (p.op === 'sub') return p.a > 10 && p.a <= 19 && p.b <= 9 && p.c < 10;
  return false;
}

/** True when a 2-digit sum or difference carries or borrows in the ones. */
export function regroups(p) {
  if (p.op === 'add') return (p.a % 10) + (p.b % 10) >= 10;
  if (p.op === 'sub') return p.a % 10 < p.b % 10;
  return false;
}

const factsTo = (max) => ({
  add: pairs(range(1, max - 1), range(1, max - 1), (a, b) => a + b <= max).map(([a, b]) => add(a, b)),
  sub: pairs(range(1, max), range(1, max), (a, b) => b <= a).map(([a, b]) => sub(a, b)),
});

function levelThree() {
  const twoDigit = range(10, 99);
  const ones = range(1, 9);
  const tens = range(1, 9).map((t) => t * 10);
  return {
    add: [
      ...pairs(twoDigit, ones, (a, b) => (a % 10) + b <= 9),
      ...pairs(twoDigit, tens, (a, b) => a + b <= 99),
    ].map(([a, b]) => add(a, b)),
    sub: [
      ...pairs(twoDigit, ones, (a, b) => a % 10 >= b),
      ...pairs(twoDigit, tens, (a, b) => b <= a),
    ].map(([a, b]) => sub(a, b)),
  };
}

function levelFour() {
  const twoDigit = range(10, 99);
  return {
    add: pairs(twoDigit, twoDigit, (a, b) => a + b <= 100).map(([a, b]) => add(a, b)).filter(regroups),
    sub: pairs(twoDigit, twoDigit, (a, b) => b < a).map(([a, b]) => sub(a, b)).filter(regroups),
  };
}

/** Missing-number problems with a total of 11–20: a + ? = c, ? + b = c, c − ? = b. */
function missingNumbers() {
  const facts = factsTo(20);
  return {
    add: facts.add.filter((p) => p.c > 10).flatMap((p) => [{ ...p, hide: 'a' }, { ...p, hide: 'b' }]),
    sub: facts.sub.filter((p) => p.a > 10 && p.c >= 1).map((p) => ({ ...p, hide: 'b' })),
  };
}

function multiplyPool(level) {
  const { groups, size } = MULTIPLY[level];
  return pairs(range(...groups), range(...size), () => true).map(([a, b]) => ({ op: 'mul', a, b, c: a * b, hide: 'c' }));
}

function dividePool(level) {
  const { maxTotal, plates } = DIVIDE[level];
  return pairs(range(...plates), range(1, maxTotal), (p, q) => p * q <= maxTotal)
    .map(([p, q]) => ({ op: 'div', a: p * q, b: p, c: q, hide: 'c' }));
}

/**
 * Pools for one level: `main` per operation, plus `special` for + and − at
 * levels 2 (bridging 10) and 4 (missing number).
 */
export function poolsFor(level) {
  const lv = LEVELS.includes(Number(level)) ? Number(level) : DEFAULT_LEVEL;
  const mul = multiplyPool(lv);
  const div = dividePool(lv);
  if (lv === 1) return { main: { ...factsTo(10), mul, div }, special: null };
  if (lv === 2) {
    const facts = factsTo(20);
    return {
      main: { add: facts.add.filter((p) => !bridgesTen(p)), sub: facts.sub.filter((p) => !bridgesTen(p)), mul, div },
      special: { add: facts.add.filter(bridgesTen), sub: facts.sub.filter(bridgesTen) },
    };
  }
  if (lv === 3) return { main: { ...levelThree(), mul, div }, special: null };
  return { main: { ...levelFour(), mul, div }, special: missingNumbers() };
}

/** Enabled operation ids from cfg toggles (op_add …); none on → Add only. */
export function enabledOperations(cfg) {
  const on = OPERATIONS.filter((o) => cfg?.[`op_${o.id}`] ?? o.default).map((o) => o.id);
  return on.length ? on : [FALLBACK_OPERATION];
}

/**
 * Which operation fills each slot of set `setIndex`: as even as possible,
 * the extra slots rotating between sets so no operation always gets more.
 */
export function slotsForSet(ops, setIndex) {
  const counts = ops.map(() => Math.floor(PROBLEMS_PER_SET / ops.length));
  for (let k = 0; k < PROBLEMS_PER_SET % ops.length; k++) counts[(setIndex + k) % ops.length]++;
  return ops.flatMap((op, i) => Array(counts[i]).fill(op));
}

/** How many ± problems in a set come from the special pool. */
export const specialCount = (plusMinusCount) => Math.ceil(plusMinusCount * SPECIAL_SHARE);

/**
 * Draws problems without repeats: a deck per pool, refilled (reshuffled) only
 * when the whole pool has been used. Keys stay unique within a World while the
 * pool lasts.
 */
function createDealer(rng) {
  const decks = new Map();
  return (name, pool) => {
    let deck = decks.get(name);
    if (!deck?.length) {
      deck = rng.shuffle(pool);
      decks.set(name, deck);
    }
    return { ...deck.pop() };
  };
}

/** Builds the World's rounds: Quick 3 / Standard 5 / Long 8 sets of 5 problems. */
export function buildRounds(cfg, rng) {
  const level = LEVELS.includes(Number(cfg?.level)) ? Number(cfg.level) : DEFAULT_LEVEL;
  const sets = SETS_BY_LENGTH[cfg?.length] ?? SETS_BY_LENGTH.standard;
  const ops = enabledOperations(cfg);
  const { main, special } = poolsFor(level);
  const deal = createDealer(rng);

  return Array.from({ length: sets }, (_, s) => {
    const slots = slotsForSet(ops, s);
    const plusMinus = slots.flatMap((op, i) => (PLUS_MINUS.has(op) ? [i] : []));
    const specialSlots = new Set(special ? rng.shuffle(plusMinus).slice(0, specialCount(plusMinus.length)) : []);
    const problems = slots.map((op, i) => (specialSlots.has(i) ? deal(`special-${op}`, special[op]) : deal(op, main[op])));
    for (const p of problems) if (p.op === 'mul') p.layout = rng.next() < 0.5 ? 'groups' : 'array';
    return { level, problems: rng.shuffle(problems) };
  });
}
