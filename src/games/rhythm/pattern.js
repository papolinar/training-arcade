/**
 * Patterns as data: parsing, onsets, and building a World's rounds.
 * Round spec: { pattern: 'ta ti-ti shh ta', level }.
 */
import { BEATS_PER_BAR, NOTES, PATTERNS, ROUNDS_BY_LENGTH } from './content.js';

/**
 * 'ta ta | ta-a' → [[{name, beat}], ...] with each note's start beat inside its bar.
 * @param {string} pattern
 */
export function parsePattern(pattern) {
  return pattern.split('|').map((barText, barIndex) => {
    let beat = 0;
    const notes = barText.trim().split(/\s+/).map((name) => {
      const note = NOTES[name];
      if (!note) throw new Error(`Unknown note "${name}" in "${pattern}"`);
      const placed = { name, beat };
      beat += note.beats;
      return placed;
    });
    if (beat !== BEATS_PER_BAR) throw new Error(`Bar ${barIndex + 1} of "${pattern}" has ${beat} beats`);
    return notes;
  });
}

/** Onsets in beats from the pattern's start (bar 2 starts at beat 4). */
export function onsetBeats(bars) {
  return bars.flatMap((notes, barIndex) => notes.flatMap(({ name, beat }) =>
    NOTES[name].onsets.map((offset) => barIndex * BEATS_PER_BAR + beat + offset)));
}

/**
 * Picks the World's patterns with the seeded RNG: no repeats until the level's list is used up.
 * @param {{length?:string, level?:number}} cfg
 * @param {ReturnType<import('../../core/rng.js').createRng>} rng
 */
export function buildRounds(cfg, rng) {
  const level = PATTERNS[cfg.level] ? Number(cfg.level) : 1;
  const count = ROUNDS_BY_LENGTH[cfg.length] ?? ROUNDS_BY_LENGTH.standard;
  const rounds = [];
  let deck = [];
  while (rounds.length < count) {
    if (!deck.length) deck = rng.shuffle(PATTERNS[level]);
    rounds.push({ pattern: deck.shift(), level });
  }
  return rounds;
}
