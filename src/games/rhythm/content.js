/**
 * Rhythm content and tuning. Patterns use the school syllables:
 * ta = quarter note, ti-ti = two eighths, shh = quarter rest, ta-a = half note.
 * Bars are separated by " | ". Every bar adds up to 4 beats.
 */

export const LEVELS = [1, 2, 3, 4];

/** Level 1: ta + shh. Every one-bar pattern that has at least one note (there are 15). */
const LEVEL_1 = [
  'ta ta ta ta', 'ta ta ta shh', 'ta ta shh ta', 'ta shh ta ta', 'shh ta ta ta',
  'ta ta shh shh', 'ta shh ta shh', 'ta shh shh ta', 'shh ta ta shh', 'shh ta shh ta',
  'shh shh ta ta', 'ta shh shh shh', 'shh ta shh shh', 'shh shh ta shh', 'shh shh shh ta',
];

/** Level 2: adds ti-ti. */
const LEVEL_2 = [
  'ti-ti ta ta ta', 'ta ti-ti ta ta', 'ta ta ti-ti ta', 'ta ta ta ti-ti', 'ti-ti ti-ti ta ta',
  'ta ta ti-ti ti-ti', 'ti-ti ta ti-ti ta', 'ta ti-ti ta ti-ti', 'ti-ti ti-ti ti-ti ta', 'ta ti-ti ti-ti ti-ti',
  'ti-ti ti-ti ti-ti ti-ti', 'ti-ti ta ta shh', 'ta ti-ti ta shh', 'ta ta ti-ti shh', 'ti-ti ti-ti ta shh',
  'ta shh ti-ti ta', 'ti-ti shh ta ta', 'ta ti-ti shh ta', 'shh ti-ti ta ta', 'ti-ti shh ti-ti shh',
  'ta shh ti-ti shh', 'ti-ti ta shh ta', 'ti-ti ti-ti shh ta', 'ta ti-ti ti-ti shh', 'shh ta ti-ti ta',
  'ti-ti ta ti-ti shh', 'ta shh ta ti-ti', 'shh ti-ti shh ti-ti', 'ti-ti shh ta ti-ti', 'ta ta shh ti-ti',
];

/** Level 3: adds ta-a. All 28 one-bar patterns with at least one ta-a. */
const LEVEL_3 = [
  'ta-a ta ta', 'ta ta ta-a', 'ta ta-a ta', 'ta-a ta-a', 'ta-a ti-ti ta',
  'ta ti-ti ta-a', 'ti-ti ta ta-a', 'ta-a ta ti-ti', 'ti-ti ti-ti ta-a', 'ta-a ti-ti ti-ti',
  'ti-ti ta-a ta', 'ta ta-a ti-ti', 'ti-ti ta-a ti-ti', 'ta-a ta shh', 'ta-a shh ta',
  'shh ta ta-a', 'ta shh ta-a', 'ta-a shh ti-ti', 'ti-ti shh ta-a', 'shh ti-ti ta-a',
  'ta-a ti-ti shh', 'ta ta-a shh', 'shh ta-a ta', 'ti-ti ta-a shh', 'shh ta-a ti-ti',
  'ta-a shh shh', 'shh shh ta-a', 'shh ta-a shh',
];

/** Level 4: two bars mixing everything. */
const LEVEL_4 = [
  'ta ta ti-ti ta | ta-a ta-a', 'ti-ti ti-ti ta ta | ta shh ta shh', 'ta-a ta ta | ti-ti ti-ti ta-a',
  'ta ti-ti ta ti-ti | ta-a shh ta', 'shh ta ta ta | ta ta ta-a', 'ti-ti ta ti-ti ta | ta-a ta-a',
  'ta ta ta-a | ti-ti ti-ti ta shh', 'ta shh ta shh | ti-ti ti-ti ti-ti ta', 'ta-a ti-ti ta | ta ti-ti ta-a',
  'ti-ti ta ta shh | ti-ti ta ta shh', 'ta ta shh ta | ta ta shh ta', 'ta-a ta-a | ta ta ti-ti ta',
  'ta ti-ti ti-ti ta | shh ta ta-a', 'ti-ti shh ti-ti shh | ta ta ta-a', 'ta ta ti-ti ti-ti | ta-a shh shh',
  'shh ti-ti ta ta | shh ti-ti ta-a', 'ta-a shh ta | ta-a shh ta', 'ta ta-a ta | ti-ti ta-a ta',
  'ti-ti ti-ti ta-a | ta ta ta ta', 'ta shh ti-ti ta | ta shh ta-a', 'ta ta ta ti-ti | ta ta ta-a',
  'ti-ti ta-a ti-ti | ta ta ta shh', 'ta-a ta ti-ti | ta-a ta ti-ti', 'shh ta shh ta | ti-ti ti-ti ta-a',
  'ta ti-ti ta shh | ta ti-ti ta shh', 'ti-ti ti-ti ti-ti ti-ti | ta-a ta-a', 'ta ta ta ta | ti-ti ta ta-a',
  'ta-a ti-ti ti-ti | ta shh ta shh', 'ta shh shh ta | ta-a ta ta', 'ti-ti ta ta ti-ti | ta ta-a ta',
];

export const PATTERNS = { 1: LEVEL_1, 2: LEVEL_2, 3: LEVEL_3, 4: LEVEL_4 };

/** Rounds (patterns) per World by session length. */
export const ROUNDS_BY_LENGTH = { quick: 6, standard: 10, long: 16 };

/** Note values: beats taken and onsets (in beats from the note's start). */
export const NOTES = {
  ta: { beats: 1, onsets: [0], syllables: ['ta'] },
  'ti-ti': { beats: 1, onsets: [0, 0.5], syllables: ['ti-ti'] },
  shh: { beats: 1, onsets: [], syllables: ['shh'] },
  'ta-a': { beats: 2, onsets: [0], syllables: ['ta', 'a'] },
};

export const BEATS_PER_BAR = 4;

export const TEMPO = { min: 50, max: 120, default: 72 };

/** Timing windows in ms (|tap − note| at most this) and the credit each earns. */
export const WINDOWS_MS = { perfect: 40, good: 80, ok: 130 };
export const CREDIT = { perfect: 1, good: 0.8, ok: 0.5, miss: 0 };
export const PICKY_SCALE = { easy: 1.3, normal: 1, hard: 0.75 };
export const EXTRA_TAP_PENALTY = 5;

/** Rushing/dragging: mean offset beyond this, with at least this share of taps leaning the same way. */
export const LEAN_MS = 25;
export const LEAN_SHARE = 0.6;

/** Calibration: 8 clicks at this tempo; a tap belongs to a click within half the gap. */
export const CALIBRATION = { clicks: 8, bpm: 80, minTaps: 5 };
