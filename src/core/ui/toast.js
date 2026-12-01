import { h } from '../dom.js';

let current = null;
let timer = null;

/**
 * Shows one toast at a time. With `onTap`, the toast is a button and stays until tapped.
 * @param {string} message
 * @param {{onTap?:Function, duration?:number, testid?:string}} [opts]
 */
export function showToast(message, { onTap, duration = 2200, testid = 'toast' } = {}) {
  hideToast();
  current = onTap
    ? h('button', { type: 'button', class: 'toast', 'data-testid': testid, onclick: () => { hideToast(); onTap(); } }, message)
    : h('div', { class: 'toast', role: 'status', 'data-testid': testid }, message);
  document.body.append(current);
  if (!onTap) timer = setTimeout(hideToast, duration);
  return current;
}

export function hideToast() {
  clearTimeout(timer);
  current?.remove();
  current = null;
}
