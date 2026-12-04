/**
 * Platformer easter eggs past the page ends (our own designs).
 * Below the brick ground: two pipes lead down into a cave with a big spinning
 * "50" star coin. Above the sky: a small round kid in a propeller cap sits in a
 * cloud, fishing down toward the page with a star on the line.
 */
import { svgUrl, starPoints, sceneSvg } from './svg-art.js';

const W = 820;
const H = 320;

const C = {
  outline: '#1b2340',
  skyHigh: '#2f7fd6',
  skyTop: '#5bb8ff',
  cloud: '#ffffff',
  cloudEdge: '#8ec8f2',
  cave: '#2a140c',
  caveBrick: '#5c2a16',
  caveBrickTop: '#78391f',
  caveMortar: '#1e0d07',
  pipe: '#2fb59c',
  pipeLight: '#7fe0c9',
  pipeDark: '#17725f',
  coin: '#f7b633',
  coinLight: '#ffd977',
  coinEdge: '#7a4a00',
  shine: '#fff7da',
  skin: '#ffd2a1',
  cheek: '#ff9a8a',
  cap: '#d63a26',
  capBand: '#ffe14d',
  rod: '#8a4b1c',
  line: '#3d4766',
};

/** Dark cave bricks, 32×32, for the panel under the ground. */
function caveBricks() {
  const rows = [[0, [[1, 14], [17, 14]]], [16, [[-7, 14], [9, 14], [25, 14]]]];
  const parts = rows.flatMap(([y, row]) => row.map(([x, w]) => (
    `<rect x="${x}" y="${y + 1}" width="${w}" height="14" fill="${C.caveBrick}"/><rect x="${x}" y="${y + 1}" width="${w}" height="2" fill="${C.caveBrickTop}"/>`)));
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" fill="${C.caveMortar}"/>${parts.join('')}</svg>`;
}

/** A pipe from (x, 0) down to `bottom`, then across to `endX` at that height, with a lip on the open end. */
function pipe(x, bottom, endX) {
  const width = 56;
  const toRight = endX > x;
  const across = toRight ? [x, endX - 14] : [endX + 14, x + width];
  const lipX = toRight ? endX - 22 : endX;
  const y = bottom - width;
  const body = (rx, ry, rw, rh) => `<rect x="${rx}" y="${ry}" width="${rw}" height="${rh}" fill="${C.pipe}" stroke="${C.outline}" stroke-width="4"/>`;
  return [
    body(x, -6, width, bottom),
    `<rect x="${x + 10}" y="0" width="8" height="${bottom - 10}" fill="${C.pipeLight}"/>`,
    `<rect x="${x + width - 16}" y="0" width="8" height="${bottom - 10}" fill="${C.pipeDark}"/>`,
    body(across[0], y, across[1] - across[0], width),
    `<rect x="${across[0] + 6}" y="${y + 10}" width="${across[1] - across[0] - 12}" height="8" fill="${C.pipeLight}"/>`,
    `<rect x="${lipX}" y="${y - 8}" width="22" height="${width + 16}" rx="3" fill="${C.pipe}" stroke="${C.outline}" stroke-width="4"/>`,
    `<rect x="${lipX + 6}" y="${y - 2}" width="5" height="${width + 4}" fill="${C.pipeLight}"/>`,
  ].join('');
}

/** The big coin: a chunky star with a raised rim star and "50", spinning on its upright axis. */
function bigCoin(cx, cy) {
  const sparkles = [[-120, -40], [118, -60], [-96, 70], [104, 64]].map(([dx, dy], i) => (
    `<polygon class="egg-twinkle" style="--i:${i}" points="${starPoints(cx + dx, cy + dy, 12, 3)}" fill="${C.shine}"/>`)).join('');
  return `<g class="egg-spin">`
    + `<polygon points="${starPoints(cx, cy + 4, 104, 50)}" fill="${C.coin}" stroke="${C.outline}" stroke-width="6" stroke-linejoin="round"/>`
    + `<polygon points="${starPoints(cx, cy + 4, 82, 40)}" fill="${C.coinLight}" stroke="${C.coinEdge}" stroke-width="3" stroke-linejoin="round"/>`
    + `<text x="${cx}" y="${cy + 26}" text-anchor="middle" font-family="Fredoka, ui-rounded, system-ui, sans-serif" font-weight="600" font-size="58" fill="${C.coinEdge}">50</text>`
    + `<path d="M${cx - 34} ${cy - 50}l12-22" stroke="${C.shine}" stroke-width="7" stroke-linecap="round"/>`
    + '</g>'
    + sparkles;
}

function below() {
  const cave = `<path d="M210 70Q410 30 610 70L640 300Q410 330 180 300Z" fill="${C.cave}"/>`;
  return sceneSvg(W, H, cave + pipe(120, 220, 290) + pipe(644, 220, 530) + bigCoin(410, 170));
}

/** Small round kid in a propeller cap, sitting in a cloud, fishing toward the page. */
function above() {
  const stars = [[90, 60], [230, 120], [640, 70], [740, 150], [330, 40]].map(([x, y], i) => (
    `<polygon class="egg-twinkle" style="--i:${i}" points="${starPoints(x, y, 9, 3)}" fill="${C.cloud}" opacity="0.8"/>`)).join('');
  const kid = [
    `<circle cx="400" cy="168" r="30" fill="${C.skin}" stroke="${C.outline}" stroke-width="4"/>`,
    `<path d="M371 160a29 29 0 0 1 58 0Z" fill="${C.cap}" stroke="${C.outline}" stroke-width="4" stroke-linejoin="round"/>`,
    `<rect x="372" y="154" width="56" height="7" fill="${C.capBand}"/>`,
    `<path d="M400 131v-9M384 120h32" stroke="${C.outline}" stroke-width="4" stroke-linecap="round"/>`,
    `<circle cx="390" cy="172" r="3.5" fill="${C.outline}"/><circle cx="411" cy="172" r="3.5" fill="${C.outline}"/>`,
    `<circle cx="383" cy="182" r="4" fill="${C.cheek}"/><circle cx="418" cy="182" r="4" fill="${C.cheek}"/>`,
    `<path d="M393 184q7 6 14 0" fill="none" stroke="${C.outline}" stroke-width="3" stroke-linecap="round"/>`,
    `<circle cx="430" cy="198" r="9" fill="${C.skin}" stroke="${C.outline}" stroke-width="3"/>`,
  ].join('');
  const rodAndLine = `<g class="egg-sway" style="transform-origin: 430px 196px">`
    + `<path d="M430 196L540 112" stroke="${C.rod}" stroke-width="6" stroke-linecap="round"/>`
    + `<path d="M540 112Q556 230 548 326" fill="none" stroke="${C.line}" stroke-width="2"/>`
    + `<polygon points="${starPoints(548, 336, 13, 6)}" fill="${C.capBand}" stroke="${C.outline}" stroke-width="2.5" stroke-linejoin="round"/>`
    + '</g>';
  const cloud = `<path d="M300 228a34 34 0 0 1 30-52a44 44 0 0 1 80-14a40 40 0 0 1 72 18a32 32 0 0 1 20 48Z" fill="${C.cloud}" stroke="${C.cloudEdge}" stroke-width="4"/>`;
  // The kid sits up out of the cloud so the face shows.
  return sceneSvg(W, H, stars + `<g class="egg-bob"><g transform="translate(0 -52)">${rodAndLine}${kid}</g>${cloud}</g>`);
}

export const overscroll = {
  above: { background: `linear-gradient(${C.skyHigh}, ${C.skyTop})`, art: above() },
  below: { background: `${svgUrl(caveBricks())} left top / 32px 32px repeat`, art: below() },
};
