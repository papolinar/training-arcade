/**
 * Geometry for the colouring pictures. Every region is a closed polygon in
 * page units (a square page, 0–1000 on both axes). Curvy shapes are sampled
 * into polygons here, so pictures stay pure data that tests can check in Node
 * and the page can draw (or export as SVG path data) without Path2D.
 */

/** Page size in units; the page is drawn square. */
export const PAGE = 1000;

/** @typedef {[number, number]} Pt */

/**
 * @param {number} cx @param {number} cy @param {number} rx @param {number} ry
 * @param {number} [steps]
 * @returns {Pt[]}
 */
export function ellipse(cx, cy, rx, ry, steps = 64) {
  return Array.from({ length: steps }, (_, i) => {
    const a = (i / steps) * Math.PI * 2;
    return [cx + rx * Math.cos(a), cy + ry * Math.sin(a)];
  });
}

export const circle = (cx, cy, r, steps = 48) => ellipse(cx, cy, r, r, steps);

/** @returns {Pt[]} */
export const rect = (x, y, w, h) => [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];

/**
 * Closed Catmull-Rom curve through the control points.
 * @param {Pt[]} controls
 * @param {number} [perSegment]
 * @returns {Pt[]}
 */
export function smooth(controls, perSegment = 10) {
  const n = controls.length;
  const out = [];
  for (let i = 0; i < n; i++) {
    const p0 = controls[(i - 1 + n) % n];
    const p1 = controls[i];
    const p2 = controls[(i + 1) % n];
    const p3 = controls[(i + 2) % n];
    for (let s = 0; s < perSegment; s++) {
      const t = s / perSegment;
      const t2 = t * t;
      const t3 = t2 * t;
      const at = (k) => 0.5 * ((2 * p1[k]) + (-p0[k] + p2[k]) * t + (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * t2
        + (-p0[k] + 3 * p1[k] - 3 * p2[k] + p3[k]) * t3);
      out.push([at(0), at(1)]);
    }
  }
  return out;
}

/** Five-point star. @returns {Pt[]} */
export function star(cx, cy, outer, inner, points = 5) {
  return Array.from({ length: points * 2 }, (_, i) => {
    const r = i % 2 ? inner : outer;
    const a = (i / (points * 2)) * Math.PI * 2 - Math.PI / 2;
    return [cx + r * Math.cos(a), cy + r * Math.sin(a)];
  });
}

/** Heart from the classic parametric curve, `size` ≈ half its width. @returns {Pt[]} */
export function heart(cx, cy, size, steps = 96) {
  const k = size / 16;
  return Array.from({ length: steps }, (_, i) => {
    const t = (i / steps) * Math.PI * 2;
    const x = 16 * Math.sin(t) ** 3;
    const y = 13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t);
    return [cx + x * k, cy - y * k];
  });
}

/**
 * The run of `points` (a closed outline) above `y`, closed by a straight edge:
 * a cap that shares its curve with the shape it sits on.
 */
export function capAbove(points, y) {
  const start = points.findIndex((p, i) => p[1] <= y && points[(i - 1 + points.length) % points.length][1] > y);
  if (start < 0) throw new RangeError('capAbove: the outline never crosses y');
  const out = [];
  for (let k = 0; k < points.length; k++) {
    const p = points[(start + k) % points.length];
    if (p[1] > y) break;
    out.push(p);
  }
  return out;
}

/** Even-odd point-in-polygon test. */
export function insidePolygon(x, y, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i];
    const [xj, yj] = poly[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

function distanceToSegment(x, y, [ax, ay], [bx, by]) {
  const dx = bx - ax;
  const dy = by - ay;
  const len2 = dx * dx + dy * dy;
  const t = len2 ? Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / len2)) : 0;
  return Math.hypot(x - (ax + t * dx), y - (ay + t * dy));
}

/** Distance from a point to a polygon's edge (closed) or a polyline (open). */
export function distanceToEdge(x, y, points, closed = true) {
  let best = Infinity;
  const last = closed ? points.length : points.length - 1;
  for (let i = 0; i < last; i++) best = Math.min(best, distanceToSegment(x, y, points[i], points[(i + 1) % points.length]));
  return best;
}

/**
 * Which region a page point belongs to, as drawn: later regions cover earlier
 * ones; outlines and marks cover regions. 0 = not in any visible region.
 * @param {import('./content.js').Picture} picture
 */
export function labelAt(picture, x, y) {
  const half = picture.outline / 2;
  const { regions } = picture;
  for (let i = 0; i < regions.length; i++) {
    const hidden = regions.slice(i + 1).some((later) => insidePolygon(x, y, later.points));
    if (!hidden && distanceToEdge(x, y, regions[i].points) <= half) return 0;
  }
  for (const mark of picture.marks) if (onMark(x, y, mark, 0)) return 0;
  for (let i = picture.regions.length - 1; i >= 0; i--) {
    if (insidePolygon(x, y, picture.regions[i].points)) return i + 1;
  }
  return 0;
}

/** True when the point is on a mark (line or dot) widened by `extra` units. */
export function onMark(x, y, mark, extra) {
  if (mark.dot) return Math.hypot(x - mark.dot[0], y - mark.dot[1]) <= mark.dot[2] + extra;
  return distanceToEdge(x, y, mark.line, false) <= mark.width / 2 + extra;
}

/** SVG path data for a closed polygon (for previews and debugging). */
export const toSvgPath = (points) => `M${points.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join('L')}Z`;
