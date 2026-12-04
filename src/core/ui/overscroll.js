/**
 * Easter-egg scenes past the top and bottom of the page. On iPad and iPhone the
 * page rubber-bands when pulled past either end; these panels sit just outside
 * the page there, so they show only during that pull.
 *
 * Above: absolute, above the document's top edge (negative overflow never scrolls).
 * Below: fixed, just under the viewport, so it never adds to the page's scroll height.
 * Both ignore taps and hold only the theme's own trusted SVG.
 *
 * @typedef {{background:string, art:string}} OverscrollScene
 * @typedef {{above:OverscrollScene, below:OverscrollScene}} Overscroll
 */
import { h } from '../dom.js';

/**
 * @param {Overscroll} overscroll
 * @returns {() => void} unmount
 */
export function mountOverscroll(overscroll) {
  const panels = ['above', 'below'].map((side) => h('div', {
    class: `overscroll ${side}`,
    'aria-hidden': 'true',
    'data-testid': `overscroll-${side}`,
    style: { background: overscroll[side].background },
    svg: overscroll[side].art,
  }));
  document.body.append(...panels);
  return () => { for (const panel of panels) panel.remove(); };
}
