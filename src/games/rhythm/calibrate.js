/**
 * "Tap along to 8 clicks": measures how late (or early) taps land on this
 * device and reports the median offset in ms.
 */
import { h } from '../../core/dom.js';
import { button } from '../../core/ui/button.js';
import { CALIBRATION } from './content.js';
import { calibrationOffset } from './timing.js';
import { buildCalibrationTimeline, createScheduler } from './timeline.js';
import { listenForTaps } from './input.js';

const LEAD_IN_S = 0.5;
const TAIL_S = 0.6;

/** Human summary of a calibration result. */
export function calibrationMessage(ms) {
  const rounded = Math.round(Math.abs(ms) / 10) * 10;
  if (rounded === 0) return 'All set! Your taps land right on time.';
  return `All set! Your taps land about ${rounded} ms ${ms > 0 ? 'late' : 'early'}. Scoring will allow for that.`;
}

/**
 * @param {HTMLElement} host
 * @param {{clock:import('./clock.js').Clock, sounds:ReturnType<import('./sounds.js').createSounds>,
 *          onDone:(ms:number)=>void, onSkip:()=>void}} opts
 * @returns {() => void} dispose
 */
export function mountCalibration(host, { clock, sounds, onDone, onSkip }) {
  const dots = Array.from({ length: CALIBRATION.clicks }, () => h('i', { class: 'calib-dot' }));
  const message = h('p', { class: 'calib-msg', 'data-testid': 'calib-msg' }, 'Count in 1, 2, 3, 4, then tap the big pad with each click.');
  const count = h('p', { class: 'rhythm-count calib-count', 'data-testid': 'calib-count', 'aria-live': 'polite' });
  const pad = h('button', { type: 'button', class: 'rhythm-pad', 'data-testid': 'calib-pad', 'aria-label': 'Tap pad' }, h('span', null, 'Tap!'));
  const startButton = button({ label: 'Start', icon: 'play', testid: 'calib-start', onClick: () => start() });
  const skipButton = button({ label: 'Skip', variant: 'secondary', testid: 'calib-skip', onClick: () => onSkip() });
  const root = h('div', { class: 'rhythm-calib', 'data-testid': 'rhythm-calib', 'data-state': 'idle' },
    h('h2', null, 'Tap along to 8 clicks'),
    message,
    count,
    h('div', { class: 'calib-dots', 'aria-hidden': 'true' }, dots),
    pad,
    h('div', { class: 'calib-actions' }, skipButton, startButton));
  host.append(root);

  let scheduler = null;
  let counts = [];
  let clicks = [];
  let taps = [];
  const stopTaps = listenForTaps(pad, (timeStamp) => {
    if (root.dataset.state !== 'running') return;
    taps.push(clock.fromEventTime(timeStamp));
    flash(pad);
  });

  async function start() {
    if (!clock.ready()) await clock.start();
    const timeline = buildCalibrationTimeline({ start: clock.now() + LEAD_IN_S, bpm: CALIBRATION.bpm, clicks: CALIBRATION.clicks });
    counts = timeline.counts;
    clicks = timeline.clicks;
    taps = [];
    root.dataset.countStart = String(counts[0]);
    root.dataset.clicks = clicks.join(',');
    root.dataset.state = 'running';
    dots.forEach((d) => d.classList.remove('on'));
    message.textContent = 'Get ready…';
    count.textContent = '';
    startButton.hidden = true;
    skipButton.hidden = true;
    scheduler = createScheduler({ events: timeline.events, clock, play: sounds.playEvent, onTick: (now) => tick(now) });
    scheduler.start();
  }

  function tick(now) {
    showProgress(clock.heardNow());
    if (now < clicks[clicks.length - 1] + TAIL_S) return;
    scheduler.stop();
    count.textContent = '';
    const ms = calibrationOffset(clicks, taps);
    if (ms == null) {
      root.dataset.state = 'idle';
      message.textContent = "Let's try again. Tap once with every click.";
      startButton.hidden = false;
      skipButton.hidden = false;
      return;
    }
    root.dataset.state = 'done';
    onDone(ms);
  }

  /** Countdown number during the count-in, then "Tap!" and the dots, by heard time. */
  function showProgress(heard) {
    const counted = counts.filter((time) => heard >= time).length;
    const counting = counted > 0 && heard < clicks[0];
    count.textContent = counting ? String(counted) : '';
    if (heard >= clicks[0]) message.textContent = 'Tap with each click!';
    clicks.forEach((time, i) => dots[i].classList.toggle('on', heard >= time));
  }

  return () => {
    scheduler?.stop();
    stopTaps();
    sounds.stopAll();
    root.remove();
  };
}

/** Brief visual pulse on the pad. */
export function flash(pad) {
  pad.classList.remove('hit');
  // Reading layout restarts the CSS animation on every tap.
  void pad.offsetWidth;
  pad.classList.add('hit');
}
