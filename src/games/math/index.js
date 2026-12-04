/**
 * Math: sets of 5 problems on a big number pad. Level 1–4 follows the BC Grade 2
 * curriculum; × and ÷ are optional and always come with a picture. Hints are free.
 * Right first try = 1, second try = ½, else 0.
 */
import { h } from '../../core/dom.js';
import { button } from '../../core/ui/button.js';
import { DEFAULT_LEVEL, LEVELS, MAX_DIGITS, OPERATIONS, PROBLEMS_PER_SET, SECONDS_BY_LEVEL } from './content.js';
import { answerOf, buildRounds, sentenceOf } from './problems.js';
import { createTries, feedbackLine, setScore, summarize } from './scoring.js';
import { hintKind, hintPicture, problemPicture } from './pictures.js';
import { createPad } from './pad.js';
import { createCountdown } from './countdown.js';
import { MATH_ICON } from './icon.js';
import './style.css';

const RIGHT_PAUSE_MS = 900;
const TICK_MS = 100;

let cleanup = null;

export default {
  id: 'math',
  title: 'Math',
  icon: MATH_ICON,
  settings: [
    {
      key: 'level', type: 'select', label: 'Level', scope: 'game', content: true, default: DEFAULT_LEVEL,
      hint: '1: facts to 10. 2: facts to 20. 3: to 100, no regrouping. 4: to 100 with regrouping, missing numbers.',
      options: LEVELS.map((n) => ({ value: n, label: String(n) })),
    },
    ...OPERATIONS.map((op) => ({
      key: `op_${op.id}`, type: 'toggle', label: op.label, scope: 'game', content: true, default: op.default,
    })),
    {
      key: 'clock', type: 'toggle', label: 'Beat the clock', scope: 'game', default: false,
      hint: 'A timer bar for each problem. Running out counts as a wrong try.',
    },
  ],

  newWorld(cfg, rng) {
    return { rounds: buildRounds(cfg, rng) };
  },

  mount(el, ctx) {
    cleanup = mountSet(el, ctx);
  },

  unmount() {
    cleanup?.();
    cleanup = null;
  },

  summarize(world) {
    return summarize(world.detail ?? []);
  },
};

/** One set of 5 problems, then ctx.finish. */
function mountSet(el, ctx) {
  const { problems, level } = ctx.round;
  const outcomes = [];
  let hints = 0;
  let index = 0;
  let entry = '';
  let tries = null;
  let state = 'open'; // open | right | shown
  let pauseTimer = 0;

  const pips = problems.map(() => h('span', { class: 'math-pip' }));
  const progressLabel = h('p', { class: 'math-progress', 'data-testid': 'math-progress' });
  const sentence = h('p', { class: 'math-sentence', 'data-testid': 'math-sentence' });
  const message = h('p', { class: 'math-message', 'data-testid': 'math-message', 'aria-live': 'polite' });
  const picture = h('div', { class: 'math-picture', 'data-testid': 'math-picture' });
  const hintButton = button({ label: 'Hint', icon: 'hint', variant: 'secondary small', testid: 'math-hint', onClick: showHint });
  const nextButton = button({ label: 'Next', icon: 'next', testid: 'math-next', onClick: next });
  const timerFill = h('span', { class: 'math-timer-fill' });
  const timerBar = h('div', { class: 'math-timer', 'data-testid': 'math-timer', role: 'progressbar', 'aria-label': 'Time left' }, timerFill);
  let answerBox = null;

  const pad = createPad({ onDigit: typeDigit, onBack: backspace, onOk: () => (state === 'shown' ? next() : check()) });
  const countdown = ctx.cfg.clock ? createCountdown(SECONDS_BY_LEVEL[level] ?? SECONDS_BY_LEVEL[DEFAULT_LEVEL], () => performance.now()) : null;
  const ticker = countdown ? setInterval(tick, TICK_MS) : 0;

  const card = h('div', { class: 'math-card' },
    h('div', { class: 'math-head' }, progressLabel, h('div', { class: 'math-pips', 'data-testid': 'math-pips' }, pips)),
    countdown ? timerBar : null,
    sentence, message,
    h('div', { class: 'math-actions' }, hintButton, nextButton),
    picture);
  const root = h('div', { class: 'math', 'data-testid': 'math' }, card, pad.el);
  el.append(root);
  showProblem();

  function current() { return problems[index]; }

  function showProblem() {
    const p = current();
    entry = '';
    state = 'open';
    tries = createTries(answerOf(p));
    progressLabel.textContent = `Problem ${index + 1} of ${PROBLEMS_PER_SET}`;
    root.dataset.op = p.op;
    root.dataset.state = state;
    message.textContent = '';
    renderSentence(p);
    setPicture(problemPicture(p));
    hintButton.hidden = false;
    hintButton.disabled = false;
    hintButton.dataset.kind = hintKind(p);
    nextButton.hidden = true;
    pad.setLocked(false);
    countdown?.restart();
    tick();
  }

  function renderSentence(p) {
    answerBox = h('span', { class: 'math-answer', 'data-testid': 'math-answer' });
    sentence.replaceChildren(...sentenceOf(p).map((part) =>
      part === null ? answerBox : h('span', { class: typeof part === 'number' ? 'math-num' : 'math-sign' }, String(part))));
    sentence.setAttribute('aria-label', sentenceOf(p).map((part) => (part === null ? 'what number' : part)).join(' '));
    renderEntry();
  }

  function renderEntry() {
    answerBox.textContent = entry || '?';
    answerBox.classList.toggle('empty', !entry);
  }

  function setPicture(svgMarkup) {
    picture.replaceChildren();
    if (svgMarkup) picture.insertAdjacentHTML('afterbegin', svgMarkup);
    picture.hidden = !svgMarkup;
  }

  function typeDigit(d) {
    if (state !== 'open' || entry.length >= MAX_DIGITS) return;
    entry = entry === '0' ? d : entry + d;
    message.textContent = '';
    renderEntry();
    ctx.audio.play('tap');
  }

  function backspace() {
    if (state !== 'open') return;
    entry = entry.slice(0, -1);
    renderEntry();
  }

  function check() {
    if (state !== 'open' || !entry) return;
    judge(Number(entry));
  }

  /** `value` null = time ran out. */
  function judge(value) {
    const result = tries.submit(value);
    if (result === 'right') return onRight();
    if (result === 'shown') return onShown(value === null);
    ctx.audio.play('wrong');
    message.textContent = value === null ? "Time's up! Try again." : 'Not quite. Try again!';
    shake();
    entry = '';
    renderEntry();
    countdown?.restart();
  }

  function onRight() {
    state = 'right';
    root.dataset.state = state;
    countdown?.pause();
    pad.setLocked(true);
    hintButton.disabled = true;
    message.textContent = tries.outcome === 'first' ? 'Yes! Right on the first try!' : 'Yes! You got it!';
    ctx.audio.play('correct');
    pauseTimer = setTimeout(next, RIGHT_PAUSE_MS);
  }

  function onShown(timedOut) {
    const p = current();
    state = 'shown';
    root.dataset.state = state;
    countdown?.pause();
    ctx.audio.play('wrong');
    entry = String(answerOf(p));
    renderEntry();
    message.textContent = `${timedOut ? "Time's up. " : ''}The answer is ${answerOf(p)}. Look at the picture.`;
    setPicture(hintPicture(p));
    hintButton.hidden = true;
    nextButton.hidden = false;
    pad.setLocked(true);
    nextButton.focus({ preventScroll: true });
  }

  function showHint() {
    if (state !== 'open') return;
    hints++;
    setPicture(hintPicture(current()));
    hintButton.disabled = true;
    ctx.audio.play('tap');
  }

  function next() {
    if (state === 'open') return;
    clearTimeout(pauseTimer);
    const outcome = tries.outcome;
    outcomes.push(outcome);
    pips[index].dataset.outcome = outcome;
    index++;
    if (index < problems.length) {
      showProblem();
      return;
    }
    stop();
    ctx.finish(setScore(outcomes), { feedback: feedbackLine(outcomes), outcomes, hints });
  }

  function tick() {
    if (!countdown) return;
    timerFill.style.transform = `scaleX(${countdown.fraction()})`;
    timerBar.classList.toggle('low', countdown.fraction() < 0.25);
    if (state === 'open' && countdown.running && countdown.expired()) {
      countdown.pause();
      judge(null);
    }
  }

  function shake() {
    answerBox.classList.remove('shake');
    void answerBox.offsetWidth; // restart the CSS animation
    answerBox.classList.add('shake');
  }

  function stop() {
    clearInterval(ticker);
    clearTimeout(pauseTimer);
    pad.setLocked(true);
    pad.dispose();
  }

  return () => {
    stop();
    el.replaceChildren();
  };
}
