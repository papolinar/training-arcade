/**
 * Easter-egg scenes past the top and bottom of the stage. They are real page
 * content (iOS paints only the plain background colour during a rubber-band
 * bounce, so anything outside the page never shows). The page rests on the
 * stage; dragging past its ends reveals a scene, and letting go springs back.
 * Rounds hide the scenes (CSS, `body.playing`), so they never move a round.
 *
 * @typedef {{background:string, art:string}} OverscrollScene
 * @typedef {{above:OverscrollScene, below:OverscrollScene}} Overscroll
 */
import { h, prefersReducedMotion } from '../dom.js';

const SETTLE_MS = 160;

/**
 * Where the page should spring back to, or null when only stage shows.
 * @param {number} scrollY
 * @param {{top:number, height:number, viewport:number}} stage
 */
export function snapTarget(scrollY, { top, height, viewport }) {
  const lowest = top + Math.max(0, height - viewport);
  if (scrollY < top - 1) return top;
  if (scrollY > lowest + 1) return lowest;
  return null;
}

const stageEl = () => document.getElementById('stage');

/** Scrolls so the stage's top sits at the top of the screen. */
export function showStage() {
  window.scrollTo(0, stageEl()?.offsetTop ?? 0);
}

/**
 * @param {Overscroll} overscroll
 * @returns {() => void} unmount
 */
export function mountOverscroll(overscroll) {
  const stage = stageEl();
  const [above, below] = ['above', 'below'].map((side) => h('div', {
    class: `overscroll ${side}`,
    'aria-hidden': 'true',
    'data-testid': `overscroll-${side}`,
    style: { background: overscroll[side].background },
    svg: overscroll[side].art,
  }));
  stage.before(above);
  stage.after(below);
  showStage();

  let touching = false;
  let timer = 0;

  function springBack() {
    if (touching || document.body.classList.contains('playing')) return;
    const target = snapTarget(window.scrollY, { top: stage.offsetTop, height: stage.offsetHeight, viewport: window.innerHeight });
    if (target != null) window.scrollTo({ top: target, behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
  }
  // Waits for scrolling (and iOS momentum) to stop before springing back.
  const settle = () => {
    clearTimeout(timer);
    timer = setTimeout(springBack, SETTLE_MS);
  };
  const onTouchStart = () => { touching = true; clearTimeout(timer); };
  const onTouchEnd = () => { touching = false; settle(); };

  window.addEventListener('scroll', settle, { passive: true });
  window.addEventListener('touchstart', onTouchStart, { passive: true });
  window.addEventListener('touchend', onTouchEnd, { passive: true });
  window.addEventListener('touchcancel', onTouchEnd, { passive: true });
  return () => {
    clearTimeout(timer);
    window.removeEventListener('scroll', settle);
    window.removeEventListener('touchstart', onTouchStart);
    window.removeEventListener('touchend', onTouchEnd);
    window.removeEventListener('touchcancel', onTouchEnd);
    above.remove();
    below.remove();
    showStage();
  };
}
