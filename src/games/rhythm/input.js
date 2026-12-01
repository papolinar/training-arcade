/**
 * Tap input: pointerdown on the pad, or any key on a hardware keyboard.
 * Reports the event's `timeStamp` so the caller can map it onto the audio clock.
 */

const IGNORED_KEYS = new Set(['Tab', 'Escape', 'Shift', 'Control', 'Alt', 'Meta', 'CapsLock']);

/**
 * @param {HTMLElement} pad
 * @param {(timeStamp:number) => void} onTap
 * @returns {() => void} stop listening
 */
export function listenForTaps(pad, onTap) {
  const onPointer = (e) => {
    if (e.button > 0) return;
    e.preventDefault();
    onTap(e.timeStamp);
  };
  const onKey = (e) => {
    if (e.repeat || e.metaKey || e.ctrlKey || e.altKey || IGNORED_KEYS.has(e.key)) return;
    if (e.target instanceof Element && e.target.closest('input, textarea, select')) return;
    // Space and Enter would otherwise press whatever button has focus.
    e.preventDefault();
    onTap(e.timeStamp);
  };
  pad.addEventListener('pointerdown', onPointer);
  document.addEventListener('keydown', onKey);
  return () => {
    pad.removeEventListener('pointerdown', onPointer);
    document.removeEventListener('keydown', onKey);
  };
}
