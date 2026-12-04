/**
 * Blocks: a world of chunky square pixels. Pale sky with blocky clouds over a ground
 * of grass, dirt and stone blocks. Square buttons, stepped pixel stickers, pixel font
 * for headings. All textures are drawn here from a seeded pixel grid (original art).
 */
import { createRng } from '../core/rng.js';
import { PRACTICE_TOKENS } from '../core/themes.js';
import { svgUrl, pixelGridSvg, weightedPick, pickTokens } from './svg-art.js';
import { overscroll } from './blocks-eggs.js';
import notebook from './notebook.js';

export const TILE = 16;
const TILE_PX = 48;

export const PALETTE = {
  grass: [['#5fae3a', 5], ['#4c9a2c', 4], ['#76c24a', 3], ['#3d8424', 1]],
  dirt: [['#8a5a35', 6], ['#7a4e2d', 4], ['#9b6a42', 3], ['#64401f', 1]],
  stone: [['#8d8d8d', 6], ['#7f7f7f', 4], ['#9c9c9c', 3], ['#666666', 1]],
  pebble: '#b38a5e',
  crack: '#5a5a5a',
  cloud: '#ffffff',
  cloudShade: '#e3f1fb',
};

/** Fills a TILE×TILE grid with weighted random colours. */
function noiseGrid(rng, weighted) {
  return Array.from({ length: TILE }, () => Array.from({ length: TILE }, () => weightedPick(weighted, rng.next())));
}

/** Grass on top with uneven drips into the dirt below. */
export function grassGrid(seed = 11) {
  const rng = createRng(seed);
  const grid = noiseGrid(rng, PALETTE.dirt);
  for (let x = 0; x < TILE; x++) {
    const depth = 3 + rng.int(3);
    for (let y = 0; y < depth; y++) grid[y][x] = weightedPick(PALETTE.grass, rng.next());
  }
  return grid;
}

export function dirtGrid(seed = 23) {
  const rng = createRng(seed);
  const grid = noiseGrid(rng, PALETTE.dirt);
  for (let i = 0; i < 5; i++) grid[rng.int(TILE)][rng.int(TILE)] = PALETTE.pebble;
  return grid;
}

/** Stone with a few short dark cracks. */
export function stoneGrid(seed = 37) {
  const rng = createRng(seed);
  const grid = noiseGrid(rng, PALETTE.stone);
  for (let i = 0; i < 4; i++) {
    let x = rng.int(TILE);
    let y = rng.int(TILE);
    for (let step = 0; step < 3; step++) {
      grid[y][x] = PALETTE.crack;
      x = Math.min(TILE - 1, x + rng.int(2));
      y = Math.min(TILE - 1, y + 1);
    }
  }
  return grid;
}

/** Two flat blocky clouds on a transparent 64×24 grid. */
export function cloudGrid() {
  const grid = Array.from({ length: 24 }, () => Array(64).fill(null));
  const fill = (x0, y0, w, h, colour) => {
    for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) grid[y][x] = colour;
  };
  // Stepped clouds: narrow top, wide middle, a shaded underside.
  fill(10, 2, 8, 2, PALETTE.cloud);
  fill(6, 4, 18, 3, PALETTE.cloud);
  fill(2, 7, 26, 3, PALETTE.cloud);
  fill(2, 10, 26, 1, PALETTE.cloudShade);
  fill(42, 13, 6, 2, PALETTE.cloud);
  fill(38, 15, 16, 3, PALETTE.cloud);
  fill(38, 18, 16, 1, PALETTE.cloudShade);
  return grid;
}

export const gridSvg = (grid) => pixelGridSvg(grid[0].length, grid.length, (x, y) => grid[y][x]);

function frame() {
  const tile = (grid) => svgUrl(gridSvg(grid));
  return [
    `${tile(cloudGrid())} left 24px top 110px / ${64 * 6}px ${24 * 6}px repeat-x`,
    `${tile(grassGrid())} left 0 bottom ${TILE_PX * 2}px / ${TILE_PX}px ${TILE_PX}px repeat-x`,
    `${tile(dirtGrid())} left 0 bottom ${TILE_PX}px / ${TILE_PX}px ${TILE_PX}px repeat-x`,
    `${tile(stoneGrid())} left 0 bottom 0 / ${TILE_PX}px ${TILE_PX}px repeat-x`,
    'linear-gradient(#86c8f0, #d4eeff 70%) #d4eeff',
  ].join(', ');
}

/** Stepped (pixel) octagon in a 100×100 box, and a stepped inner outline. */
const STEPPED_FACE = 'M22,4H78V13H87V22H96V78H87V87H78V96H22V87H13V78H4V22H13V13H22Z';
const STEPPED_RING = 'M28,18H72V28H82V72H72V82H28V72H18V28H28Z';

export default {
  id: 'blocks',
  name: 'Blocks',
  tokens: {
    ...pickTokens(notebook.tokens, PRACTICE_TOKENS),
    '--bg': '#d4eeff',
    '--ink-soft': '#4a4036',
    '--surface': '#f6f1e7',
    '--surface-line': '#4b3a26',
    '--shadow': 'rgba(20, 16, 10, 0.35)',
    '--accent': '#3a7f25',
    '--accent-deep': '#214d14',
    '--accent-ink': '#ffffff',
    '--secondary': '#d9d4ca',
    '--secondary-deep': '#6f6a62',
    '--secondary-ink': '#1f1a14',
    '--good': '#2f8f1a',
    '--scrim': 'rgba(20, 16, 10, 0.55)',
    '--rank-gold': '#f2c230',
    '--rank-blue': '#5ad8e6',
    '--rank-teal': '#45c46a',
    '--rank-orange': '#e08a3c',
    '--rank-grey': '#a8a8a8',
    '--sticker-ink': '#1f1a14',
    '--font-display': '"Jersey 10", ui-monospace, monospace',
    '--radius': '0px',
    '--radius-btn': '0px',
    '--border': '4px',
    '--frame-bg': frame(),
    '--btn-bevel': 'inset 0 4px 0 rgba(255, 255, 255, 0.3), inset 0 -4px 0 rgba(0, 0, 0, 0.22)',
    '--soft': '0',
    '--radius-pill': '0px',
    '--radius-small': '0px',
    '--radius-knob': '0px',
    '--sticker-tilt': '0deg',
    '--sparkle': '#ffffff',
    '--sparkle-display': 'none',
  },
  sticker: {
    face: `<path d="${STEPPED_FACE}"/>`,
    ring: `<path d="${STEPPED_RING}" stroke-dasharray="none" stroke-width="3" opacity="0.5"/>`,
  },
  overscroll: overscroll(gridSvg(stoneGrid())),
};
