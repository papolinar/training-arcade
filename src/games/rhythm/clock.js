/**
 * The time source for Rhythm: the shared AudioContext clock, so taps, sounds
 * and the playhead agree. Tests may set `globalThis.__arcTestClock` (same shape,
 * plus `silent: true`) before boot to drive a round without real time.
 *
 * `now()` is the scheduling time; `heardNow()` is the audio time leaving the
 * speaker right now (later by the output latency), which visuals follow.
 *
 * @typedef {{now():number, heardNow():number, fromEventTime(timeStamp:number):number, ready():boolean,
 *            start():Promise<void>, silent?:boolean}} Clock
 */

/** @returns {Clock} */
export function createClock(audio) {
  const testClock = globalThis.__arcTestClock;
  if (testClock) return testClock;
  const context = audio?.context;
  return context ? audioClock(context, audio) : performanceClock();
}

/**
 * Maps an event's `timeStamp` (performance clock, ms) onto the audio clock (s).
 * `getOutputTimestamp` pairs the two clocks at the moment audio leaves the
 * speaker, which also folds in the output latency.
 * @param {number} timeStamp
 * @param {{currentTime:number, getOutputTimestamp?:() => {contextTime?:number, performanceTime?:number}}} context
 * @param {number} perfNow performance.now() in ms
 */
export function eventToAudioTime(timeStamp, context, perfNow) {
  const stamp = context.getOutputTimestamp?.();
  if (stamp && stamp.performanceTime > 0 && Number.isFinite(stamp.contextTime)) {
    return stamp.contextTime + (timeStamp - stamp.performanceTime) / 1000;
  }
  return context.currentTime - (perfNow - timeStamp) / 1000;
}

/**
 * Audio time being heard at `perfNow`. Without an output timestamp, falls back
 * to currentTime minus the latencies the context reports.
 * @param {{currentTime:number, outputLatency?:number, baseLatency?:number,
 *          getOutputTimestamp?:() => {contextTime?:number, performanceTime?:number}}} context
 * @param {number} perfNow performance.now() in ms
 */
export function heardTime(context, perfNow) {
  const stamp = context.getOutputTimestamp?.();
  if (stamp && stamp.performanceTime > 0 && Number.isFinite(stamp.contextTime)) {
    return stamp.contextTime + (perfNow - stamp.performanceTime) / 1000;
  }
  return context.currentTime - (context.outputLatency ?? 0) - (context.baseLatency ?? 0);
}

function audioClock(context, audio) {
  return {
    now: () => context.currentTime,
    heardNow: () => heardTime(context, performance.now()),
    fromEventTime: (timeStamp) => eventToAudioTime(timeStamp, context, performance.now()),
    ready: () => context.state === 'running',
    async start() {
      audio.unlock();
      await context.resume().catch(() => {});
    },
  };
}

function performanceClock() {
  return {
    now: () => performance.now() / 1000,
    heardNow: () => performance.now() / 1000,
    fromEventTime: (timeStamp) => timeStamp / 1000,
    ready: () => true,
    start: () => Promise.resolve(),
    silent: true,
  };
}
