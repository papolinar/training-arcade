/**
 * Blocks easter eggs past the page ends (our own pixel art).
 * Below the stone: cave pockets lined with rare gem blocks that twinkle.
 * Above the sky: a pixel bird flaps across, past blocky clouds and a square sun.
 */
import { svgUrl, pixelGridSvg, sceneSvg } from './svg-art.js';

const TILE = 48;
const COLS = 17;
const ROWS = 7;

const GEMS = {
  cyan: ['#4fe0e8', '#c4fcff'],
  green: ['#36d46a', '#b4f7c8'],
  red: ['#e0403a', '#ffb0a3'],
  gold: ['#f2c230', '#fff2a8'],
  purple: ['#a45be0', '#e2c4ff'],
};
const CAVE = '#26252b';
const CAVE_LIGHT = '#37363d';
const SPARK = '#ffffff';

/** Gem specks on a 16×16 tile: four 3×3 clusters, each with a light and a dark pixel. */
const GEM_SPOTS = [[2, 2], [10, 3], [3, 10], [11, 11]];
const GEM_SHADE = '#1f1a14';

/** Symbols for the cave and gem tiles, drawn once and reused with <use>. */
function tileDefs(stoneSvg) {
  const stone = stoneSvg.replace(/^<svg [^>]*>/, '').replace(/<\/svg>$/, '');
  const gem = ([dark, light]) => GEM_SPOTS.map(([x, y]) => (
    `<rect x="${x}" y="${y}" width="3" height="3" fill="${dark}"/><rect x="${x}" y="${y}" width="1" height="1" fill="${light}"/>`
    + `<rect x="${x + 2}" y="${y + 2}" width="1" height="1" fill="${GEM_SHADE}" opacity="0.35"/>`)).join('');
  const symbol = (id, body) => `<symbol id="egg-${id}" viewBox="0 0 16 16" shape-rendering="crispEdges">${body}</symbol>`;
  return '<defs>'
    + symbol('stone', stone)
    + symbol('cave', `<rect width="16" height="16" fill="${CAVE}"/><rect x="3" y="4" width="2" height="1" fill="${CAVE_LIGHT}"/><rect x="11" y="10" width="3" height="1" fill="${CAVE_LIGHT}"/>`)
    + Object.entries(GEMS).map(([name, colours]) => symbol(`gem-${name}`, `<use href="#egg-stone"/>${gem(colours)}`)).join('')
    + '</defs>';
}

const POCKETS = [
  { cave: [[2, 0], [3, 0], [2, 1], [3, 1], [4, 1]], gems: [[1, 1, 'gold'], [4, 0, 'gold'], [3, 2, 'red']] },
  { cave: [[7, 2], [8, 2], [9, 2], [7, 3], [8, 3], [9, 3], [10, 3], [8, 4], [9, 4]],
    gems: [[8, 1, 'cyan'], [6, 3, 'cyan'], [10, 2, 'cyan'], [9, 5, 'purple'], [7, 4, 'green']] },
  { cave: [[13, 0], [14, 0], [14, 1], [15, 1]], gems: [[13, 1, 'green'], [15, 0, 'gold'], [14, 2, 'red']] },
  { cave: [], gems: [[4, 5, 'purple'], [12, 5, 'cyan'], [16, 4, 'gold']] },
];

const useTile = (id, col, row) => `<use href="#egg-${id}" x="${col * TILE}" y="${row * TILE}" width="${TILE}" height="${TILE}"/>`;

/** A 4-pixel plus sign that twinkles over a gem. */
const spark = (col, row, i) => {
  const x = col * TILE + 30;
  const y = row * TILE + 8;
  return `<path class="egg-twinkle" style="--i:${i % 4}" d="M${x} ${y - 6}h3v6h6v3h-6v6h-3v-6h-6v-3h6Z" fill="${SPARK}"/>`;
};

/** Rare gem pockets on a 17×7 grid of 48 px tiles; the panel's stone tiles line up behind it. */
export function below(stoneSvg) {
  const tiles = POCKETS.flatMap(({ cave, gems }) => [
    ...cave.map(([c, r]) => useTile('cave', c, r)),
    ...gems.map(([c, r, gem]) => useTile(`gem-${gem}`, c, r)),
  ]).join('');
  const sparks = POCKETS.flatMap(({ gems }) => gems).map(([c, r], i) => spark(c, r, i)).join('');
  return sceneSvg(COLS * TILE, ROWS * TILE, tileDefs(stoneSvg) + tiles + sparks);
}

const BIRD = {
  B: '#3b7dd8', W: '#24559e', L: '#ffffff', Y: '#f2c230', E: '#1f1a14',
};
const BIRD_UP = [
  '..WW........',
  '..WWW.......',
  '...WWW.BBB..',
  '.BBBBBBBEBYY',
  'BBLLLLLBBB..',
  '..LLLLLL....',
  '............',
  '............',
];
const BIRD_DOWN = [
  '............',
  '............',
  '.......BBB..',
  '.BBBBBBBEBYY',
  'BBLLLLLBBB..',
  '..WWWLLL....',
  '..WWW.......',
  '..WW........',
];

const birdSvg = (rows, cls) => pixelGridSvg(12, 8, (x, y) => BIRD[rows[y][x]] ?? null)
  .replace('<svg ', `<svg class="${cls}" x="0" y="0" width="144" height="96" `);

const SUN = '#ffd94a';
const SUN_CORE = '#fff3b0';
const CLOUD = '#ffffff';
const CLOUD_SHADE = '#e3f1fb';

/** Flat stepped cloud from rects, `scale` px per pixel. */
const cloud = (x, y, s) => [[4, 0, 8, 2, CLOUD], [1, 2, 16, 3, CLOUD], [0, 5, 20, 2, CLOUD], [0, 7, 20, 1, CLOUD_SHADE]]
  .map(([cx, cy, w, h, fill]) => `<rect x="${x + cx * s}" y="${y + cy * s}" width="${w * s}" height="${h * s}" fill="${fill}"/>`).join('');

export function above() {
  const sun = `<rect x="660" y="40" width="96" height="96" fill="${SUN}"/><rect x="684" y="64" width="48" height="48" fill="${SUN_CORE}"/>`;
  const bird = `<g class="egg-fly"><g transform="translate(120 170)">${birdSvg(BIRD_UP, 'egg-flap-a')}${birdSvg(BIRD_DOWN, 'egg-flap-b')}</g></g>`;
  return sceneSvg(COLS * TILE, ROWS * TILE, `<g shape-rendering="crispEdges">${sun}${cloud(60, 60, 8)}${cloud(420, 250, 6)}${cloud(250, 120, 5)}</g>${bird}`);
}

/** @param {string} stoneSvg the theme's stone tile, so the cave walls match the ground */
export function overscroll(stoneSvg) {
  return {
    above: { background: 'linear-gradient(#5ba8de, #86c8f0)', art: above() },
    below: { background: `${svgUrl(stoneSvg)} left top / calc(100% / ${COLS}) auto repeat`, art: below(stoneSvg) },
  };
}
