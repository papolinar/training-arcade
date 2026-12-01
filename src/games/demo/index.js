/**
 * Demo: a stub game that proves the module contract.
 * Tap every star; each tap that misses a star costs 10 points.
 * A row of test buttons finishes the round with a fixed score (used by e2e tests).
 */
import { h } from '../../core/dom.js';
import { ROUNDS_BY_LENGTH, TARGETS_BY_LEVEL, STAR_PATH } from './content.js';
import './style.css';

const GRID = 4;
const starSvg = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${STAR_PATH}"/></svg>`;

let cleanup = null;

export default {
  id: 'demo',
  title: 'Demo',
  icon: starSvg,
  settings: [
    {
      key: 'level', type: 'select', label: 'Level', scope: 'game', content: true, default: 1,
      options: [{ value: 1, label: '1' }, { value: 2, label: '2' }, { value: 3, label: '3' }],
    },
  ],

  newWorld(cfg, rng) {
    const rounds = ROUNDS_BY_LENGTH[cfg.length] ?? ROUNDS_BY_LENGTH.standard;
    const targets = TARGETS_BY_LEVEL[cfg.level] ?? TARGETS_BY_LEVEL[1];
    const cells = Array.from({ length: GRID * GRID }, (_, i) => i);
    return {
      rounds: Array.from({ length: rounds }, (_, n) => ({
        n: n + 1,
        targets: rng.shuffle(cells).slice(0, targets).map((cell) => ({
          x: ((cell % GRID) + 0.5) / GRID,
          y: (Math.floor(cell / GRID) + 0.5) / GRID,
        })),
      })),
    };
  },

  mount(el, ctx) {
    let misses = 0;
    let left = ctx.round.targets.length;
    let finished = false;

    const finish = (score, feedback) => {
      if (finished) return;
      finished = true;
      ctx.finish(score, { feedback });
    };

    const field = h('div', {
      class: 'demo-field',
      'data-testid': 'demo-field',
      onpointerdown: (e) => {
        if (e.target === field && !finished) {
          misses++;
          ctx.audio.play('wrong');
        }
      },
    });
    for (const [i, t] of ctx.round.targets.entries()) {
      const star = h('button', {
        class: 'demo-star',
        'aria-label': `Star ${i + 1}`,
        'data-testid': 'demo-star',
        style: { left: `${t.x * 100}%`, top: `${t.y * 100}%` },
        svg: starSvg,
        onclick: () => {
          star.disabled = true;
          star.classList.add('popped');
          ctx.audio.play('correct');
          if (--left === 0) {
            finish(100 - misses * 10, misses ? `${misses} missed ${misses === 1 ? 'tap' : 'taps'}` : 'No missed taps!');
          }
        },
      });
      field.append(star);
    }

    const testRow = h('div', { class: 'demo-test', 'aria-label': 'Test scores' },
      h('span', null, 'Test:'),
      [100, 80, 50, 0].map((score) =>
        h('button', { class: 'btn small secondary', 'data-testid': `demo-score-${score}`, onclick: () => finish(score, `Test score ${score}`) }, String(score))),
    );

    el.append(h('div', { class: 'demo' }, h('p', { class: 'demo-prompt' }, 'Tap all the stars!'), field, testRow));
    cleanup = () => el.replaceChildren();
  },

  unmount() {
    cleanup?.();
    cleanup = null;
  },

  summarize(world) {
    return `${world.rounds[0].targets.length} stars per round`;
  },
};
