import { h } from '../dom.js';
import { button } from './button.js';

/**
 * Opens a modal layer. Tapping the backdrop or pressing Escape closes it.
 * @param {HTMLElement} content
 * @param {{onClose?:Function}} [opts]
 * @returns {{close:Function, el:HTMLElement}}
 */
export function openModal(content, { onClose } = {}) {
  const layer = h('div', { class: 'modal' }, content);
  let closed = false;
  const onKey = (e) => { if (e.key === 'Escape') close(); };
  function close() {
    if (closed) return;
    closed = true;
    document.removeEventListener('keydown', onKey);
    layer.remove();
    onClose?.();
  }
  layer.addEventListener('click', (e) => { if (e.target === layer) close(); });
  document.addEventListener('keydown', onKey);
  document.body.append(layer);
  return { close, el: layer };
}

/**
 * Yes/no question. Resolves true on yes.
 * @param {{title:string, text:string, yes:string, no?:string}} opts
 */
export function confirmDialog({ title, text, yes, no = 'Cancel' }) {
  return new Promise((resolve) => {
    let answer = false;
    const box = h('div', { class: 'sheet confirm', role: 'alertdialog', 'aria-modal': 'true', 'aria-labelledby': 'confirm-title' },
      h('h2', { id: 'confirm-title' }, title),
      h('p', null, text),
      h('div', { class: 'row' },
        button({ label: no, variant: 'secondary', testid: 'confirm-no', onClick: () => modal.close() }),
        button({ label: yes, testid: 'confirm-yes', onClick: () => { answer = true; modal.close(); } })));
    const modal = openModal(box, { onClose: () => resolve(answer) });
    box.querySelector('[data-testid="confirm-no"]').focus();
  });
}
