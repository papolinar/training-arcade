/**
 * "Show me": animates the numbered strokes over the first glyph on the sheet,
 * then leaves a faint copy as a reminder while he traces (from Trace Time).
 */
import { STROKES, fitStrokes, badgeSpots } from './strokes.js';
import { sheetFont } from './sheet.js';
import { prefersReducedMotion } from '../../core/dom.js';

const PAUSE_MS = 280;
const SETTLE_MS = 700;

export const hasStrokeDemo = (text, singleGlyph) => Boolean(singleGlyph && text && STROKES[text[0]]);

const pathLength = (pts) => pts.reduce((sum, p, i) => (i ? sum + Math.hypot(p.x - pts[i - 1].x, p.y - pts[i - 1].y) : 0), 0);

/**
 * @param {{ctx: () => CanvasRenderingContext2D, size: () => {width:number, height:number},
 *          family:string, colors:Record<string,string>}} opts
 */
export function createStrokeDemo({ ctx, size, family, colors }) {
  let run = 0;
  let state = 'off'; // off | playing | shown
  let current = null; // { paths, fs }

  function fit({ text, lowercase, layout }) {
    const g = ctx();
    g.font = sheetFont(layout.fs, family);
    return fitStrokes(g, text[0], lowercase, layout.lines[0], layout.fs);
  }

  function draw(upto, frac, faint) {
    const { paths, fs } = current;
    const dx = ctx();
    const { width, height } = size();
    const w = Math.max(5, fs * 0.06);
    const badgeR = Math.max(13, fs * 0.075);
    dx.clearRect(0, 0, width, height);
    dx.save();
    dx.globalAlpha = faint ? 0.45 : 1;
    dx.lineCap = 'round';
    dx.lineJoin = 'round';
    for (let s = 0; s <= upto && s < paths.length; s++) {
      const pts = paths[s];
      const n = s < upto ? pts.length : Math.max(1, Math.round(pts.length * frac));
      const seg = pts.slice(0, n);
      dx.strokeStyle = colors.demoHalo;
      dx.lineWidth = w + 4;
      polyline(dx, seg);
      dx.strokeStyle = colors.demo;
      dx.lineWidth = w;
      polyline(dx, seg);
      if (s < upto || frac >= 1) {
        // Closed shapes (o, 0, 8) end under their start badge, so show the direction partway round.
        const p0 = pts[0];
        const pe = pts[pts.length - 1];
        const closed = Math.hypot(pe.x - p0.x, pe.y - p0.y) < badgeR * 2.5;
        arrow(dx, closed ? pts.slice(0, Math.round(pts.length * 0.38)) : pts, w);
      }
    }
    const spots = badgeSpots(paths, badgeR);
    for (let s = 0; s <= upto && s < paths.length; s++) badge(dx, spots[s], s + 1, badgeR);
    if (!faint && upto < paths.length && frac < 1) {
      const pts = paths[upto];
      const tip = pts[Math.max(0, Math.round((pts.length - 1) * frac))];
      dot(dx, tip, w * 0.9);
    }
    dx.restore();
  }

  function polyline(dx, pts) {
    if (!pts.length) return;
    dx.beginPath();
    dx.moveTo(pts[0].x, pts[0].y);
    for (const p of pts) dx.lineTo(p.x, p.y);
    dx.stroke();
  }

  function arrow(dx, pts, w) {
    if (pts.length < 2) return;
    const b = pts[pts.length - 1];
    let a = pts[pts.length - 2];
    for (let i = pts.length - 2; i >= 0 && Math.hypot(b.x - a.x, b.y - a.y) < w; i--) a = pts[i];
    const angle = Math.atan2(b.y - a.y, b.x - a.x);
    const s = w * 1.8;
    dx.fillStyle = colors.demo;
    dx.strokeStyle = colors.demoHalo;
    dx.lineWidth = 2;
    dx.beginPath();
    dx.moveTo(b.x + Math.cos(angle) * s * 0.6, b.y + Math.sin(angle) * s * 0.6);
    dx.lineTo(b.x + Math.cos(angle + 2.5) * s, b.y + Math.sin(angle + 2.5) * s);
    dx.lineTo(b.x + Math.cos(angle - 2.5) * s, b.y + Math.sin(angle - 2.5) * s);
    dx.closePath();
    dx.fill();
    dx.stroke();
  }

  function badge(dx, spot, number, r) {
    if (spot.lead) {
      // Leader tick from an off-stroke badge to where its stroke starts.
      dx.strokeStyle = colors.demoEdge;
      dx.lineWidth = 3;
      dx.beginPath();
      dx.moveTo(spot.x, spot.y);
      dx.lineTo(spot.lead.x, spot.lead.y);
      dx.stroke();
      dx.fillStyle = colors.demoEdge;
      dx.beginPath();
      dx.arc(spot.lead.x, spot.lead.y, 4, 0, Math.PI * 2);
      dx.fill();
    }
    dot(dx, spot, r);
    dx.fillStyle = colors.demoEdge;
    dx.font = `700 ${Math.round(r * 1.3)}px ${family}`;
    dx.textAlign = 'center';
    dx.textBaseline = 'middle';
    dx.fillText(String(number), spot.x, spot.y + 1);
  }

  function dot(dx, p, r) {
    dx.fillStyle = colors.demoDot;
    dx.strokeStyle = colors.demoEdge;
    dx.lineWidth = 3;
    dx.beginPath();
    dx.arc(p.x, p.y, r, 0, Math.PI * 2);
    dx.fill();
    dx.stroke();
  }

  function showFaint() {
    state = 'shown';
    draw(current.paths.length, 1, true);
  }

  function play(item, { instant = false } = {}) {
    const myRun = ++run;
    const paths = fit(item);
    if (!paths) {
      hide();
      return false;
    }
    current = { paths, fs: item.layout.fs };
    if (instant || prefersReducedMotion()) {
      showFaint();
      return true;
    }
    state = 'playing';
    const durations = paths.map((p) => Math.min(1400, Math.max(500, (pathLength(p) / current.fs) * 650)));
    let stroke = 0;
    let t0 = performance.now();
    const tick = (now) => {
      if (myRun !== run) return;
      const frac = Math.min(1, (now - t0) / durations[stroke]);
      draw(stroke, frac, false);
      if (frac >= 1 && now - t0 >= durations[stroke] + PAUSE_MS) {
        stroke++;
        t0 = now;
        if (stroke >= paths.length) {
          setTimeout(() => { if (myRun === run) showFaint(); }, SETTLE_MS);
          return;
        }
      }
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
    return true;
  }

  function hide() {
    run++;
    state = 'off';
    const { width, height } = size();
    ctx().clearRect(0, 0, width, height);
  }

  return {
    play,
    /** He started tracing: jump to the faint reminder. */
    settle() {
      if (state !== 'playing') return;
      run++;
      showFaint();
    },
    hide,
    get state() { return state; },
  };
}
