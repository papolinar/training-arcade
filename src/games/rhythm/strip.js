/**
 * The after-round strip: target notes on one line, his taps on the line below,
 * joined when they were matched. Colours come from theme tokens via CSS classes.
 */
import { h } from '../../core/dom.js';

const NS = 'http://www.w3.org/2000/svg';
const WIDTH = 1000;
const NOTE_Y = 30;
const TAP_Y = 78;
const pct = (n) => `${(n / WIDTH) * 100}%`;
// The SVG stretches to the strip's width, so dots are HTML (they stay round); only lines are SVG.
const mark = (cls, x, attrs = {}) => h('i', { class: `mark ${cls}`, style: { left: pct(x) }, ...attrs });

const svgEl = (tag, attrs) => {
  const el = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v));
  return el;
};

/**
 * @param {{notes:{time:number, tap:number|null, grade:string}[], extra:number[]}} match
 * @param {{from:number, to:number, origin:number, beat:number}} span audio-clock range to draw; beat lines start at origin
 */
export function renderStrip(match, { from, to, origin, beat }) {
  const x = (t) => ((t - from) / (to - from)) * WIDTH;
  const svg = svgEl('svg', { viewBox: `0 0 ${WIDTH} 100`, preserveAspectRatio: 'none', 'aria-hidden': 'true' });
  for (let t = origin; t < to; t += beat) {
    svg.append(svgEl('line', { x1: x(t), x2: x(t), y1: 8, y2: 92, class: 'grid' }));
  }
  for (const note of match.notes) {
    if (note.tap != null) svg.append(svgEl('line', { x1: x(note.time), y1: NOTE_Y, x2: x(note.tap), y2: TAP_Y, class: 'link' }));
  }
  const marks = [];
  for (const note of match.notes) {
    marks.push(mark(`target grade-${note.grade}`, x(note.time), { 'data-grade': note.grade }));
    if (note.tap != null) marks.push(mark('tap', x(note.tap)));
  }
  for (const tap of match.extra) {
    marks.push(mark('tap extra', x(Math.min(to, Math.max(from, tap))), { 'data-extra': 'true' }));
  }
  return h('div', { class: 'rhythm-strip', 'data-testid': 'rhythm-strip' },
    h('div', { class: 'strip-labels' }, h('span', null, 'Notes'), h('span', null, 'Your taps')),
    h('div', { class: 'strip-plot' }, svg, marks),
    h('div', { class: 'strip-legend' },
      legend('perfect', 'Perfect'), legend('good', 'Good'), legend('ok', 'OK'), legend('miss', 'Missed'),
      h('span', { class: 'key' }, h('i', { class: 'dot extra' }), 'Extra tap')));
}

const legend = (grade, label) => h('span', { class: 'key' }, h('i', { class: `dot grade-${grade}` }), label);
