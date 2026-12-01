import { h } from '../dom.js';
import { ICONS } from './icons.js';

const LONG_PRESS_MS = 700;

/**
 * Big button with optional icon. `onLongPress` fires after a 0.7 s hold and
 * swallows the click that follows (used by New World to skip its question).
 * @param {{label?:string, icon?:string, variant?:string, onClick?:Function, onLongPress?:Function,
 *          testid?:string, ariaLabel?:string, optionalLabel?:boolean}} opts
 */
export function button({ label = '', icon, variant = '', onClick, onLongPress, testid, ariaLabel, optionalLabel = false }) {
  const el = h('button', {
    type: 'button',
    class: `btn ${variant}`.trim(),
    'data-testid': testid,
    // The label may be hidden on small screens, so keep it as the accessible name.
    'aria-label': ariaLabel ?? (optionalLabel ? label : null),
    svg: icon ? ICONS[icon] : null,
  }, label ? h('span', { class: optionalLabel ? 'lbl-optional' : null }, label) : null);

  let timer = null;
  let longFired = false;
  if (onLongPress) {
    const cancel = () => {
      clearTimeout(timer);
      el.classList.remove('holding');
    };
    el.addEventListener('pointerdown', () => {
      longFired = false;
      el.classList.add('holding');
      timer = setTimeout(() => {
        longFired = true;
        cancel();
        onLongPress();
      }, LONG_PRESS_MS);
    });
    for (const type of ['pointerup', 'pointerleave', 'pointercancel']) el.addEventListener(type, cancel);
    el.addEventListener('contextmenu', (e) => e.preventDefault());
  }
  el.addEventListener('click', (e) => {
    if (longFired) {
      longFired = false;
      e.preventDefault();
      return;
    }
    onClick?.(e);
  });
  return el;
}
