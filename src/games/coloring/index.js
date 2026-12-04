/**
 * Coloring: colour one original line-art picture per round with a grainy
 * pencil from a 12-colour box (plus an eraser). Scored on coverage and staying
 * inside, plus three habits: edge first, same-direction strokes, no gaps.
 */
import { h } from '../../core/dom.js';
import { button } from '../../core/ui/button.js';
import { showToast } from '../../core/ui/toast.js';
import { readTokens } from '../../core/themes.js';
import { createDrawSurface } from '../../core/draw/surface.js';
import { createPenRules } from '../../core/draw/pen-rules.js';
import { compareMasks, paintOverlay } from '../../core/draw/raster.js';
import {
  BRUSH_WIDTH, CRAYONS, DEFAULT_LEVEL, ERASER_FACTOR, LEVELS, LIVE, PICKY_BAND, PICTURES, TIPS, crayonById, pictureById,
} from './content.js';
import { PAGE } from './shapes.js';
import { createCoach, evaluateHabits } from './habits.js';
import { buildRounds, feedbackFor, finalScore, summarize } from './scoring.js';
import { createPencilPainter } from './brush.js';
import { anyOn, drawGapRings, drawOutline, drawPaper, inkMask, labelGrid, targetMasks } from './page.js';
import { COLORING_ICON } from './icon.js';
import './style.css';

const PAGE_TOKENS = { paper: '--paper', ink: '--ink', missed: '--miss', outside: '--out' };

// Once the Pencil has been seen, palms stay ignored for the rest of the app session.
const penRules = createPenRules();
let cleanup = null;

export default {
  id: 'coloring',
  title: 'Coloring',
  icon: COLORING_ICON,
  settings: [
    {
      key: 'level', type: 'select', label: 'Level', scope: 'game', content: true, default: DEFAULT_LEVEL,
      hint: '1: one big shape. 2: two or three parts. 3: four to six smaller parts, thin lines.',
      options: LEVELS.map((n) => ({ value: n, label: String(n) })),
    },
    {
      key: 'picky', type: 'select', label: 'Picky', scope: 'game', default: 'normal',
      hint: 'How far past the line still counts as inside.',
      options: [{ value: 'easy', label: 'Easy' }, { value: 'normal', label: 'Normal' }, { value: 'hard', label: 'Hard' }],
    },
  ],

  newWorld(cfg, rng) {
    return { rounds: buildRounds(cfg, rng) };
  },

  mount(el, ctx) {
    cleanup = mountRound(el, ctx);
  },

  unmount() {
    cleanup?.();
    cleanup = null;
  },

  summarize,
};

function mountRound(el, ctx) {
  const picture = pictureById(ctx.round.picture) ?? PICTURES[0];
  const brushWidth = BRUSH_WIDTH[picture.level];
  const colors = readTokens(PAGE_TOKENS);
  let crayon = crayonById(picture.regions[0].color);
  let tool = 'pencil';
  let grid = null;
  let tipTimer = 0;

  const page = h('div', {
    class: 'coloring-page', 'data-testid': 'coloring-page', 'data-picture': picture.id, 'data-level': picture.level,
  });
  const stage = h('div', { class: 'coloring-stage' }, page);
  const tip = h('p', { class: 'coloring-tip', 'data-testid': 'coloring-tip', role: 'status', hidden: true });

  const swatches = CRAYONS.map((c) => {
    const swatch = h('button', {
      type: 'button', class: 'crayon', 'data-testid': `coloring-color-${c.id}`, 'aria-label': c.name,
      onclick: () => choose('pencil', c),
    });
    swatch.style.setProperty('--crayon', c.hex);
    return swatch;
  });
  const eraser = button({ icon: 'eraser', variant: 'secondary', ariaLabel: 'Eraser', testid: 'coloring-eraser', onClick: () => choose('eraser', crayon) });
  eraser.classList.add('crayon', 'eraser');
  const tray = h('div', { class: 'coloring-tray', 'data-testid': 'coloring-tray' }, swatches);
  const tools = h('div', { class: 'coloring-tools' },
    eraser,
    button({ label: 'Undo', icon: 'undo', variant: 'secondary', optionalLabel: true, testid: 'coloring-undo', onClick: () => { if (!surface.locked) surface.undo(); } }),
    button({ label: 'Done', icon: 'check', testid: 'coloring-done', onClick: done }));
  el.append(h('div', { class: 'coloring' }, stage, tip, h('div', { class: 'coloring-side' }, tray, tools)));

  const unitsToPx = () => (surface.width || PAGE) / PAGE;
  const toUnits = (stroke) => stroke.points.map((p) => ({ x: p.x / unitsToPx(), y: p.y / unitsToPx() }));
  const pencilStrokes = () => surface.strokeRecords.filter((s) => s.style.tool !== 'eraser');
  const coach = createCoach({ grid: currentGrid, brushWidth });

  const surface = createDrawSurface(page, {
    layers: ['paper'],
    layersAbove: ['overlay', 'outline'],
    penRules,
    fingersCanDraw: () => Boolean(ctx.cfg.finger),
    pen: () => (tool === 'eraser'
      ? { tool, width: brushWidth * ERASER_FACTOR }
      : { tool, color: crayon.hex, width: brushWidth }),
    paint: createPencilPainter({ unitsToPx }),
    resizeStrokes: 'scale',
    onStrokeEnd: (stroke) => { if (stroke.style.tool !== 'eraser') coachAfterStroke(); },
    onResize: drawPage,
  });
  choose('pencil', crayon);

  const fit = new ResizeObserver(() => fitPage());
  fit.observe(stage);
  fitPage();

  function fitPage() {
    const rect = stage.getBoundingClientRect();
    const side = Math.floor(Math.min(rect.width, rect.height));
    if (side <= 0) return;
    page.style.width = `${side}px`;
    page.style.height = `${side}px`;
    surface.resize();
  }

  function drawPage({ width: side }) {
    grid = null;
    drawPaper(surface.ctx('paper'), { picture, side, colors });
    drawOutline(surface.ctx('outline'), { picture, side, colors });
    surface.ctx('overlay').clearRect(0, 0, side, side);
    page.dataset.ready = 'true';
  }

  function currentGrid() {
    if (!grid && surface.width) grid = labelGrid(picture, surface.width);
    return grid;
  }

  function choose(nextTool, nextCrayon) {
    tool = nextTool;
    crayon = nextCrayon;
    swatches.forEach((s, i) => s.setAttribute('aria-pressed', String(tool === 'pencil' && CRAYONS[i] === crayon)));
    eraser.setAttribute('aria-pressed', String(tool === 'eraser'));
  }

  function coachAfterStroke() {
    const message = coach.afterStroke(pencilStrokes().map(toUnits));
    if (message) showTip(message);
  }

  function showTip(message) {
    tip.textContent = message;
    tip.hidden = false;
    clearTimeout(tipTimer);
    tipTimer = setTimeout(() => { tip.hidden = true; }, LIVE.tipMs);
  }

  function done() {
    if (surface.locked || !surface.width) return;
    const side = surface.width;
    const ink = inkMask(surface.strokeRecords, side);
    if (!pencilStrokes().length || !anyOn(ink)) {
      showToast(TIPS.empty);
      return;
    }
    surface.locked = true;
    tip.hidden = true;
    const band = PICKY_BAND[ctx.cfg.picky] ?? PICKY_BAND.normal;
    const result = compareMasks({ ...targetMasks(picture, side, band), ink, inkBand: ink });
    const habits = evaluateHabits({ grid: currentGrid(), strokes: pencilStrokes().map(toUnits), missed: result.missed, brushWidth });
    const overlay = surface.ctx('overlay');
    paintOverlay(overlay, result, { width: side, height: side, colors: { missed: colors.missed, outside: colors.outside } });
    drawGapRings(overlay, { gaps: habits.gaps, side, color: colors.missed });
    page.dataset.scored = 'true';
    page.dataset.gaps = String(habits.gaps.length);
    ctx.finish(finalScore(result, habits), {
      feedback: feedbackFor(result, habits),
      picture: picture.id,
      coverage: round2(result.coverage),
      precision: round2(result.precision),
      habits: { edge: habits.edge, smooth: habits.smooth, noGaps: habits.noGaps },
    });
  }

  return () => {
    clearTimeout(tipTimer);
    fit.disconnect();
    surface.destroy();
    el.replaceChildren();
  };
}

const round2 = (n) => Math.round(n * 100) / 100;
