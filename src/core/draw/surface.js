/**
 * DrawSurface: stacked canvases sized to a host element (device-pixel sharp),
 * with pen / finger stroke capture on the "ink" layer, undo and clear.
 * Used by Writing and Coloring; Spelling reuses it.
 *
 * Coordinates are CSS pixels relative to the host. A stroke is
 * `{ points: {x, y, p}[], style, type }`: `p` is pointer pressure (0–1),
 * `style` is what `pen()` returned when the stroke started, `type` the pointer type.
 */
import { h } from '../dom.js';
import { strokePath } from './raster.js';

const MIN_STEP_PX = 1;

/**
 * @typedef {{x:number, y:number, p:number}} InkPoint
 * @typedef {{points: InkPoint[], style: any, type: string}} Stroke
 * @typedef {(ctx: CanvasRenderingContext2D, stroke: Stroke, from: number) => void} StrokePainter
 *   paints points[from..] (from = 0: the whole stroke; otherwise continue from points[from - 1])
 */

/** Default painter: a round-capped line in `style.color`, `style.width`. */
export const paintLine = (ctx, { points, style }, from) => {
  if (from === 0) {
    strokePath(ctx, points, style);
    return;
  }
  ctx.strokeStyle = style.color;
  ctx.lineWidth = style.width;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(points[from - 1].x, points[from - 1].y);
  for (let i = from; i < points.length; i++) ctx.lineTo(points[i].x, points[i].y);
  ctx.stroke();
};

/**
 * @param {HTMLElement} host positioned element the canvases fill
 * @param {{
 *   layers?: string[],                       bottom-to-top names under the ink
 *   layersAbove?: string[],                  names over the ink; they never take pointer events
 *   penRules: ReturnType<import('./pen-rules.js').createPenRules>,
 *   fingersCanDraw: () => boolean,
 *   pen: () => any,                          style for the next stroke ({width, color} for paintLine)
 *   paint?: StrokePainter,
 *   resizeStrokes?: 'clear' | 'scale',       'scale' keeps the ink and scales it with the host width
 *   onStrokeStart?: () => void,
 *   onStrokeEnd?: (stroke: Stroke) => void,
 *   onResize?: (size:{width:number, height:number}) => void,   runs after strokes are cleared or scaled, before the ink redraws
 * }} opts
 */
export function createDrawSurface(host, {
  layers = [], layersAbove = [], penRules, fingersCanDraw, pen, paint = paintLine,
  resizeStrokes = 'clear', onStrokeStart, onStrokeEnd, onResize,
}) {
  const names = [...layers, 'ink', ...layersAbove];
  const canvases = new Map(names.map((name) => [name, h('canvas', { class: `draw-layer draw-${name}`, 'data-layer': name })]));
  for (const name of layersAbove) canvases.get(name).style.pointerEvents = 'none';
  const contexts = new Map();
  const ink = canvases.get('ink');
  let width = 0;
  let height = 0;
  /** @type {Stroke[]} */
  let strokes = [];
  let active = null;
  let locked = false;

  for (const canvas of canvases.values()) host.append(canvas);

  function resize() {
    const rect = host.getBoundingClientRect();
    if (Math.round(rect.width) === Math.round(width) && Math.round(rect.height) === Math.round(height)) return;
    const factor = width > 0 ? rect.width / width : 1;
    width = rect.width;
    height = rect.height;
    const dpr = globalThis.devicePixelRatio || 1;
    for (const [name, canvas] of canvases) {
      canvas.width = Math.max(1, Math.round(width * dpr));
      canvas.height = Math.max(1, Math.round(height * dpr));
      const ctx = canvas.getContext('2d');
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      contexts.set(name, ctx);
    }
    active = null;
    if (resizeStrokes === 'scale') scaleStrokes(factor);
    // The content underneath is re-laid out for the new size, so old ink no longer lines up.
    else strokes = [];
    if (width > 0 && height > 0) onResize?.({ width, height });
    redrawInk();
  }

  function scaleStrokes(factor) {
    for (const stroke of strokes) {
      for (const point of stroke.points) {
        point.x *= factor;
        point.y *= factor;
      }
    }
  }

  function redrawInk() {
    const ctx = contexts.get('ink');
    if (!ctx) return;
    ctx.clearRect(0, 0, width, height);
    for (const stroke of strokes) paint(ctx, stroke, 0);
  }

  const position = (e) => {
    const rect = ink.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top, p: e.pressure ?? 0.5 };
  };

  function onDown(e) {
    if (locked || !width || !penRules.accepts(e.pointerType, fingersCanDraw())) return;
    e.preventDefault();
    onStrokeStart?.();
    try {
      ink.setPointerCapture(e.pointerId);
    } catch {
      // Capture can fail for synthetic events; drawing still works without it.
    }
    if (active && penRules.dropsActiveStroke(active.type, e.pointerType)) {
      strokes.pop();
      redrawInk();
    }
    const stroke = { points: [position(e)], style: pen(), type: e.pointerType };
    active = { id: e.pointerId, type: e.pointerType, stroke };
    strokes.push(stroke);
    paint(contexts.get('ink'), stroke, 0);
  }

  function onMove(e) {
    if (!active || e.pointerId !== active.id) return;
    e.preventDefault();
    const { points } = active.stroke;
    const from = points.length;
    const events = e.getCoalescedEvents?.() ?? [];
    for (const ev of events.length ? events : [e]) {
      const p = position(ev);
      const last = points[points.length - 1];
      if (Math.hypot(p.x - last.x, p.y - last.y) < MIN_STEP_PX) continue;
      points.push(p);
    }
    if (points.length > from) paint(contexts.get('ink'), active.stroke, from);
  }

  function onUp(e) {
    if (!active || e.pointerId !== active.id) return;
    const { stroke } = active;
    active = null;
    onStrokeEnd?.(stroke);
  }

  // iOS: stops the page from scrolling or zooming when a finger draws.
  const blockTouch = (e) => e.preventDefault();

  ink.addEventListener('pointerdown', onDown);
  ink.addEventListener('pointermove', onMove);
  ink.addEventListener('pointerup', onUp);
  ink.addEventListener('pointercancel', onUp);
  ink.addEventListener('touchstart', blockTouch, { passive: false });
  const observer = new ResizeObserver(() => resize());
  observer.observe(host);

  const copy = (stroke) => ({ ...stroke, points: stroke.points.map((p) => ({ ...p })) });

  return {
    /** @param {string} name */
    ctx(name) {
      const ctx = contexts.get(name);
      if (!ctx) throw new Error(`No canvas layer "${name}" (or the surface has no size yet)`);
      return ctx;
    },
    get width() { return width; },
    get height() { return height; },
    /** Point lists only (copies). */
    get strokes() { return strokes.map((s) => s.points.map((p) => ({ ...p }))); },
    /** Full strokes with style and pointer type (copies). @returns {Stroke[]} */
    get strokeRecords() { return strokes.map(copy); },
    get locked() { return locked; },
    /** While locked (after scoring) input is ignored. */
    set locked(value) { locked = Boolean(value); },
    hasInk: () => strokes.length > 0,
    undo() {
      strokes.pop();
      redrawInk();
    },
    clear() {
      strokes = [];
      active = null;
      locked = false;
      redrawInk();
    },
    redrawInk,
    /** Re-measures now (normally the ResizeObserver does this). */
    resize,
    destroy() {
      observer.disconnect();
      ink.removeEventListener('touchstart', blockTouch);
      for (const canvas of canvases.values()) canvas.remove();
    },
  };
}
