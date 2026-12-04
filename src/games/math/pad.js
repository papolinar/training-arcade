/**
 * Big on-screen number pad (1–9, ⌫, 0, ✓) plus hardware keys. Never focuses a
 * native input, so iOS shows no keyboard.
 */
import { h } from '../../core/dom.js';
import { ICONS } from '../../core/ui/icons.js';

const LAYOUT = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'back', '0', 'ok'];

/**
 * @param {{ onDigit(d: string): void, onBack(): void, onOk(): void }} handlers
 * @returns {{ el: HTMLElement, setLocked(locked: boolean): void, dispose(): void }}
 */
export function createPad({ onDigit, onBack, onOk }) {
  const press = { back: onBack, ok: onOk };
  const keys = LAYOUT.map((key) => {
    const isDigit = /^\d$/.test(key);
    return h('button', {
      type: 'button',
      class: `math-key ${isDigit ? 'digit' : key}`,
      'data-testid': `pad-${key}`,
      'aria-label': isDigit ? key : key === 'back' ? 'Delete' : 'Check',
      // pointerdown, not click: fast taps on iPad shouldn't wait for click.
      onpointerdown: (e) => {
        e.preventDefault();
        if (locked) return;
        if (isDigit) onDigit(key);
        else press[key]();
      },
      svg: isDigit ? null : ICONS[key === 'back' ? 'backspace' : 'check'],
    }, isDigit ? key : null);
  });
  let locked = false;

  const onKey = (e) => {
    if (e.repeat || e.metaKey || e.ctrlKey || e.altKey || locked) return;
    if (/^\d$/.test(e.key)) onDigit(e.key);
    else if (e.key === 'Backspace') onBack();
    else if (e.key === 'Enter') onOk();
    else return;
    e.preventDefault();
  };
  document.addEventListener('keydown', onKey);

  return {
    el: h('div', { class: 'math-pad', 'data-testid': 'math-pad' }, keys),
    setLocked(value) {
      locked = value;
      for (const key of keys) key.disabled = value;
    },
    dispose() { document.removeEventListener('keydown', onKey); },
  };
}
