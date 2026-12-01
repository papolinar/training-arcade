import { h } from '../dom.js';

/** Progress bar with an "N of M done" label. */
export function progressBar(done, total, { label = `${done} of ${total} done` } = {}) {
  const pct = total ? Math.round((done / total) * 100) : 0;
  return h('div', {
    class: 'progress',
    role: 'progressbar',
    'aria-valuemin': 0,
    'aria-valuemax': total,
    'aria-valuenow': done,
    'aria-label': label,
  },
  h('div', { class: 'track' }, h('div', { class: 'fill', style: { width: `${pct}%` } })),
  label ? h('span', { class: 'label', 'data-testid': 'progress-label' }, label) : null);
}
