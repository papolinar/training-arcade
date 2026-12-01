import { h } from '../dom.js';

const BUMPS = 14;

/** Scalloped sticker outline (100×100 viewBox), built once. */
const SCALLOP_PATH = (() => {
  const points = [];
  for (let i = 0; i < BUMPS * 2; i++) {
    const angle = (i / (BUMPS * 2)) * Math.PI * 2 - Math.PI / 2;
    const radius = i % 2 ? 43 : 48;
    points.push(`${(50 + radius * Math.cos(angle)).toFixed(2)},${(50 + radius * Math.sin(angle)).toFixed(2)}`);
  }
  return `M${points.join('L')}Z`;
})();

/**
 * Rank sticker. Pass null for "no rank yet".
 * @param {{rank:string, color:string}|null} rank
 * @param {{size?:number, pop?:boolean, label?:string}} [opts]
 */
export function rankSticker(rank, { size = 64, pop = false, label } = {}) {
  const el = h('div', {
    class: `sticker${rank ? '' : ' none'}${pop ? ' pop' : ''}`,
    role: 'img',
    'aria-label': label ?? (rank ? `Rank ${rank.rank}` : 'No rank yet'),
    'data-testid': 'rank-sticker',
    'data-rank': rank?.rank ?? '',
    style: { '--size': `${size}px` },
    svg: `<svg viewBox="0 0 100 100" aria-hidden="true"><path class="face" d="${SCALLOP_PATH}"/><circle class="ring" cx="50" cy="50" r="34"/></svg>`,
  }, h('b', null, rank ? rank.rank : '?'));
  if (rank) el.style.setProperty('--sticker-color', `var(--rank-${rank.color})`);
  return el;
}
