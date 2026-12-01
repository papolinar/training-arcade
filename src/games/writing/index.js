/**
 * Writing: trace letters, numbers, punctuation, your name and silly sentences
 * on a lined sheet (port of Trace Time). Scored by coverage × precision.
 */
import { h } from '../../core/dom.js';
import { button } from '../../core/ui/button.js';
import { showToast } from '../../core/ui/toast.js';
import { readTokens } from '../../core/themes.js';
import { groupScores } from '../../core/world.js';
import { createDrawSurface } from '../../core/draw/surface.js';
import { createPenRules } from '../../core/draw/pen-rules.js';
import { compareMasks, coverageScore, paintOverlay, rasterize, strokePath } from '../../core/draw/raster.js';
import { TOLERANCE, SCORE_GOALS } from './content.js';
import { buildRounds, traceText, categoryOf, feedbackFor, summarizeScores } from './rounds.js';
import { layoutSheet, measureFont, drawSheet, drawLetterMask, inkWidth, sheetFont } from './sheet.js';
import { createStrokeDemo, hasStrokeDemo } from './demo.js';
import { WRITING_ICON } from './icon.js';
import './style.css';

const FONT_WAIT_MS = 2500;

const SHEET_TOKENS = {
  paper: '--paper', margin: '--margin', ink: '--ink',
  ruleTop: '--rule-top', ruleMid: '--rule-mid', ruleBase: '--rule-strong', ruleDesc: '--rule',
  guideFill: '--guide-fill', guideDash: '--guide-dash',
  demo: '--demo', demoHalo: '--demo-halo', demoDot: '--demo-dot', demoEdge: '--demo-edge',
  missed: '--miss', outside: '--out', family: '--font-read',
};

// Once the Pencil has been seen, palms stay ignored for the rest of the app session, not just one round.
const penRules = createPenRules();
let fontMetrics = null;
let cleanup = null;

export default {
  id: 'writing',
  title: 'Writing',
  icon: WRITING_ICON,
  settings: [
    {
      key: 'picky', type: 'select', label: 'Picky', scope: 'game', default: 'normal',
      hint: 'How close to the letters the ink must stay.',
      options: [{ value: 'easy', label: 'Easy' }, { value: 'normal', label: 'Normal' }, { value: 'hard', label: 'Hard' }],
    },
    {
      key: 'showMe', type: 'toggle', label: 'Show me first', scope: 'game', default: true,
      hint: 'Play the stroke order before each letter and number.',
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

  summarize(world) {
    return summarizeScores(groupScores(world));
  },
};

function mountRound(el, ctx) {
  const { round, cfg } = ctx;
  const category = categoryOf(round);
  const text = traceText(round, cfg);
  const colors = readTokens(SHEET_TOKENS);
  const family = colors.family;

  const header = h('div', { class: 'writing-head' },
    h('h2', { 'data-testid': 'writing-category' }, category?.name ?? ''),
    round.hint ? h('p', { class: 'writing-hint', 'data-testid': 'writing-hint' }, round.hint) : null);
  const sheetHost = h('div', { class: 'writing-sheet', 'data-testid': 'writing-sheet' });

  if (!text) {
    el.append(h('div', { class: 'writing' }, header,
      h('div', { class: 'writing-empty', 'data-testid': 'writing-empty' },
        h('p', null, 'Ask a grown-up to add your name in Settings.'),
        h('p', { class: 'small' }, 'Tap Skip to trace something else.'))));
    return () => el.replaceChildren();
  }

  const item = { text, lowercase: round.group === 'lower', singleGlyph: Boolean(category?.singleGlyph), layout: null };
  let demoPlayed = false;
  let destroyed = false;

  const surface = createDrawSurface(sheetHost, {
    layers: ['guide', 'demo'],
    penRules,
    fingersCanDraw: () => Boolean(cfg.finger),
    pen: () => ({ width: item.layout ? inkWidth(item.layout) : 6, color: colors.ink }),
    onStrokeStart: () => demo.settle(),
    onResize: () => relayout(),
  });
  const demo = createStrokeDemo({
    ctx: () => surface.ctx('demo'),
    size: () => ({ width: surface.width, height: surface.height }),
    family,
    colors,
  });

  const canDemo = hasStrokeDemo(text, item.singleGlyph);
  const showMe = button({
    label: 'Show me', icon: 'play', variant: 'secondary', optionalLabel: true, testid: 'writing-showme',
    onClick: () => { if (item.layout && !surface.locked) demo.play(item); },
  });
  showMe.hidden = !canDemo;
  const tools = h('div', { class: 'writing-tools' },
    showMe,
    button({ label: 'Undo', icon: 'undo', variant: 'secondary', optionalLabel: true, testid: 'writing-undo', onClick: () => { if (!surface.locked) surface.undo(); } }),
    button({ label: 'Clear', icon: 'clear', variant: 'secondary', optionalLabel: true, testid: 'writing-clear', onClick: () => { if (!surface.locked) surface.clear(); } }),
    button({ label: 'Done', icon: 'check', testid: 'writing-done', onClick: done }));

  el.append(h('div', { class: 'writing' }, header, sheetHost, tools));

  fontsReady(family).then(() => {
    if (destroyed) return;
    surface.resize();
    fontMetrics ??= measureFont(surface.ctx('guide'), family);
    if (!item.layout) relayout();
  });

  function relayout() {
    if (!fontMetrics || !surface.width) return;
    item.layout = layoutSheet({
      text, singleGlyph: item.singleGlyph, width: surface.width, height: surface.height,
      ctx: surface.ctx('guide'), family, metrics: fontMetrics,
    });
    drawSheet(surface.ctx('guide'), { layout: item.layout, width: surface.width, height: surface.height, family, colors });
    surface.redrawInk();
    sheetHost.dataset.ready = 'true';
    if (cfg.showMe && canDemo) {
      demo.play(item, { instant: demoPlayed });
      demoPlayed = true;
    } else {
      demo.hide();
    }
  }

  function done() {
    if (surface.locked || !item.layout) return;
    if (!surface.hasInk()) {
      showToast('Trace the gray letters first!');
      return;
    }
    surface.locked = true;
    demo.hide();
    const result = scoreSheet();
    const score = coverageScore(result, SCORE_GOALS);
    sheetHost.dataset.scored = 'true';
    ctx.finish(score, {
      feedback: feedbackFor(result, score),
      coverage: round2(result.coverage),
      precision: round2(result.precision),
    });
  }

  function scoreSheet() {
    const { width, height } = surface;
    const { layout } = item;
    const tolerance = layout.fs * (TOLERANCE[cfg.picky] ?? TOLERANCE.normal);
    const strokes = surface.strokes;
    const ink = (extra) => (x) => strokes.forEach((s) => strokePath(x, s, { width: inkWidth(layout) + extra, color: 'black' }));
    const result = compareMasks({
      target: rasterize(width, height, (x) => drawLetterMask(x, { layout, family, widen: 0 })),
      targetBand: rasterize(width, height, (x) => drawLetterMask(x, { layout, family, widen: tolerance * 2 })),
      ink: rasterize(width, height, ink(0)),
      inkBand: rasterize(width, height, ink(tolerance * 2)),
    });
    paintOverlay(surface.ctx('ink'), result, { width, height, colors: { missed: colors.missed, outside: colors.outside } });
    return result;
  }

  return () => {
    destroyed = true;
    demo.hide();
    surface.destroy();
    el.replaceChildren();
  };
}

const round2 = (n) => Math.round(n * 100) / 100;

/** Andika must be loaded before measuring, or the guide letters use a fallback font. */
function fontsReady(family) {
  const fonts = globalThis.document?.fonts;
  if (!fonts) return Promise.resolve();
  const timeout = new Promise((resolve) => setTimeout(resolve, FONT_WAIT_MS));
  return Promise.race([fonts.load(sheetFont(100, family)).catch(() => {}), timeout]);
}
