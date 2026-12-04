/**
 * Notebook easter eggs past the page ends, drawn as if on the same paper.
 * Below: a taped sticky note, "Do your best!" with a smiley, among crayon
 * drawings (sun, house, flower, rainbow). Above: ballpoint doodle patterns
 * around a "Cool S" (the folk doodle, built from its usual line grid).
 */
import { starPoints, sceneSvg } from './svg-art.js';

const W = 820;
const H = 320;

const PEN = '#2b4aa6';
const PENCIL = '#5b6472';
const RED_PEN = '#d64545';
const GREEN_PEN = '#2f8f1a';
const NOTE = '#fff3a6';
const TAPE = 'rgba(214, 206, 170, 0.75)';
const CRAYON = {
  sun: '#f5b800', roof: '#e0533d', wall: '#3b7dd8', door: '#8a5a35', stem: '#3aa23a',
  petal: '#ef6fa8', violet: '#8a3fd1', orange: '#f5961e',
};
const HAND = '"Chalkboard SE", "Comic Sans MS", Andika, system-ui, sans-serif';

const crayon = (d, colour, width = 5) => `<path d="${d}" fill="none" stroke="${colour}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round" opacity="0.9"/>`;

function stickyNote() {
  return '<g transform="rotate(-4 410 140)">'
    + `<rect x="300" y="38" width="220" height="200" fill="${NOTE}"/>`
    + `<rect x="372" y="26" width="76" height="24" fill="${TAPE}" transform="rotate(3 410 38)"/>`
    + `<text x="410" y="108" text-anchor="middle" font-family='${HAND}' font-size="34" fill="${PEN}">Do your best!</text>`
    + `<circle cx="410" cy="174" r="34" fill="none" stroke="${PEN}" stroke-width="4"/>`
    + `<circle cx="398" cy="164" r="4" fill="${PEN}"/><circle cx="422" cy="164" r="4" fill="${PEN}"/>`
    + crayon('M392 182q18 16 36 0', PEN, 4)
    + `<path d="M486 210c-6-8-18-2-10 8l10 10l10-10c8-10-4-16-10-8Z" fill="${RED_PEN}"/>`
    + '</g>';
}

function kidDrawings() {
  const rays = Array.from({ length: 8 }, (_, i) => {
    const a = (i / 8) * Math.PI * 2;
    return `M${(90 + 34 * Math.cos(a)).toFixed(1)} ${(70 + 34 * Math.sin(a)).toFixed(1)}L${(90 + 50 * Math.cos(a)).toFixed(1)} ${(70 + 50 * Math.sin(a)).toFixed(1)}`;
  }).join('');
  const sun = `<circle cx="90" cy="70" r="24" fill="${CRAYON.sun}" opacity="0.85"/>${crayon(rays, CRAYON.sun)}`;
  const house = crayon('M140 290V200h110v90Z', CRAYON.wall)
    + crayon('M128 204L195 150L262 204Z', CRAYON.roof)
    + crayon('M180 290v-46h28v46', CRAYON.door)
    + crayon('M218 222h20v20h-20Z', CRAYON.wall, 4);
  const petals = Array.from({ length: 6 }, (_, i) => {
    const a = (i / 6) * Math.PI * 2;
    return `<circle cx="${(660 + 18 * Math.cos(a)).toFixed(1)}" cy="${(150 + 18 * Math.sin(a)).toFixed(1)}" r="12" fill="${CRAYON.petal}" opacity="0.85"/>`;
  }).join('');
  const flower = crayon('M660 166Q650 230 664 300', CRAYON.stem) + crayon('M658 240q-30-8-36-30q26 0 36 30', CRAYON.stem, 4)
    + petals + `<circle cx="660" cy="150" r="10" fill="${CRAYON.sun}"/>`;
  const rainbow = [CRAYON.roof, CRAYON.orange, CRAYON.sun, CRAYON.stem, CRAYON.wall, CRAYON.violet]
    .map((colour, i) => crayon(`M${670 + i * 7} 90a${60 - i * 7} ${60 - i * 7} 0 0 1 ${120 - i * 14} 0`, colour, 6)).join('');
  const star = `<polygon points="${starPoints(560, 270, 22, 9)}" fill="none" stroke="${CRAYON.orange}" stroke-width="4" stroke-linejoin="round"/>`;
  return sun + house + flower + rainbow + star;
}

/**
 * The Cool S on its usual grid: two rows of three uprights, two full diagonals
 * between them, two half diagonals, and a point at each end. 60×140 units.
 */
export function coolS(x, y, scale) {
  const lines = [
    'M0 20L30 0L60 20', 'M0 120L30 140L60 120',
    'M0 20V50', 'M30 20V50', 'M60 20V50',
    'M0 90V120', 'M30 90V120', 'M60 90V120',
    'M0 50L30 90', 'M30 50L60 90',
    'M60 50L45 70', 'M0 90L15 70',
  ].join('');
  return `<g transform="translate(${x} ${y}) scale(${scale})"><path d="${lines}" fill="none" stroke="${PEN}" stroke-width="${(4 / scale).toFixed(2)}" stroke-linecap="round" stroke-linejoin="round"/></g>`;
}

function spiral(cx, cy) {
  const points = Array.from({ length: 120 }, (_, i) => {
    const angle = (i / 120) * Math.PI * 6;
    const r = 3 + angle * 2.6;
    return `${(cx + r * Math.cos(angle)).toFixed(1)},${(cy + r * Math.sin(angle)).toFixed(1)}`;
  }).join(' ');
  return `<polyline points="${points}" fill="none" stroke="${PEN}" stroke-width="3" stroke-linecap="round"/>`;
}

function cube(x, y, s) {
  return crayon(`M${x} ${y}h${s}v${s}h-${s}Z M${x + s / 2} ${y - s / 2}h${s}v${s}h-${s}Z`
    + ` M${x} ${y}l${s / 2} -${s / 2} M${x + s} ${y}l${s / 2} -${s / 2} M${x + s} ${y + s}l${s / 2} -${s / 2} M${x} ${y + s}l${s / 2} -${s / 2}`, PENCIL, 3);
}

/** Eight overlapping circles round a centre: a doodled rosette. */
function rosette(cx, cy, r) {
  return Array.from({ length: 8 }, (_, i) => {
    const a = (i / 8) * Math.PI * 2;
    return `<circle cx="${(cx + r * Math.cos(a)).toFixed(1)}" cy="${(cy + r * Math.sin(a)).toFixed(1)}" r="${r}" fill="none" stroke="${RED_PEN}" stroke-width="2.5"/>`;
  }).join('') + `<circle cx="${cx}" cy="${cy}" r="${r * 2}" fill="none" stroke="${RED_PEN}" stroke-width="2.5"/>`;
}

function diamondChain(x, y, count) {
  return crayon(Array.from({ length: count }, (_, i) => `M${x + i * 30} ${y}l15 -18l15 18l-15 18Z`).join(''), GREEN_PEN, 3);
}

function zigzag(y) {
  const pts = Array.from({ length: 42 }, (_, i) => `${i * 20},${i % 2 ? y - 12 : y + 12}`).join(' ');
  return `<polyline points="${pts}" fill="none" stroke="${PEN}" stroke-width="3" stroke-linejoin="round"/>`;
}

function waves(y) {
  const d = `M0 ${y}` + Array.from({ length: 21 }, () => 'q20 -16 40 0').join('');
  return crayon(d, PENCIL, 3);
}

const doodleStars = [[560, 60], [610, 92], [520, 110], [250, 60]]
  .map(([x, y]) => `<polygon points="${starPoints(x, y, 14, 6)}" fill="none" stroke="${PEN}" stroke-width="2.5" stroke-linejoin="round"/>`).join('');

export const overscroll = {
  above: {
    background: 'repeating-linear-gradient(to bottom, transparent 0 39px, var(--rule) 39px 41px), var(--bg)',
    art: sceneSvg(W, H, zigzag(24) + spiral(110, 170) + cube(200, 170, 60) + coolS(370, 64, 1.45)
      + rosette(690, 170, 30) + diamondChain(520, 180, 3) + doodleStars + waves(300)),
  },
  below: {
    background: 'repeating-linear-gradient(to bottom, transparent 0 39px, var(--rule) 39px 41px), var(--bg)',
    art: sceneSvg(W, H, kidDrawings() + stickyNote()),
  },
};
