import { h } from '../dom.js';
import { STICKER_FACE_ID, STICKER_RING_ID } from '../themes.js';

const SPARKLE = 'M0,-10 L2.4,-2.4 L10,0 L2.4,2.4 L0,10 L-2.4,2.4 L-10,0 L-2.4,-2.4Z';

/**
 * Rank sticker. Pass null for "no rank yet". The shape comes from the current theme
 * (shared SVG defs written by core/themes.js), so it follows live theme changes.
 * Rank S carries sparkles; the theme decides whether they show (`--sparkle-display`).
 * @param {{rank:string, color:string}|null} rank
 * @param {{size?:number, pop?:boolean, label?:string}} [opts]
 */
export function rankSticker(rank, { size = 64, pop = false, label } = {}) {
  const sparkles = rank?.rank === 'S'
    ? h('span', {
      class: 'sparkles',
      'data-testid': 'sticker-sparkles',
      svg: `<svg viewBox="0 0 100 100" aria-hidden="true">${[[10, 18, 1], [90, 30, 0.7], [82, 88, 0.85]]
        .map(([x, y, s], i) => `<path style="--i:${i}" transform="translate(${x} ${y}) scale(${s})" d="${SPARKLE}"/>`).join('')}</svg>`,
    })
    : null;
  const el = h('div', {
    class: `sticker${rank ? '' : ' none'}${pop ? ' pop' : ''}`,
    role: 'img',
    'aria-label': label ?? (rank ? `Rank ${rank.rank}` : 'No rank yet'),
    'data-testid': 'rank-sticker',
    'data-rank': rank?.rank ?? '',
    style: { '--size': `${size}px` },
    svg: `<svg viewBox="0 0 100 100" aria-hidden="true"><use class="face" href="#${STICKER_FACE_ID}"/><use class="ring" href="#${STICKER_RING_ID}"/></svg>`,
  }, h('b', null, rank ? rank.rank : '?'), sparkles);
  if (rank) el.style.setProperty('--sticker-color', `var(--rank-${rank.color})`);
  return el;
}
