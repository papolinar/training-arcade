/**
 * Platformer's floating blocks as tappable decoration. They sit behind every
 * screen (z-index -1, pointer-events none) and react only to taps that land on
 * bare page background, so they can never take a tap from a button, card, or
 * practice area. Taps are watched passively: nothing is prevented or stopped.
 */
import { h } from '../core/dom.js';
import { createCoinCounter } from './coin-counter.js';

export const BLOCK_SIZE = 64;
const PERIOD = 720;
const OFFSET = 60;
const PATTERN = [[40, 'brick'], [104, 'star'], [168, 'brick'], [500, 'star']];
const BUMP_MS = 300;
const COIN_MS = 1000;
const SPARKLES = 4;

/**
 * Where blocks go across a page `width` px wide: the repeating row, keeping only
 * blocks that fit entirely, so nothing spills sideways and scrolls the page.
 * @returns {{x:number, kind:'brick'|'star'}[]}
 */
export function blockLayout(width) {
  const blocks = [];
  for (let start = OFFSET; start < width; start += PERIOD) {
    for (const [dx, kind] of PATTERN) {
      const x = start + dx;
      if (x + BLOCK_SIZE <= width) blocks.push({ x, kind });
    }
  }
  return blocks;
}

/**
 * True when a tap on `target` lands on bare background: the page, the app root,
 * or a non-round screen itself (not any control or game area inside it).
 */
export function isBackground(target) {
  if (!(target instanceof Element)) return false;
  if (target === document.documentElement || target === document.body || target.id === 'app' || target.id === 'stage') return true;
  return target.classList.contains('screen') && !target.classList.contains('round');
}

/**
 * @param {HTMLElement} layer
 * @param {{images:{brick:string, star:string, coin:string}, play:(name:string) => void, random?:() => number}} env
 * @returns {() => void} unmount
 */
export function mountBlocks(layer, { images, play, random = Math.random }) {
  const counter = createCoinCounter(random);
  const timers = new Set();
  const later = (fn, ms) => {
    const id = setTimeout(() => { timers.delete(id); fn(); }, ms);
    timers.add(id);
  };

  function build() {
    layer.replaceChildren(...blockLayout(layer.clientWidth).map(({ x, kind }) => h('i', {
      class: `decor-block ${kind}`,
      'data-kind': kind,
      style: { left: `${x}px`, backgroundImage: images[kind] },
    })));
  }

  function bump(block) {
    block.classList.remove('bump');
    // Reading layout restarts the animation when the same block is tapped again quickly.
    void block.offsetWidth;
    block.classList.add('bump');
    later(() => block.classList.remove('bump'), BUMP_MS);
    play('bump');
    if (counter.tap()) popCoin(block);
  }

  function popCoin(block) {
    const coin = h('i', { class: 'decor-coin', 'data-testid': 'decor-coin', style: { left: block.style.left } },
      h('b', { style: { backgroundImage: images.coin } }),
      Array.from({ length: SPARKLES }, () => h('s')));
    // Custom properties need setProperty; h() assigns style keys directly.
    for (const [i, sparkle] of [...coin.querySelectorAll('s')].entries()) sparkle.style.setProperty('--i', String(i));
    layer.append(coin);
    play('coin');
    later(() => coin.remove(), COIN_MS);
  }

  function onPointerDown(event) {
    if (!event.isPrimary || !isBackground(event.target)) return;
    const block = [...layer.querySelectorAll('.decor-block')].find((el) => {
      const box = el.getBoundingClientRect();
      return event.clientX >= box.left && event.clientX <= box.right && event.clientY >= box.top && event.clientY <= box.bottom;
    });
    if (block) bump(block);
  }

  build();
  window.addEventListener('resize', build);
  document.addEventListener('pointerdown', onPointerDown, { passive: true });
  return () => {
    window.removeEventListener('resize', build);
    document.removeEventListener('pointerdown', onPointerDown);
    for (const id of timers) clearTimeout(id);
    layer.replaceChildren();
  };
}
