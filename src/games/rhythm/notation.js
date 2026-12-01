/**
 * Notation: four beat cells per bar on a time track. Every note head sits
 * exactly on its onset, with a red tap line there, so the playhead crosses the
 * head at the moment the note sounds. Note shapes are our own simple drawings.
 */
import { h } from '../../core/dom.js';
import { BEATS_PER_BAR, NOTES } from './content.js';

// Stem note: head centred at x=15 of 40, stem at x=24 from y=6 (see .glyph CSS for the anchoring).
const STEM_NOTE = (headClass) => `<svg viewBox="0 0 40 60" aria-hidden="true"><ellipse cx="15" cy="48" rx="10" ry="7.5" transform="rotate(-20 15 48)" class="${headClass}"/><path d="M24 46V6" class="line"/></svg>`;
const SVG = {
  quarter: STEM_NOTE('fill'),
  half: STEM_NOTE('hollow'),
  rest: '<svg viewBox="0 0 40 60" aria-hidden="true"><path d="M15 6l10 12-9 9 10 13c-8-4-14 0-9 10-9-6-6-16 3-13L13 25l8-8z" class="fill"/></svg>',
};

const pct = (beat, beats) => `${(beat / beats) * 100}%`;

/**
 * @param {{name:string, beat:number}[][]} bars parsed pattern
 * @returns {{el:HTMLElement, cells:HTMLElement[], heads:HTMLElement[], targets:HTMLElement[]}}
 *   cells by beat from the pattern start; one playhead per bar; targets in onset order
 */
export function renderBars(bars) {
  const cells = [];
  const heads = [];
  const targets = [];
  const barEls = bars.map((notes) => {
    const track = h('div', { class: 'rhythm-track' });
    for (let b = 0; b < BEATS_PER_BAR; b++) {
      const cell = h('div', { class: 'beat-cell', style: { left: pct(b, BEATS_PER_BAR), width: pct(1, BEATS_PER_BAR) } });
      cells.push(cell);
      track.append(cell);
    }
    for (const note of notes) track.append(...noteParts(note, targets));
    const head = h('div', { class: 'playhead', 'aria-hidden': 'true' });
    heads.push(head);
    track.append(head);
    return h('div', { class: 'rhythm-bar' }, track);
  });
  return { el: h('div', { class: 'rhythm-bars', 'data-bars': bars.length }, barEls), cells, heads, targets };
}

/** Elements for one note, positioned on the bar's time track. */
function noteParts({ name, beat }, targets) {
  const at = (b) => pct(b, BEATS_PER_BAR);
  if (name === 'shh') {
    // A rest has no onset; it sits in the middle of its silent beat.
    return [glyph('rest', at(beat + 0.5), 'beat-rest'), syllable('shh', at(beat + 0.5), 'rest')];
  }
  const parts = [];
  for (const offset of NOTES[name].onsets) {
    const target = h('i', { class: 'target-line', style: { left: at(beat + offset) }, 'aria-hidden': 'true' });
    targets.push(target);
    parts.push(target, glyph(name === 'ta-a' ? 'half' : 'quarter', at(beat + offset)));
  }
  if (name === 'ti-ti') {
    parts.push(h('i', { class: 'beam', style: { left: at(beat), width: at(0.5) }, 'aria-hidden': 'true' }));
    parts.push(syllable('ti', at(beat)), syllable('ti', at(beat + 0.5)));
  } else if (name === 'ta-a') {
    // The dashes start right of the head and stop short of the next beat.
    parts.push(h('i', { class: 'hold', style: { left: at(beat), width: `calc(${at(2)} - var(--note-w) * 1.1)` }, 'aria-hidden': 'true' }));
    parts.push(syllable('ta', at(beat)), syllable('a', at(beat + 1), 'hold-syllable'));
  } else {
    parts.push(syllable('ta', at(beat)));
  }
  return parts;
}

const glyph = (shape, left, extra = '') => h('div', { class: `glyph glyph-${shape} ${extra}`.trim(), style: { left }, svg: SVG[shape] });

const syllable = (text, left, extra = '') => h('span', { class: `syllable ${extra}`.trim(), style: { left } }, text);
