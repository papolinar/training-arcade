/**
 * Colouring habits, all pure (numbers and arrays in, numbers out):
 *   edge first     – a region's first strokes hug its border
 *   same direction – strokes run mostly parallel, without back-and-forth scribbling
 *   no gaps        – no white holes bigger than 1 % of a region
 * Strokes are point lists in page units. The page is described by a label grid:
 * which region each cell shows (0 = none) and how far each cell is from a region border.
 */
import { HABITS, LIVE, TIPS } from './content.js';

/**
 * @typedef {{x:number, y:number}} P
 * @typedef {{w:number, h:number, unitsPerCell:number, labels:Uint8Array, dist:Float32Array, regionCells:number[], regionBorder:number[]}} Grid
 *   `dist` in page units; `regionCells[i]` = cells of region i + 1; `regionBorder[i]` its border length in page units
 */

/**
 * Builds a grid from per-cell labels. Distance is to the nearest cell whose
 * label differs (two-pass 3-4 chamfer), so it works inside regions and outside the picture.
 * @param {Uint8Array} labels
 * @param {number} w @param {number} h @param {number} unitsPerCell
 * @param {number} regionCount
 * @returns {Grid}
 */
export function buildGrid(labels, w, h, unitsPerCell, regionCount) {
  const big = 1e9;
  const d = new Float32Array(w * h).fill(big);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      const l = labels[i];
      if ((x > 0 && labels[i - 1] !== l) || (x < w - 1 && labels[i + 1] !== l)
        || (y > 0 && labels[i - w] !== l) || (y < h - 1 && labels[i + w] !== l)) d[i] = 0;
    }
  }
  const relax = (i, j, cost) => { if (d[j] + cost < d[i]) d[i] = d[j] + cost; };
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      if (x > 0) relax(i, i - 1, 3);
      if (y > 0) {
        relax(i, i - w, 3);
        if (x > 0) relax(i, i - w - 1, 4);
        if (x < w - 1) relax(i, i - w + 1, 4);
      }
    }
  }
  for (let y = h - 1; y >= 0; y--) {
    for (let x = w - 1; x >= 0; x--) {
      const i = y * w + x;
      if (x < w - 1) relax(i, i + 1, 3);
      if (y < h - 1) {
        relax(i, i + w, 3);
        if (x < w - 1) relax(i, i + w + 1, 4);
        if (x > 0) relax(i, i + w - 1, 4);
      }
    }
  }
  const dist = new Float32Array(w * h);
  for (let i = 0; i < d.length; i++) dist[i] = (d[i] / 3) * unitsPerCell;
  const regionCells = new Array(regionCount).fill(0);
  const regionBorder = new Array(regionCount).fill(0);
  labels.forEach((l, i) => {
    if (!l) return;
    regionCells[l - 1]++;
    if (d[i] === 0) regionBorder[l - 1] += unitsPerCell;
  });
  return { w, h, unitsPerCell, labels, dist, regionCells, regionBorder };
}

/** Cell lookup for a page point; outside the grid counts as label 0, far away. */
export function cellAt(grid, x, y) {
  const cx = Math.floor(x / grid.unitsPerCell);
  const cy = Math.floor(y / grid.unitsPerCell);
  if (cx < 0 || cy < 0 || cx >= grid.w || cy >= grid.h) return { label: 0, dist: Infinity };
  const i = cy * grid.w + cx;
  return { label: grid.labels[i], dist: grid.dist[i] };
}

const lengthOf = (points) => {
  let len = 0;
  for (let i = 1; i < points.length; i++) len += Math.hypot(points[i].x - points[i - 1].x, points[i].y - points[i - 1].y);
  return len;
};

/** Points spaced about `step` apart along the stroke (keeps the ends). */
export function resample(points, step) {
  if (points.length < 2) return points.slice();
  const out = [points[0]];
  let carry = 0;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1];
    const b = points[i];
    const seg = Math.hypot(b.x - a.x, b.y - a.y);
    let t = step - carry;
    while (t <= seg) {
      out.push({ x: a.x + ((b.x - a.x) * t) / seg, y: a.y + ((b.y - a.y) * t) / seg });
      t += step;
    }
    carry = seg - (t - step);
  }
  const last = points[points.length - 1];
  const tail = out[out.length - 1];
  if (Math.hypot(last.x - tail.x, last.y - tail.y) > step / 4) out.push(last);
  return out;
}

/**
 * Angle spread and back-and-forth reversals of a set of strokes.
 * spread: 1 − length-weighted resultant of doubled segment angles (0 = all parallel, ~1 = every way);
 * a stroke going right and one going left count as the same direction.
 * @param {P[][]} strokes
 * @returns {{spread:number, reversals:number, length:number, reversalsPer100:number}}
 */
export function directionStats(strokes, step = HABITS.sampleStep) {
  let sx = 0;
  let sy = 0;
  let length = 0;
  let reversals = 0;
  for (const stroke of strokes) {
    const pts = resample(stroke, step);
    let prev = null;
    for (let i = 1; i < pts.length; i++) {
      const dx = pts[i].x - pts[i - 1].x;
      const dy = pts[i].y - pts[i - 1].y;
      const len = Math.hypot(dx, dy);
      if (!len) continue;
      const a = Math.atan2(dy, dx) * 2;
      sx += Math.cos(a) * len;
      sy += Math.sin(a) * len;
      length += len;
      const v = { x: dx / len, y: dy / len };
      if (prev && v.x * prev.x + v.y * prev.y < HABITS.reversalCos) reversals++;
      prev = v;
    }
  }
  return {
    spread: length ? 1 - Math.hypot(sx, sy) / length : 0,
    reversals,
    length,
    reversalsPer100: length ? (reversals * 100) / length : 0,
  };
}

/** The region most of a stroke's points fall in (0 when mostly outside every region). */
export function regionOf(grid, points) {
  const counts = new Map();
  for (const p of points) {
    const { label } = cellAt(grid, p.x, p.y);
    if (label) counts.set(label, (counts.get(label) ?? 0) + 1);
  }
  let best = 0;
  let most = 0;
  for (const [label, n] of counts) if (n > most) [best, most] = [label, n];
  return best;
}

/** Share of the ink (by length) within `near` units of a border. */
export function nearFraction(grid, strokes, near) {
  let total = 0;
  let n = 0;
  for (const stroke of strokes) {
    for (const p of resample(stroke, HABITS.sampleStep)) {
      total++;
      if (cellAt(grid, p.x, p.y).dist <= near) n++;
    }
  }
  return total ? n / total : 0;
}

/**
 * Groups strokes by region (in order) and marks each region's first strokes:
 * as much ink as it takes to go once round `edgePerimeterShare` of its border (at least one stroke).
 * @param {Grid} grid @param {P[][]} strokes
 * @returns {Map<number, {strokes:P[][], first:P[][]}>}
 */
export function strokesByRegion(grid, strokes) {
  const groups = new Map();
  for (const stroke of strokes) {
    const label = regionOf(grid, stroke);
    if (!label) continue;
    if (!groups.has(label)) groups.set(label, { strokes: [], first: [] });
    groups.get(label).strokes.push(stroke);
  }
  for (const [label, group] of groups) {
    const enough = grid.regionBorder[label - 1] * HABITS.edgePerimeterShare;
    let sum = 0;
    for (const s of group.strokes) {
      group.first.push(s);
      sum += lengthOf(s);
      if (sum >= enough) break;
    }
  }
  return groups;
}

/**
 * Edge first: passes when at least half the coloured regions started along their border.
 * @param {Grid} grid @param {P[][]} strokes @param {number} near units
 */
export function edgeFirst(grid, strokes, near) {
  const groups = strokesByRegion(grid, strokes);
  let passed = 0;
  for (const { first } of groups.values()) {
    if (nearFraction(grid, first, near) >= HABITS.edgeNearFraction) passed++;
  }
  return { passed: groups.size > 0 && passed * 2 >= groups.size, regions: groups.size, regionsPassed: passed };
}

/**
 * Same direction, judged on the filling strokes (edge-first strokes go round
 * the border on purpose). Spread is averaged per region, weighted by ink length.
 * @param {Grid} grid @param {P[][]} strokes
 */
export function sameDirection(grid, strokes) {
  const groups = strokesByRegion(grid, strokes);
  let weighted = 0;
  let length = 0;
  let reversals = 0;
  for (const { strokes: all, first } of groups.values()) {
    const fill = all.length > first.length ? all.slice(first.length) : all;
    const stats = directionStats(fill);
    weighted += stats.spread * stats.length;
    length += stats.length;
    reversals += stats.reversals;
  }
  const spread = length ? weighted / length : 0;
  const reversalsPer100 = length ? (reversals * 100) / length : 0;
  return {
    passed: length > 0 && spread <= HABITS.maxSpread && reversalsPer100 <= HABITS.maxReversalsPer100,
    spread,
    reversalsPer100,
  };
}

/**
 * White holes: connected uncoloured cells inside a region, at least `gapFringe`
 * units from its border, that add up to `gapFraction` of the region.
 * @param {Grid} grid
 * @param {Uint8Array} missed 1 per cell that is in a region and has no ink
 * @returns {{region:number, cells:number, x:number, y:number, r:number}[]} centre and radius in page units
 */
export function findGaps(grid, missed) {
  const { w, h, labels, dist, regionCells, unitsPerCell } = grid;
  const seen = new Uint8Array(w * h);
  const gaps = [];
  const stack = [];
  const candidate = (i) => missed[i] && labels[i] && dist[i] > HABITS.gapFringe;
  for (let start = 0; start < w * h; start++) {
    if (seen[start] || !candidate(start)) continue;
    const label = labels[start];
    let cells = 0;
    let minX = w;
    let minY = h;
    let maxX = 0;
    let maxY = 0;
    seen[start] = 1;
    stack.push(start);
    while (stack.length) {
      const i = stack.pop();
      const x = i % w;
      const y = (i - x) / w;
      cells++;
      minX = Math.min(minX, x); maxX = Math.max(maxX, x);
      minY = Math.min(minY, y); maxY = Math.max(maxY, y);
      for (const j of [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, y > 0 ? i - w : -1, y < h - 1 ? i + w : -1]) {
        if (j >= 0 && !seen[j] && labels[j] === label && candidate(j)) {
          seen[j] = 1;
          stack.push(j);
        }
      }
    }
    if (cells >= regionCells[label - 1] * HABITS.gapFraction) {
      gaps.push({
        region: label,
        cells,
        x: ((minX + maxX + 1) / 2) * unitsPerCell,
        y: ((minY + maxY + 1) / 2) * unitsPerCell,
        r: (Math.max(maxX - minX, maxY - minY) / 2 + 1) * unitsPerCell,
      });
    }
  }
  return gaps;
}

/**
 * All three habits for a finished picture.
 * @param {{grid: Grid, strokes: P[][], missed: Uint8Array, brushWidth: number}} input pencil strokes only (no eraser)
 */
export function evaluateHabits({ grid, strokes, missed, brushWidth }) {
  const near = brushWidth / 2 + HABITS.edgeSlack;
  const edge = edgeFirst(grid, strokes, near);
  const direction = sameDirection(grid, strokes);
  const gaps = findGaps(grid, missed);
  return {
    edge: edge.passed,
    smooth: direction.passed,
    noGaps: gaps.length === 0,
    gaps,
    stats: { spread: direction.spread, reversalsPer100: direction.reversalsPer100, edgeRegions: edge.regionsPassed },
  };
}

export const habitsPassed = (habits) => [habits.edge, habits.smooth, habits.noGaps].filter(Boolean).length;

/**
 * Live coaching: call `afterStroke` with every pencil stroke so far; returns a
 * tip the first time a habit is badly off, then never again for that habit.
 * @param {{grid: () => Grid|null, brushWidth: number}} opts
 */
export function createCoach({ grid, brushWidth }) {
  const given = new Set();
  const startedRegions = new Set();
  return {
    /** @param {P[][]} strokes pencil strokes in order, the newest last */
    afterStroke(strokes) {
      const g = grid();
      const newest = strokes[strokes.length - 1];
      if (!g || !newest) return null;
      if (!given.has('scribble')) {
        const stats = directionStats(strokes);
        if (stats.length >= LIVE.scribbleMinLength && stats.reversalsPer100 >= LIVE.scribbleReversalsPer100) {
          given.add('scribble');
          return TIPS.scribble;
        }
      }
      const label = regionOf(g, newest);
      if (label && !startedRegions.has(label)) {
        startedRegions.add(label);
        const near = brushWidth / 2 + HABITS.edgeSlack;
        if (!given.has('edge') && nearFraction(g, [newest], near) < LIVE.edgeNearFraction) {
          given.add('edge');
          return TIPS.edge;
        }
      }
      return null;
    },
  };
}
