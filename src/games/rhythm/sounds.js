/**
 * Synthesized Rhythm sounds (no sample files): metronome click, louder
 * count-in click, and a woodblock for the pattern. All go through the core
 * master gain, so Sound and Volume apply.
 */

const VOICES = {
  // [frequency Hz, peak gain, decay s, waveform]
  tick: [[1600, 0.12, 0.03, 'square']],
  tickAccent: [[2000, 0.18, 0.04, 'square']],
  count: [[1500, 0.45, 0.05, 'square']],
  countAccent: [[1900, 0.6, 0.06, 'square']],
  // Two inharmonic partials with a fast decay read as a hollow wooden knock.
  wood: [[820, 0.9, 0.09, 'sine'], [1310, 0.45, 0.05, 'sine'], [2650, 0.15, 0.02, 'triangle']],
};

export function voiceFor(event) {
  if (event.kind === 'wood') return 'wood';
  return event.kind + (event.accent ? 'Accent' : '');
}

/**
 * @param {{context:AudioContext|null, output:AudioNode|null, audible:boolean}} audio
 * @param {{silent?:boolean}} clock
 */
export function createSounds(audio, clock) {
  const live = new Set();
  const enabled = () => !clock.silent && audio?.audible && audio.context?.state === 'running';

  function play(name, time) {
    if (!enabled()) return;
    const context = audio.context;
    const output = audio.output;
    for (const [freq, peak, decay, type] of VOICES[name]) {
      const osc = context.createOscillator();
      const env = context.createGain();
      osc.type = type;
      osc.frequency.value = freq;
      env.gain.setValueAtTime(0.0001, time);
      env.gain.exponentialRampToValueAtTime(peak, time + 0.003);
      env.gain.exponentialRampToValueAtTime(0.0001, time + decay);
      osc.connect(env).connect(output);
      osc.start(time);
      osc.stop(time + decay + 0.02);
      live.add(osc);
      osc.onended = () => { live.delete(osc); env.disconnect(); };
    }
  }

  return {
    play,
    playEvent: (event) => play(voiceFor(event), event.time),
    /** Silences everything still scheduled (on unmount). */
    stopAll() {
      for (const osc of live) {
        try {
          osc.stop();
        } catch {
          // Already stopped; nothing to do.
        }
      }
      live.clear();
    },
  };
}
