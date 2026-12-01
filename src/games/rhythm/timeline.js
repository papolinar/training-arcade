/**
 * A round's timeline on the audio clock: count-in, Listen, count-in, Your turn.
 * Plus a look-ahead scheduler that hands sound events to the audio graph a
 * little before they are due (timers in the browser are not exact; the audio
 * clock is).
 */
import { BEATS_PER_BAR } from './content.js';
import { onsetBeats } from './pattern.js';

export const PHASES = ['count1', 'listen', 'count2', 'play'];

/**
 * @param {{bars: any[][], bpm:number, start:number}} opts start = audio time of the first count-in click
 * @returns {{beat:number, bars:number, phases:{name:string,start:number,end:number}[],
 *   events:{time:number, kind:'count'|'tick'|'wood', accent:boolean}[],
 *   listenOnsets:number[], onsets:number[], playStart:number, end:number}}
 */
export function buildTimeline({ bars, bpm, start }) {
  const beat = 60 / bpm;
  const barLength = beat * BEATS_PER_BAR;
  const patternLength = barLength * bars.length;
  const phases = [];
  let t = start;
  for (const [name, length] of [['count1', barLength], ['listen', patternLength], ['count2', barLength], ['play', patternLength]]) {
    phases.push({ name, start: t, end: t + length });
    t += length;
  }
  const beats = onsetBeats(bars);
  const at = (phase) => beats.map((b) => phase.start + b * beat);
  const listenOnsets = at(phases[1]);
  const onsets = at(phases[3]);

  const events = [];
  for (const phase of phases) {
    const counting = phase.name.startsWith('count');
    for (let time = phase.start, i = 0; time < phase.end - 1e-9; time += beat, i++) {
      events.push({ time, kind: counting ? 'count' : 'tick', accent: i % BEATS_PER_BAR === 0 });
    }
  }
  for (const time of listenOnsets) events.push({ time, kind: 'wood', accent: false });
  events.sort((a, b) => a.time - b.time);

  return { beat, bars: bars.length, phases, events, listenOnsets, onsets, playStart: phases[3].start, end: t };
}

/**
 * Calibration: a 4-beat count-in (as in the lessons), then the clicks to tap along to.
 * @param {{start:number, bpm:number, clicks:number}} opts start = audio time of count-in beat 1
 */
export function buildCalibrationTimeline({ start, bpm, clicks }) {
  const beat = 60 / bpm;
  const counts = Array.from({ length: BEATS_PER_BAR }, (_, i) => start + i * beat);
  const clickTimes = Array.from({ length: clicks }, (_, i) => start + (BEATS_PER_BAR + i) * beat);
  const events = [
    ...counts.map((time, i) => ({ time, kind: 'count', accent: i === 0 })),
    ...clickTimes.map((time) => ({ time, kind: 'wood', accent: false })),
  ];
  return { beat, counts, clicks: clickTimes, events };
}

/** Phase at time `now`, or 'before' / 'after'. */
export function phaseAt(timeline, now) {
  if (now < timeline.phases[0].start) return 'before';
  const phase = timeline.phases.find((p) => now < p.end);
  return phase ? phase.name : 'after';
}

/** Events with from ≤ time < to. */
export function dueEvents(events, from, to) {
  return events.filter((e) => e.time >= from && e.time < to);
}

export const LOOKAHEAD_S = 0.15;
export const TICK_MS = 25;

/**
 * Calls `play(event)` for each event shortly before it is due. `onTick(now)` runs on every tick.
 * @param {{events:any[], clock:{now():number}, play:(e:any)=>void, onTick?:(now:number)=>void,
 *          setTimer?:typeof setInterval, clearTimer?:typeof clearInterval}} opts
 */
export function createScheduler({ events, clock, play, onTick, setTimer = setInterval, clearTimer = clearInterval }) {
  let scheduledUntil = -Infinity;
  let timer = null;
  function tick() {
    const now = clock.now();
    const until = now + LOOKAHEAD_S;
    // Events already in the past (e.g. after a stall) are skipped rather than played late.
    for (const e of dueEvents(events, Math.max(scheduledUntil, now), until)) play(e);
    scheduledUntil = until;
    onTick?.(now);
  }
  return {
    tick,
    start() {
      if (timer == null) {
        tick();
        timer = setTimer(tick, TICK_MS);
      }
    },
    stop() {
      if (timer != null) clearTimer(timer);
      timer = null;
    },
  };
}
