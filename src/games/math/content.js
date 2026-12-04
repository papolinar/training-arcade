/** Math settings data: sets per session length, level ranges, timer, credits. */
export const PROBLEMS_PER_SET = 5;
export const SETS_BY_LENGTH = { quick: 3, standard: 5, long: 8 };
export const LEVELS = [1, 2, 3, 4];
export const DEFAULT_LEVEL = 2;

/** Operation ids in pad order, with the sign shown in the number sentence. */
export const OPERATIONS = [
  { id: 'add', sign: '+', label: 'Add (+)', default: true },
  { id: 'sub', sign: '−', label: 'Subtract (−)', default: true },
  { id: 'mul', sign: '×', label: 'Multiply (×)', default: false },
  { id: 'div', sign: '÷', label: 'Divide (÷)', default: false },
];
export const FALLBACK_OPERATION = 'add';

/** Equal groups for ×: how many groups and how many in each. */
export const MULTIPLY = {
  1: { groups: [2, 3], size: [1, 5] },
  2: { groups: [2, 5], size: [1, 5] },
  3: { groups: [2, 5], size: [1, 5] },
  4: { groups: [2, 5], size: [1, 5] },
};

/** Sharing for ÷: largest total and how many plates. */
export const DIVIDE = {
  1: { maxTotal: 10, plates: [2, 2] },
  2: { maxTotal: 20, plates: [2, 5] },
  3: { maxTotal: 20, plates: [2, 5] },
  4: { maxTotal: 25, plates: [2, 5] },
};

/** Share of ± problems per set that are "special": bridging 10 at level 2, missing-number at level 4. */
export const SPECIAL_SHARE = 2 / PROBLEMS_PER_SET;

/** Beat the clock: seconds per problem by level. */
export const SECONDS_BY_LEVEL = { 1: 20, 2: 20, 3: 30, 4: 30 };

export const MAX_DIGITS = 3;
export const CREDIT = { first: 1, second: 0.5, shown: 0 };
