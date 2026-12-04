/**
 * Helpers for theme art generated in code: SVG strings that become CSS
 * `url(data:...)` values. No image files, no network.
 */

/** Wraps SVG markup as a CSS url() value. */
export function svgUrl(svg) {
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
}

/**
 * A pixel grid as SVG. Runs of equal colour on a row become one rect, which keeps
 * the string short. `pixel(x, y)` returns a colour or null (transparent).
 * @param {number} width
 * @param {number} height
 * @param {(x:number, y:number) => string|null} pixel
 */
export function pixelGridSvg(width, height, pixel) {
  const rects = [];
  for (let y = 0; y < height; y++) {
    let x = 0;
    while (x < width) {
      const colour = pixel(x, y);
      let end = x + 1;
      while (end < width && pixel(end, y) === colour) end++;
      if (colour) rects.push(`<rect x="${x}" y="${y}" width="${end - x}" height="1" fill="${colour}"/>`);
      x = end;
    }
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" shape-rendering="crispEdges">${rects.join('')}</svg>`;
}

/**
 * Picks from weighted choices with a 0..1 random number.
 * @param {[string, number][]} weighted [value, weight] pairs
 * @param {number} r
 */
export function weightedPick(weighted, r) {
  const total = weighted.reduce((sum, [, w]) => sum + w, 0);
  let at = r * total;
  for (const [value, weight] of weighted) {
    at -= weight;
    if (at < 0) return value;
  }
  return weighted[weighted.length - 1][0];
}

/** Copies the named tokens from another theme (used for the shared practice-area colours). */
export function pickTokens(tokens, names) {
  return Object.fromEntries(names.map((name) => [name, tokens[name]]));
}

/**
 * Points of a five-point star for an SVG `points` attribute.
 * @param {number} cx
 * @param {number} cy
 * @param {number} outer tip radius
 * @param {number} inner notch radius
 */
export function starPoints(cx, cy, outer, inner) {
  return Array.from({ length: 10 }, (_, i) => {
    const angle = (i / 10) * Math.PI * 2 - Math.PI / 2;
    const r = i % 2 ? inner : outer;
    return `${(cx + r * Math.cos(angle)).toFixed(1)},${(cy + r * Math.sin(angle)).toFixed(1)}`;
  }).join(' ');
}

/** Inline SVG for an overscroll panel: a fixed-size scene that scales to the panel width. */
export const sceneSvg = (width, height, body) => (
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" aria-hidden="true">${body}</svg>`);
