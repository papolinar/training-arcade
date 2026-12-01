/**
 * One shared AudioContext, resumed on the first tap (iOS needs a user gesture).
 * Sound effects are synthesized with oscillators; no sample files.
 */

/** Output gain from the Sound and Volume settings. */
export function gainFor({ sound, volume }) {
  if (!sound) return 0;
  const v = Number(volume);
  if (!Number.isFinite(v)) return 0;
  return Math.min(1, Math.max(0, v / 100)) * 0.6;
}

/** Notes per effect: [frequency Hz, start s, length s, waveform, peak level (default 0.8)]. */
export const SFX = {
  tap: [[660, 0, 0.05, 'triangle']],
  correct: [[660, 0, 0.09, 'triangle'], [990, 0.08, 0.14, 'triangle']],
  wrong: [[220, 0, 0.12, 'sine'], [196, 0.1, 0.16, 'sine']],
  rank: [[523, 0, 0.1, 'triangle'], [659, 0.09, 0.1, 'triangle'], [784, 0.18, 0.2, 'triangle']],
  rankS: [
    [523, 0, 0.08, 'triangle'], [659, 0.07, 0.08, 'triangle'], [784, 0.14, 0.08, 'triangle'],
    [1047, 0.21, 0.3, 'triangle'],
  ],
};

/** The notes for an effect: the theme's sound pack first, then the defaults. */
export function notesFor(name, pack) {
  return pack?.[name] ?? SFX[name];
}

/**
 * @param {() => {sound:boolean, volume:number}} getLevels
 */
export function createAudio(getLevels) {
  let ctx = null;
  let master = null;
  let pack = null;

  function ensureContext() {
    if (ctx) return ctx;
    const Ctor = globalThis.AudioContext ?? globalThis.webkitAudioContext;
    if (!Ctor) return null;
    ctx = new Ctor();
    master = ctx.createGain();
    master.connect(ctx.destination);
    return ctx;
  }

  /** Call from a user gesture. Safe to call many times. */
  function unlock() {
    const c = ensureContext();
    if (c && c.state !== 'running') c.resume().catch(() => {});
  }

  function play(name) {
    const notes = notesFor(name, pack);
    const gain = gainFor(getLevels());
    if (!notes || gain === 0) return;
    const c = ensureContext();
    if (!c || c.state !== 'running') return;
    master.gain.value = gain;
    const t0 = c.currentTime + 0.01;
    for (const [freq, start, length, type, level = 0.8] of notes) {
      const osc = c.createOscillator();
      const env = c.createGain();
      osc.type = type;
      osc.frequency.value = freq;
      env.gain.setValueAtTime(0.0001, t0 + start);
      env.gain.exponentialRampToValueAtTime(level, t0 + start + 0.01);
      env.gain.exponentialRampToValueAtTime(0.0001, t0 + start + length);
      osc.connect(env).connect(master);
      osc.start(t0 + start);
      osc.stop(t0 + start + length + 0.02);
    }
  }

  return {
    unlock,
    play,
    /** Sound pack of the current theme (null = defaults). */
    setPack(next) { pack = next ?? null; },
    /** The shared context (created on demand) for games that schedule audio. */
    get context() { return ensureContext(); },
    /** Master gain node at the current Sound/Volume level; games connect their sounds here. */
    get output() {
      if (!ensureContext()) return null;
      master.gain.value = gainFor(getLevels());
      return master;
    },
    /** True when Sound is on and Volume above zero. */
    get audible() { return gainFor(getLevels()) > 0; },
  };
}
