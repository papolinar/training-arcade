/**
 * Coloured-pencil brush: soft round dabs filled with a paper-grain texture.
 * Dabs are spaced a quarter of the width apart, so about four overlap at any
 * point; each dab's alpha is chosen so four of them add up to the target
 * opacity. Apple Pencil pressure sets that opacity. The grain pattern is
 * anchored to the page, so it stays put like the tooth of real paper.
 * The eraser cuts the ink away along a solid round line.
 */
import { createRng } from '../../core/rng.js';
import { paintLine } from '../../core/draw/surface.js';
import { OPACITY } from './content.js';

const DABS_PER_WIDTH = 4;
const GRAIN_TILE = 64;
const GRAIN_SEED = 0x5eed;
const GRAIN_FLOOR = 0.35;

/** Opacity for one point: pressure only counts for the Pencil. */
export function opacityFor(pointerType, pressure) {
  if (pointerType !== 'pen') return OPACITY.fixed;
  return Math.min(1, Math.max(OPACITY.min, OPACITY.min + OPACITY.perPressure * (pressure || 0)));
}

/** Per-dab alpha so `overlap` dabs stacked reach `target`. */
export const dabAlpha = (target, overlap = DABS_PER_WIDTH) => 1 - (1 - target) ** (1 / overlap);

/** Grain alpha values 0–255 for one tile (seeded, lightly smoothed). */
export function grainTile(size = GRAIN_TILE, seed = GRAIN_SEED) {
  const rng = createRng(seed);
  const raw = Float32Array.from({ length: size * size }, () => rng.next());
  const out = new Uint8ClampedArray(size * size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const at = (dx, dy) => raw[((y + dy + size) % size) * size + ((x + dx + size) % size)];
      const v = 0.5 * at(0, 0) + 0.125 * (at(1, 0) + at(-1, 0) + at(0, 1) + at(0, -1));
      out[y * size + x] = Math.round(255 * (GRAIN_FLOOR + (1 - GRAIN_FLOOR) * v));
    }
  }
  return out;
}

function hexToRgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/**
 * @param {{ unitsToPx: () => number }} opts page units → CSS px for the current page size
 * @returns {import('../../core/draw/surface.js').StrokePainter}
 */
export function createPencilPainter({ unitsToPx }) {
  const grain = grainTile();
  const patterns = new WeakMap();
  const carries = new WeakMap();

  function patternFor(ctx, hex) {
    if (!patterns.has(ctx)) patterns.set(ctx, new Map());
    const cache = patterns.get(ctx);
    if (!cache.has(hex)) {
      const tile = document.createElement('canvas');
      tile.width = GRAIN_TILE;
      tile.height = GRAIN_TILE;
      const tctx = tile.getContext('2d');
      const img = tctx.createImageData(GRAIN_TILE, GRAIN_TILE);
      const [r, g, b] = hexToRgb(hex);
      // Spread the grain over the dab stack too, or four overlapping dabs would fill it in.
      for (let i = 0; i < grain.length; i++) {
        img.data.set([r, g, b, Math.round(255 * dabAlpha(grain[i] / 255))], i * 4);
      }
      tctx.putImageData(img, 0, 0);
      cache.set(hex, ctx.createPattern(tile, 'repeat'));
    }
    return cache.get(hex);
  }

  function dab(ctx, x, y, radius, alpha) {
    ctx.globalAlpha = alpha;
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fill();
  }

  function paintPencil(ctx, stroke, from) {
    const { points, style, type } = stroke;
    const width = style.width * unitsToPx();
    const radius = width / 2;
    const spacing = Math.max(1, width / DABS_PER_WIDTH);
    const alphaAt = (p) => dabAlpha(opacityFor(type, p));
    ctx.save();
    ctx.fillStyle = patternFor(ctx, style.color);
    let carry;
    let start;
    if (from === 0) {
      dab(ctx, points[0].x, points[0].y, radius, alphaAt(points[0].p));
      carry = 0;
      start = 1;
    } else {
      carry = carries.get(stroke) ?? 0;
      start = from;
    }
    for (let i = start; i < points.length; i++) {
      const a = points[i - 1];
      const b = points[i];
      const seg = Math.hypot(b.x - a.x, b.y - a.y);
      let t = spacing - carry;
      while (t <= seg) {
        const f = t / seg;
        dab(ctx, a.x + (b.x - a.x) * f, a.y + (b.y - a.y) * f, radius, alphaAt(a.p + (b.p - a.p) * f));
        t += spacing;
      }
      carry = seg - (t - spacing);
    }
    carries.set(stroke, carry);
    ctx.restore();
  }

  function paintEraser(ctx, stroke, from) {
    ctx.save();
    ctx.globalCompositeOperation = 'destination-out';
    paintLine(ctx, { ...stroke, style: { width: stroke.style.width * unitsToPx(), color: 'black' } }, from);
    ctx.restore();
  }

  return (ctx, stroke, from) => {
    if (stroke.style.tool === 'eraser') paintEraser(ctx, stroke, from);
    else paintPencil(ctx, stroke, from);
  };
}
