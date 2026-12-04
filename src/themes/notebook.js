/**
 * Notebook: school paper, blue rules, red margin line, gold star stickers.
 * The default theme and the one closest to the Writing sheet.
 */
import { overscroll } from './notebook-eggs.js';

const BUMPS = 14;

/** Scalloped sticker outline (100×100 box). */
const SCALLOP_PATH = (() => {
  const points = [];
  for (let i = 0; i < BUMPS * 2; i++) {
    const angle = (i / (BUMPS * 2)) * Math.PI * 2 - Math.PI / 2;
    const radius = i % 2 ? 43 : 48;
    points.push(`${(50 + radius * Math.cos(angle)).toFixed(2)},${(50 + radius * Math.sin(angle)).toFixed(2)}`);
  }
  return `M${points.join('L')}Z`;
})();

export default {
  id: 'notebook',
  name: 'Notebook',
  tokens: {
    '--bg': '#fffef8',
    '--paper': '#fffef8',
    '--rule': '#c9d9ee',
    '--rule-strong': '#3b7dd8',
    '--rule-top': '#7aa6dd',
    '--rule-mid': '#9dbde6',
    '--guide-fill': '#dfe6f0',
    '--guide-dash': '#8fa3bd',
    '--demo': '#2fa31a',
    '--demo-halo': '#ffffff',
    '--demo-dot': '#ffcc33',
    '--demo-edge': '#1d1d1d',
    '--margin': 'rgba(224, 82, 63, 0.55)',
    '--ink': '#22324a',
    '--ink-soft': '#56657c',
    '--surface': '#ffffff',
    '--surface-line': '#b9c9de',
    '--shadow': 'rgba(34, 50, 74, 0.16)',
    '--accent': '#2f74d0',
    '--accent-deep': '#1d4f94',
    '--accent-ink': '#ffffff',
    '--secondary': '#eef3fa',
    '--secondary-deep': '#b9c9de',
    '--secondary-ink': '#22324a',
    '--good': '#2f8f1a',
    '--miss': '#f5961e',
    '--out': '#e03228',
    // Rhythm "Good" grade: its own token so a theme's accent can't match Perfect or Extra.
    '--grade-good': '#2f74d0',
    // Rhythm extra taps: a colour no grade, tap dot or accent uses in any theme.
    '--extra': '#8a3fd1',
    '--scrim': 'rgba(34, 50, 74, 0.45)',
    '--rank-gold': '#f2b705',
    '--rank-blue': '#3b8ee8',
    '--rank-teal': '#17a398',
    '--rank-orange': '#f08a24',
    '--rank-grey': '#9aa4b2',
    '--sticker-ink': '#22324a',
    '--font-read': 'Andika, "Chalkboard SE", system-ui, sans-serif',
    '--font-display': 'Fredoka, "Chalkboard SE", ui-rounded, system-ui, sans-serif',
    '--radius': '18px',
    '--radius-btn': '16px',
    '--border': '3px',
    // Red margin line and blue rules; --margin-x is the layout's margin width (app.css).
    '--frame-bg': [
      'linear-gradient(90deg, transparent 0 var(--margin-x), var(--margin) 0 calc(var(--margin-x) + 2px), transparent 0) fixed',
      'repeating-linear-gradient(to bottom, transparent 0 39px, var(--rule) 39px 41px) fixed',
      'var(--bg)',
    ].join(', '),
    '--btn-bevel': 'inset 0 0 0 transparent',
    '--soft': '1',
    '--radius-pill': '99px',
    '--radius-small': '12px',
    '--radius-knob': '50%',
    '--sticker-tilt': '-8deg',
    '--sparkle': '#f2b705',
    '--sparkle-display': 'none',
  },
  sticker: {
    face: `<path d="${SCALLOP_PATH}"/>`,
    ring: '<circle cx="50" cy="50" r="34"/>',
  },
  overscroll,
};
