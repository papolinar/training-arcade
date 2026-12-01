/**
 * Rhythm: listen to a 4/4 pattern (ta, ti-ti, shh, ta-a), then tap it back on
 * one big pad. Scored on timing; the feedback says whether he rushes or drags.
 * All sound is synthesized on the shared AudioContext.
 */
import { h } from '../../core/dom.js';
import { button } from '../../core/ui/button.js';
import { openModal } from '../../core/ui/modal.js';
import { BEATS_PER_BAR, LEVELS, TEMPO } from './content.js';
import { buildRounds, parsePattern } from './pattern.js';
import { judgeRound, summarizeTrend, windowsFor } from './timing.js';
import { buildTimeline, createScheduler, phaseAt } from './timeline.js';
import { createClock } from './clock.js';
import { createSounds } from './sounds.js';
import { renderBars } from './notation.js';
import { renderStrip } from './strip.js';
import { listenForTaps } from './input.js';
import { calibrationMessage, flash, mountCalibration } from './calibrate.js';
import { RHYTHM_ICON } from './icon.js';
import './style.css';

const START_DELAY_S = 0.4;
// The red tap line lights just before its note and stays lit briefly after.
const HIT_LEAD_S = 0.03;
const HIT_HOLD_S = 0.15;
const PHASE_LABELS = { before: 'Get ready…', count1: 'Get ready…', listen: 'Listen', count2: 'Your turn in…', play: 'Your turn!', after: 'Done!' };

let cleanup = null;

export default {
  id: 'rhythm',
  title: 'Rhythm',
  icon: RHYTHM_ICON,
  settings: [
    {
      key: 'level', type: 'select', label: 'Level', scope: 'game', content: true, default: 1,
      hint: '1: ta and shh. 2: adds ti-ti. 3: adds ta-a. 4: two bars.',
      options: LEVELS.map((n) => ({ value: n, label: String(n) })),
    },
    {
      key: 'tempo', type: 'range', label: 'Tempo', scope: 'game', default: TEMPO.default,
      min: TEMPO.min, max: TEMPO.max, step: 2, hint: 'Beats per minute, 50 to 120. 72 is a calm walk.',
    },
    {
      key: 'picky', type: 'select', label: 'Picky', scope: 'game', default: 'normal',
      hint: 'How close to the beat a tap must be.',
      options: [{ value: 'easy', label: 'Easy' }, { value: 'normal', label: 'Normal' }, { value: 'hard', label: 'Hard' }],
    },
    {
      key: 'calibrate', type: 'action', label: 'Tap timing', buttonLabel: 'Calibrate', scope: 'game',
      hint: 'Tap along to 8 clicks so scoring fits this device.',
      run: (services) => openCalibrationSheet(services),
    },
  ],

  newWorld(cfg, rng) {
    return { rounds: buildRounds(cfg, rng) };
  },

  mount(el, ctx) {
    cleanup = mountGame(el, ctx);
  },

  unmount() {
    cleanup?.();
    cleanup = null;
  },

  summarize(world) {
    return summarizeTrend(world.detail ?? []);
  },
};

/** Calibration first (once per device), then the round. */
function mountGame(el, ctx) {
  const clock = createClock(ctx.audio);
  const sounds = createSounds(ctx.audio, clock);
  const root = h('div', { class: 'rhythm', 'data-testid': 'rhythm' });
  el.append(root);
  preferPlaybackAudio();

  let dispose = null;
  if (ctx.calibration.get() == null) {
    dispose = mountCalibration(root, {
      clock,
      sounds,
      onDone: (ms) => { ctx.calibration.set(ms); startRound(); },
      onSkip: () => { ctx.calibration.set(0); startRound(); },
    });
  } else {
    startRound();
  }

  function startRound() {
    dispose?.();
    dispose = mountRound(root, ctx, { clock, sounds });
  }

  return () => {
    dispose?.();
    sounds.stopAll();
    el.replaceChildren();
  };
}

function mountRound(root, ctx, { clock, sounds }) {
  const { cfg } = ctx;
  const bars = parsePattern(ctx.round.pattern);
  const bpm = clampTempo(cfg.tempo);
  const windows = windowsFor(cfg.picky);
  const latency = (ctx.calibration.get() ?? 0) / 1000;

  const notation = renderBars(bars);
  const phaseLabel = h('p', { class: 'rhythm-phase', 'data-testid': 'rhythm-phase' }, PHASE_LABELS.before);
  const countLabel = h('span', { class: 'rhythm-count', 'data-testid': 'rhythm-count' });
  const pad = h('button', { type: 'button', class: 'rhythm-pad', 'data-testid': 'rhythm-pad', 'aria-label': 'Tap pad' },
    h('span', null, 'Tap!'));
  const stripHost = h('div', { class: 'rhythm-strip-host' });
  const view = h('div', { class: 'rhythm-round', 'data-phase': 'before' },
    h('div', { class: 'rhythm-head' },
      h('div', { class: 'rhythm-status' }, phaseLabel, countLabel),
      h('p', { class: 'rhythm-info' }, `Level ${ctx.round.level} · ${bpm} beats a minute`)),
    notation.el,
    stripHost,
    pad);
  root.append(view);

  let timeline = null;
  let scheduler = null;
  let frame = 0;
  let finished = false;
  const taps = [];

  const stopTaps = listenForTaps(pad, (timeStamp) => {
    if (!timeline) {
      clock.start().then(begin);
      return;
    }
    if (finished) return;
    const time = clock.fromEventTime(timeStamp) - latency;
    if (time < timeline.playStart - windows.ok || time > timeline.end + windows.ok) return;
    taps.push(time);
    flash(pad);
  });

  if (clock.ready()) begin();
  else pad.firstChild.textContent = 'Tap to start';

  function begin() {
    if (timeline) return;
    pad.firstChild.textContent = 'Tap!';
    timeline = buildTimeline({ bars, bpm, start: clock.now() + START_DELAY_S });
    view.dataset.onsets = timeline.onsets.join(',');
    view.dataset.playStart = String(timeline.playStart);
    view.dataset.end = String(timeline.end);
    scheduler = createScheduler({ events: timeline.events, clock, play: sounds.playEvent, onTick: checkEnd });
    scheduler.start();
    frame = requestAnimationFrame(draw);
  }

  function checkEnd(now) {
    if (!finished && now > timeline.end + windows.ok) finish();
  }

  // Visuals follow the heard time, so the playhead meets each note as it sounds.
  function draw() {
    const heard = clock.heardNow();
    const phase = phaseAt(timeline, heard);
    if (view.dataset.phase !== phase) {
      view.dataset.phase = phase;
      phaseLabel.textContent = PHASE_LABELS[phase];
    }
    const current = timeline.phases.find((p) => p.name === phase);
    const beatIndex = current ? Math.floor((heard - current.start) / timeline.beat) : -1;
    const counting = phase === 'count1' || phase === 'count2';
    countLabel.textContent = counting ? String(beatIndex + 1) : '';
    const showing = phase === 'listen' || phase === 'play';
    notation.cells.forEach((cell, i) => cell.classList.toggle('now', showing && i === beatIndex));
    const onsets = phase === 'listen' ? timeline.listenOnsets : timeline.onsets;
    notation.targets.forEach((line, i) => {
      line.classList.toggle('hit', showing && heard >= onsets[i] - HIT_LEAD_S && heard < onsets[i] + HIT_HOLD_S);
    });
    const barLength = timeline.beat * BEATS_PER_BAR;
    notation.heads.forEach((head, bar) => {
      const progress = showing ? (heard - current.start - bar * barLength) / barLength : -1;
      head.style.opacity = progress >= 0 && progress <= 1 ? '1' : '0';
      head.style.left = `${Math.min(1, Math.max(0, progress)) * 100}%`;
    });
    if (!finished) frame = requestAnimationFrame(draw);
  }

  function finish() {
    finished = true;
    scheduler.stop();
    cancelAnimationFrame(frame);
    view.dataset.phase = 'after';
    phaseLabel.textContent = PHASE_LABELS.after;
    countLabel.textContent = '';
    notation.cells.forEach((cell) => cell.classList.remove('now'));
    notation.targets.forEach((line) => line.classList.remove('hit'));
    notation.heads.forEach((head) => { head.style.opacity = '0'; });
    const { match, score, detail } = judgeRound(timeline.onsets, taps, windows);
    // The results card docks at the bottom, so the strip moves up to stay in view.
    notation.el.before(stripHost);
    stripHost.append(renderStrip(match, {
      from: timeline.playStart - timeline.beat / 4, to: timeline.end, origin: timeline.playStart, beat: timeline.beat,
    }));
    pad.hidden = true;
    ctx.finish(score, detail);
  }

  return () => {
    finished = true;
    scheduler?.stop();
    cancelAnimationFrame(frame);
    stopTaps();
    sounds.stopAll();
    view.remove();
  };
}

const clampTempo = (value) => {
  const n = Number(value);
  return Number.isFinite(n) ? Math.min(TEMPO.max, Math.max(TEMPO.min, Math.round(n))) : TEMPO.default;
};

/** iOS mutes Web Audio with the silent switch unless the page asks for playback audio. */
function preferPlaybackAudio() {
  try {
    if (navigator.audioSession) navigator.audioSession.type = 'playback';
  } catch {
    // Older Safari: no audioSession; the silent switch then mutes the game.
  }
}

/** Settings → Tap timing → Calibrate. */
function openCalibrationSheet({ audio, calibration }) {
  const clock = createClock(audio);
  const sounds = createSounds(audio, clock);
  preferPlaybackAudio();
  const body = h('div', { class: 'rhythm-calib-sheet' });
  const sheet = h('div', { class: 'sheet', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Tap timing', 'data-testid': 'calib-sheet' }, body);
  let dispose = null;
  const modal = openModal(sheet, { onClose: () => dispose?.() });
  dispose = mountCalibration(body, {
    clock,
    sounds,
    onSkip: () => modal.close(),
    onDone: (ms) => {
      const saved = calibration.set(ms);
      dispose();
      dispose = null;
      body.append(h('div', { class: 'rhythm-calib' },
        h('h2', null, 'Tap timing'),
        h('p', { class: 'calib-msg', 'data-testid': 'calib-msg' }, calibrationMessage(saved)),
        button({ label: 'Done', icon: 'check', testid: 'calib-close', onClick: () => modal.close() })));
    },
  });
}
