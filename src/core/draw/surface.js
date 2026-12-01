/**
 * DrawSurface: stacked canvases sized to a host element (device-pixel sharp),
 * with pen / finger stroke capture on the top "ink" layer, undo and clear.
 * Used by Writing; Spelling and Coloring reuse it.
 *
 * Coordinates are CSS pixels relative to the host. Strokes are arrays of {x, y}.
 */
import { h } from '../dom.js';
import { strokePath } from './raster.js';

const MIN_STEP_PX = 1;

/**
 * @param {HTMLElement} host positioned element the canvases fill
 * @param {{
 *   layers?: string[],                       bottom-to-top names; 'ink' is added on top
 *   penRules: ReturnType<import('./pen-rules.js').createPenRules>,
 *   fingersCanDraw: () => boolean,
 *   pen: () => {width:number, color:string},
 *   onStrokeStart?: () => void,
 *   onResize?: (size:{width:number, height:number}) => void,   strokes are cleared before this runs
 * }} opts
 */
export function createDrawSurface(host, { layers = [], penRules, fingersCanDraw, pen, onStrokeStart, onResize }) {
  const names = [...layers, 'ink'];
  const canvases = new Map(names.map((name) => [name, h('canvas', { class: `draw-layer draw-${name}`, 'data-layer': name })]));
  const contexts = new Map();
  const ink = canvases.get('ink');
  let width = 0;
  let height = 0;
  let strokes = [];
  let active = null;
  let locked = false;

  for (const canvas of canvases.values()) host.append(canvas);

  function resize() {
    const rect = host.getBoundingClientRect();
    if (Math.round(rect.width) === Math.round(width) && Math.round(rect.height) === Math.round(height)) return;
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
    // The content underneath is re-laid out for the new size, so old ink no longer lines up.
    strokes = [];
    active = null;
    if (width > 0 && height > 0) onResize?.({ width, height });
  }

  function redrawInk() {
    const ctx = contexts.get('ink');
    if (!ctx) return;
    ctx.clearRect(0, 0, width, height);
    for (const stroke of strokes) strokePath(ctx, stroke, pen());
  }

  const position = (e) => {
    const rect = ink.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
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
    active = { id: e.pointerId, type: e.pointerType, points: [position(e)] };
    strokes.push(active.points);
    strokePath(contexts.get('ink'), active.points, pen());
  }

  function onMove(e) {
    if (!active || e.pointerId !== active.id) return;
    e.preventDefault();
    const ctx = contexts.get('ink');
    const { width: w, color } = pen();
    ctx.strokeStyle = color;
    ctx.lineWidth = w;
    ctx.lineCap = 'round';
    const events = e.getCoalescedEvents?.() ?? [];
    for (const ev of events.length ? events : [e]) {
      const p = position(ev);
      const last = active.points[active.points.length - 1];
      if (Math.hypot(p.x - last.x, p.y - last.y) < MIN_STEP_PX) continue;
      active.points.push(p);
      ctx.beginPath();
      ctx.moveTo(last.x, last.y);
      ctx.lineTo(p.x, p.y);
      ctx.stroke();
    }
  }

  function onUp(e) {
    if (active && e.pointerId === active.id) active = null;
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

  return {
    /** @param {string} name */
    ctx(name) {
      const ctx = contexts.get(name);
      if (!ctx) throw new Error(`No canvas layer "${name}" (or the surface has no size yet)`);
      return ctx;
    },
    get width() { return width; },
    get height() { return height; },
    get strokes() { return strokes.map((s) => s.slice()); },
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
