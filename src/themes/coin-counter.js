/**
 * Decides when a tapped block gives a coin: about once every 10 taps, counted
 * across all blocks. Each gap is drawn again after a coin, between MIN_GAP and
 * MAX_GAP taps, so coins feel a little random but never too rare.
 */
export const MIN_GAP = 8;
export const MAX_GAP = 12;

/**
 * @param {() => number} [random] returns [0, 1); Math.random in the app, fixed in tests
 */
export function createCoinCounter(random = Math.random) {
  const drawGap = () => MIN_GAP + Math.floor(random() * (MAX_GAP - MIN_GAP + 1));
  let gap = drawGap();
  let taps = 0;

  /** Counts one block tap; true when this tap gives a coin. */
  function tap() {
    taps += 1;
    if (taps < gap) return false;
    taps = 0;
    gap = drawGap();
    return true;
  }

  return { tap };
}
