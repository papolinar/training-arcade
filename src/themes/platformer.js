/**
 * Platformer: bright sky, round clouds, rolling hills, a brick ground and floating
 * gold star-blocks (our own design). Rounded buttons with cartoon outlines, coin
 * stickers that sparkle on rank S, and chiptune bleeps from square-wave oscillators.
 */
import { PRACTICE_TOKENS } from '../core/themes.js';
import { svgUrl, pickTokens } from './svg-art.js';
import { mountBlocks } from './platformer-blocks.js';
import { overscroll } from './platformer-eggs.js';
import notebook from './notebook.js';

const C = {
  outline: '#1b2340',
  skyTop: '#5bb8ff',
  skyLow: '#c4e8ff',
  cloud: '#ffffff',
  cloudEdge: '#8ec8f2',
  hillBack: '#86d860',
  hillFront: '#46b23c',
  hillEdge: '#1f5e22',
  hillDot: '#2e8a2a',
  brick: '#c8582c',
  brickTop: '#e98a58',
  mortar: '#5b2411',
  block: '#f7b633',
  blockLight: '#ffd977',
  blockEdge: '#7a4a00',
  star: '#fff7da',
};

const SVG = (w, h, body) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}">${body}</svg>`;

/** Two rows of offset bricks in a 32×32 box. */
function bricks() {
  const rows = [[0, [[1, 14], [17, 14]]], [16, [[-7, 14], [9, 14], [25, 14]]]];
  const parts = rows.flatMap(([y, row]) => row.map(([x, w]) => (
    `<rect x="${x}" y="${y + 1}" width="${w}" height="14" fill="${C.brick}"/><rect x="${x}" y="${y + 1}" width="${w}" height="3" fill="${C.brickTop}"/>`)));
  return `<rect width="32" height="32" fill="${C.mortar}"/>${parts.join('')}`;
}

/** A gold block with corner rivets and a five-point star, 32×32. */
function starBlock() {
  const star = Array.from({ length: 10 }, (_, i) => {
    const angle = (i / 10) * Math.PI * 2 - Math.PI / 2;
    const radius = i % 2 ? 4.2 : 9.5;
    return `${(16 + radius * Math.cos(angle)).toFixed(1)},${(16.5 + radius * Math.sin(angle)).toFixed(1)}`;
  }).join(' ');
  const rivets = [[5, 5], [27, 5], [5, 27], [27, 27]]
    .map(([x, y]) => `<circle cx="${x}" cy="${y}" r="1.6" fill="${C.blockEdge}"/>`).join('');
  return `<rect x="1" y="1" width="30" height="30" rx="3" fill="${C.block}" stroke="${C.blockEdge}" stroke-width="2"/>`
    + `<path d="M3 29V4a1 1 0 0 1 1-1h25" fill="none" stroke="${C.blockLight}" stroke-width="2"/>`
    + `${rivets}<polygon points="${star}" fill="${C.star}" stroke="${C.blockEdge}" stroke-width="1.6" stroke-linejoin="round"/>`;
}

/** A chunky star-shaped coin with a raised inner star and a shine mark, 48×48. */
function starCoin() {
  const star = (radius, inner) => Array.from({ length: 10 }, (_, i) => {
    const angle = (i / 10) * Math.PI * 2 - Math.PI / 2;
    const r = i % 2 ? inner : radius;
    return `${(24 + r * Math.cos(angle)).toFixed(1)},${(25 + r * Math.sin(angle)).toFixed(1)}`;
  }).join(' ');
  return `<polygon points="${star(22, 11)}" fill="${C.block}" stroke="${C.blockEdge}" stroke-width="3" stroke-linejoin="round"/>`
    + `<polygon points="${star(13, 6.5)}" fill="${C.blockLight}" stroke="${C.blockEdge}" stroke-width="1.2" stroke-linejoin="round" opacity="0.9"/>`
    + `<path d="M17 14l3-5" stroke="${C.star}" stroke-width="3" stroke-linecap="round"/>`;
}

export const art = {
  ground: () => SVG(32, 32, bricks()),
  hills: () => SVG(640, 200, [
    `<path d="M20 204Q20 50 210 50Q400 50 400 204Z" fill="${C.hillBack}" stroke="${C.hillEdge}" stroke-width="4"/>`,
    `<path d="M330 204Q330 105 475 105Q620 105 620 204Z" fill="${C.hillFront}" stroke="${C.hillEdge}" stroke-width="4"/>`,
    ...[[150, 110], [250, 140], [190, 170], [450, 150], [520, 175]]
      .map(([x, y]) => `<ellipse cx="${x}" cy="${y}" rx="5" ry="9" fill="${C.hillDot}"/>`),
  ].join('')),
  clouds: () => SVG(560, 160, [[120, 60, 1], [420, 112, 0.7]].map(([x, y, s]) => (
    `<g transform="translate(${x} ${y}) scale(${s})" fill="${C.cloud}" stroke="${C.cloudEdge}" stroke-width="3">`
    + '<path d="M-70 20a22 22 0 0 1 16-34a30 30 0 0 1 54-12a26 26 0 0 1 46 6a22 22 0 0 1 22 40Z"/></g>')).join('')),
  brickBlock: () => SVG(32, 32, bricks()),
  starBlock: () => SVG(32, 32, starBlock()),
  coin: () => SVG(48, 48, starCoin()),
};

function frame() {
  return [
    `${svgUrl(art.ground())} left 0 bottom 0 / 32px 32px repeat-x`,
    `${svgUrl(art.ground())} left 0 bottom 32px / 32px 32px repeat-x`,
    `${svgUrl(art.hills())} left 0 bottom 60px / 640px 200px repeat-x`,
    `${svgUrl(art.clouds())} left 0 top 70px / 560px 160px repeat-x`,
    `linear-gradient(${C.skyTop}, ${C.skyLow} 75%) ${C.skyLow}`,
  ].join(', ');
}

/** Square-wave notes: [Hz, start s, length s, waveform, level]. Quieter than sine; squares are loud. */
const sq = (notes, level = 0.22) => notes.map(([f, t, d]) => [f, t, d, 'square', level]);

export const sounds = {
  tap: sq([[1046.5, 0, 0.035]], 0.16),
  correct: sq([[784, 0, 0.06], [1046.5, 0.06, 0.06], [1568, 0.12, 0.1]]),
  wrong: sq([[392, 0, 0.08], [311, 0.08, 0.08], [262, 0.16, 0.14]]),
  rank: sq([[523, 0, 0.07], [659, 0.07, 0.07], [784, 0.14, 0.07], [1046.5, 0.21, 0.16]]),
  // Tapped decor blocks: a low bump, and a rising chime when a coin pops out.
  bump: sq([[147, 0, 0.04], [220, 0.035, 0.07]], 0.18),
  coin: [...sq([[1175, 0, 0.05], [1760, 0.05, 0.05]], 0.14), [2349, 0.1, 0.22, 'triangle', 0.3]],
  rankS: [
    ...sq([[523, 0, 0.06], [659, 0.06, 0.06], [784, 0.12, 0.06], [1046.5, 0.18, 0.06], [1318.5, 0.24, 0.06], [1568, 0.3, 0.06], [2093, 0.36, 0.2]]),
    // Twinkle for the coin sparkle.
    [2637, 0.52, 0.05, 'triangle', 0.3], [3136, 0.58, 0.05, 'triangle', 0.3], [2637, 0.64, 0.05, 'triangle', 0.3], [3520, 0.7, 0.12, 'triangle', 0.3],
  ],
};

export default {
  id: 'platformer',
  name: 'Platformer',
  tokens: {
    ...pickTokens(notebook.tokens, PRACTICE_TOKENS),
    '--bg': C.skyTop,
    '--ink-soft': '#3d4766',
    '--surface': '#ffffff',
    '--surface-line': C.outline,
    '--shadow': 'rgba(27, 35, 64, 0.25)',
    '--accent': '#d63a26',
    '--accent-deep': '#7d1d10',
    '--accent-ink': '#ffffff',
    '--secondary': '#fff1bf',
    '--secondary-deep': '#b88a14',
    '--secondary-ink': C.outline,
    '--good': '#2f8f1a',
    '--scrim': 'rgba(27, 35, 64, 0.5)',
    '--rank-gold': '#ffc928',
    '--rank-blue': '#5aaeff',
    '--rank-teal': '#34c7a5',
    '--rank-orange': '#ff8c42',
    '--rank-grey': '#b8bfca',
    '--sticker-ink': C.outline,
    '--font-display': notebook.tokens['--font-display'],
    '--radius': '22px',
    '--radius-btn': '20px',
    '--border': '4px',
    '--frame-bg': frame(),
    '--btn-bevel': 'inset 0 3px 0 rgba(255, 255, 255, 0.35)',
    '--soft': '0.6',
    '--radius-pill': '99px',
    '--radius-small': '14px',
    '--radius-knob': '50%',
    '--sticker-tilt': '-6deg',
    '--sparkle': '#ffe14d',
    '--sparkle-display': 'block',
  },
  sticker: {
    face: '<circle cx="50" cy="50" r="46"/>',
    ring: '<circle cx="50" cy="50" r="35" stroke-dasharray="none" stroke-width="3" opacity="0.7"/>',
  },
  sounds,
  overscroll,
  /** Floating brick and star blocks the child can tap on the home screens (decoration only). */
  decor: (layer, env) => mountBlocks(layer, {
    ...env,
    images: { brick: svgUrl(art.brickBlock()), star: svgUrl(art.starBlock()), coin: svgUrl(art.coin()) },
  }),
};
