/**
 * Raster scoring shared by drawing games (from Trace Time).
 *
 * The target shape and the ink are each rasterized twice at a reduced scale:
 * as drawn, and widened by a tolerance band. Then
 *   coverage  = target pixels reached by the widened ink ÷ target pixels
 *   precision = ink pixels inside the widened target ÷ ink pixels
 * The mask functions are pure (RGBA arrays in, numbers out) so they run in tests
 * without a canvas.
 */

/** Scoring resolution relative to CSS pixels; keeps Done under one frame budget. */
export const RASTER_SCALE = 0.35;

/** Alpha above this counts as "on" (antialiased edges below it are ignored). */
const ALPHA_ON = 110;

/**
 * @param {{target: ArrayLike<number>, targetBand: ArrayLike<number>, ink: ArrayLike<number>, inkBand: ArrayLike<number>}} masks
 *   RGBA pixel arrays of equal length
 * @returns {{coverage:number, precision:number, missed:Uint8Array, outside:Uint8Array}}
 *   `missed` / `outside` hold 1 per pixel for the feedback overlay
 */
export function compareMasks({ target, targetBand, ink, inkBand }) {
  const pixels = target.length / 4;
  if (![targetBand, ink, inkBand].every((m) => m.length === target.length)) {
    throw new RangeError('compareMasks: masks must be the same size');
  }
  const missed = new Uint8Array(pixels);
  const outside = new Uint8Array(pixels);
  let targetCount = 0;
  let reached = 0;
  let inkCount = 0;
  let inside = 0;
  for (let p = 0, a = 3; p < pixels; p++, a += 4) {
    if (target[a] > ALPHA_ON) {
      targetCount++;
      if (inkBand[a] > ALPHA_ON) reached++;
      else missed[p] = 1;
    }
    if (ink[a] > ALPHA_ON) {
      inkCount++;
      if (targetBand[a] > ALPHA_ON) inside++;
      else outside[p] = 1;
    }
  }
  return {
    coverage: targetCount ? reached / targetCount : 0,
    precision: inkCount ? inside / inkCount : 0,
    missed,
    outside,
  };
}

/**
 * 0–100 from coverage and precision. Coverage counts a little more (power 1.2);
 * either side at or above its goal counts as full.
 * @param {{coverage:number, precision:number}} result
 * @param {{coverageGoal?:number, precisionGoal?:number}} [goals]
 */
export function coverageScore({ coverage, precision }, { coverageGoal = 0.95, precisionGoal = 0.93 } = {}) {
  const cov = Math.min(1, coverage / coverageGoal) ** 1.2;
  const prec = Math.min(1, precision / precisionGoal);
  return Math.round(100 * cov * prec);
}

/**
 * Draws into an offscreen canvas at `scale` and returns its RGBA pixels.
 * @param {number} width CSS px
 * @param {number} height CSS px
 * @param {(ctx: CanvasRenderingContext2D) => void} draw draws in CSS px
 * @param {number} [scale]
 */
export function rasterize(width, height, draw, scale = RASTER_SCALE) {
  const { canvas, ctx } = scaledCanvas(width, height, scale);
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  draw(ctx);
  return ctx.getImageData(0, 0, canvas.width, canvas.height).data;
}

/**
 * Paints the feedback overlay (missed and outside pixels) onto `ctx`, stretched
 * back to CSS size. Colours are theme token values.
 * @param {CanvasRenderingContext2D} ctx target, transform in CSS px
 * @param {{missed:Uint8Array, outside:Uint8Array}} result from compareMasks
 * @param {{width:number, height:number, colors:{missed:string, outside:string}, scale?:number}} opts
 */
export function paintOverlay(ctx, { missed, outside }, { width, height, colors, scale = RASTER_SCALE }) {
  ctx.save();
  ctx.globalAlpha = 0.8;
  ctx.imageSmoothingEnabled = true;
  for (const [mask, color] of [[missed, colors.missed], [outside, colors.outside]]) {
    const layer = maskLayer(mask, color, { width, height, scale });
    ctx.drawImage(layer, 0, 0, layer.width, layer.height, 0, 0, width, height);
  }
  ctx.restore();
}

function maskLayer(mask, color, { width, height, scale }) {
  const { canvas, ctx } = scaledCanvas(width, height, scale);
  const img = ctx.createImageData(canvas.width, canvas.height);
  for (let p = 0; p < mask.length; p++) if (mask[p]) img.data[p * 4 + 3] = 255;
  ctx.putImageData(img, 0, 0);
  // Tint the mask with the theme colour without parsing the colour string.
  ctx.globalCompositeOperation = 'source-in';
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  return canvas;
}

function scaledCanvas(width, height, scale) {
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.ceil(width * scale));
  canvas.height = Math.max(1, Math.ceil(height * scale));
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('Canvas 2D is not available');
  return { canvas, ctx };
}

/**
 * Strokes a polyline with round caps. A single point still leaves a dot.
 * @param {CanvasRenderingContext2D} ctx
 * @param {{x:number,y:number}[]} points
 * @param {{width:number, color:string}} pen
 */
export function strokePath(ctx, points, { width, color }) {
  if (!points.length) return;
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(points[0].x, points[0].y);
  ctx.lineTo(points[0].x + 0.01, points[0].y);
  for (const p of points) ctx.lineTo(p.x, p.y);
  ctx.stroke();
}
