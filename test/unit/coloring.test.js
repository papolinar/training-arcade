import { describe, expect, it } from 'vitest';
import { createRng } from '../../src/core/rng.js';
import { compareMasks } from '../../src/core/draw/raster.js';
import game from '../../src/games/coloring/index.js';
import {
  BRUSH_WIDTH, CRAYONS, HABITS, LEVELS, OUTLINE_WIDTH, PICTURES, PICTURES_PER_WORLD, TIPS, picturesForLevel,
} from '../../src/games/coloring/content.js';
import { PAGE, insidePolygon, labelAt, rect } from '../../src/games/coloring/shapes.js';
import {
  buildGrid, createCoach, directionStats, edgeFirst, evaluateHabits, findGaps, habitsPassed, sameDirection,
} from '../../src/games/coloring/habits.js';
import { baseScore, buildRounds, feedbackFor, finalScore, summarize } from '../../src/games/coloring/scoring.js';
import { dabAlpha, grainTile, opacityFor } from '../../src/games/coloring/brush.js';

const CELL = 5;

/** Label grid from the pure geometry (cell centres), like the page builds from its raster. */
function gridFor(picture, cell = CELL) {
  const cells = PAGE / cell;
  const labels = new Uint8Array(cells * cells);
  for (let y = 0; y < cells; y++) {
    for (let x = 0; x < cells; x++) labels[y * cells + x] = labelAt(picture, (x + 0.5) * cell, (y + 0.5) * cell);
  }
  return buildGrid(labels, cells, cells, cell, picture.regions.length);
}

/** A single square region from 200 to 800 (no marks), handy for habit tests. */
const SQUARE = { id: 'sq', name: 'Square', level: 1, outline: 10, regions: [{ points: rect(200, 200, 600, 600), color: 'red', dot: [500, 500] }], marks: [] };
const squareGrid = gridFor(SQUARE);

const line = (x0, y0, x1, y1, n = 30) => Array.from({ length: n + 1 }, (_, i) => ({ x: x0 + ((x1 - x0) * i) / n, y: y0 + ((y1 - y0) * i) / n }));
/** Horizontal fill strokes left to right, one per row. */
const rows = (from, to, step) => {
  const out = [];
  for (let y = from; y <= to; y += step) out.push(line(230, y, 770, y));
  return out;
};
/** Square border traced just inside the outline. */
const border = [line(225, 225, 775, 225), line(775, 225, 775, 775), line(775, 775, 225, 775), line(225, 775, 225, 225)];
/** One fast back-and-forth scribble stroke, 60 units wide. */
const zigzag = (y0, passes) => {
  const pts = [];
  for (let i = 0; i < passes; i++) pts.push(...line(i % 2 ? 530 : 470, y0 + i * 4, i % 2 ? 470 : 530, y0 + i * 4 + 4, 6));
  return pts;
};

describe('coloring: settings and World', () => {
  it('REQ-82 Level 1–3 is content (default 1); Picky Easy/Normal/Hard applies at once (default Normal)', () => {
    const level = game.settings.find((s) => s.key === 'level');
    const picky = game.settings.find((s) => s.key === 'picky');
    expect(level).toMatchObject({ content: true, default: 1 });
    expect(level.options.map((o) => o.value)).toEqual([1, 2, 3]);
    expect(picky.content).toBeFalsy();
    expect(picky.default).toBe('normal');
    expect(picky.options.map((o) => o.value)).toEqual(['easy', 'normal', 'hard']);
  });

  it('REQ-83 Quick 2 / Standard 3 / Long 5 pictures of the level, no repeats, same seed → same World', () => {
    expect(PICTURES_PER_WORLD).toEqual({ quick: 2, standard: 3, long: 5 });
    for (const levelValue of LEVELS) {
      for (const [length, n] of Object.entries(PICTURES_PER_WORLD)) {
        const rounds = buildRounds({ level: levelValue, length }, createRng(42));
        expect(rounds).toHaveLength(n);
        expect(new Set(rounds.map((r) => r.picture)).size).toBe(n);
        for (const round of rounds) expect(PICTURES.find((p) => p.id === round.picture).level).toBe(levelValue);
      }
    }
    const a = game.newWorld({ level: 2, length: 'long' }, createRng(7));
    const b = game.newWorld({ level: 2, length: 'long' }, createRng(7));
    expect(a).toEqual(b);
    const c = game.newWorld({ level: 2, length: 'long' }, createRng(8));
    expect(c.rounds.map((r) => r.picture)).not.toEqual(a.rounds.map((r) => r.picture));
  });
});

describe('coloring: pictures', () => {
  it('REQ-84 at least 5 pictures per level; region counts and outline widths follow the level', () => {
    const regionRange = { 1: [1, 1], 2: [2, 3], 3: [4, 6] };
    for (const levelValue of LEVELS) {
      const pool = picturesForLevel(levelValue);
      expect(pool.length).toBeGreaterThanOrEqual(5);
      for (const picture of pool) {
        const [lo, hi] = regionRange[levelValue];
        expect(picture.regions.length, picture.id).toBeGreaterThanOrEqual(lo);
        expect(picture.regions.length, picture.id).toBeLessThanOrEqual(hi);
        expect(picture.outline).toBe(OUTLINE_WIDTH[levelValue]);
      }
    }
    expect(OUTLINE_WIDTH[1]).toBeGreaterThan(OUTLINE_WIDTH[2]);
    expect(OUTLINE_WIDTH[2]).toBeGreaterThan(OUTLINE_WIDTH[3]);
    expect(new Set(PICTURES.map((p) => p.id)).size).toBe(PICTURES.length);
  });

  it('REQ-84 every region is visible (has area after later regions cover it) and fits on the page', () => {
    for (const picture of PICTURES) {
      const grid = gridFor(picture, 10);
      grid.regionCells.forEach((cells, i) => expect(cells, `${picture.id} region ${i + 1}`).toBeGreaterThan(30));
      for (const region of picture.regions) {
        for (const [x, y] of region.points) {
          expect(x).toBeGreaterThanOrEqual(0); expect(x).toBeLessThanOrEqual(PAGE);
          expect(y).toBeGreaterThanOrEqual(0); expect(y).toBeLessThanOrEqual(PAGE);
        }
      }
    }
  });

  it('REQ-85 12 crayons; each region suggests one and its dot sits inside the region', () => {
    expect(CRAYONS).toHaveLength(12);
    expect(new Set(CRAYONS.map((c) => c.hex)).size).toBe(12);
    const ids = new Set(CRAYONS.map((c) => c.id));
    for (const picture of PICTURES) {
      picture.regions.forEach((region, i) => {
        expect(ids.has(region.color), `${picture.id} colour`).toBe(true);
        expect(labelAt(picture, ...region.dot), `${picture.id} dot ${i + 1}`).toBe(i + 1);
      });
    }
  });

  it('REQ-84 insidePolygon handles a simple square', () => {
    expect(insidePolygon(500, 500, rect(200, 200, 600, 600))).toBe(true);
    expect(insidePolygon(100, 500, rect(200, 200, 600, 600))).toBe(false);
  });
});

describe('coloring: brush', () => {
  it('REQ-87 Pencil pressure sets opacity; fingers and mouse use a fixed middle opacity', () => {
    expect(opacityFor('pen', 0.1)).toBeLessThan(opacityFor('pen', 0.5));
    expect(opacityFor('pen', 1)).toBe(1);
    expect(opacityFor('pen', 0)).toBeGreaterThan(0);
    expect(opacityFor('touch', 0.1)).toBe(opacityFor('mouse', 1));
  });

  it('REQ-87 four overlapping dabs add up to the target opacity; grain varies', () => {
    const a = dabAlpha(0.8);
    expect(1 - (1 - a) ** 4).toBeCloseTo(0.8, 6);
    const tile = grainTile();
    expect(Math.min(...tile)).toBeGreaterThan(60);
    expect(Math.max(...tile) - Math.min(...tile)).toBeGreaterThan(60);
    expect(grainTile()).toEqual(tile);
  });
});

describe('coloring: score maths', () => {
  /** RGBA arrays from 0/1 lists. */
  const mask = (bits) => Uint8ClampedArray.from(bits.flatMap((b) => [0, 0, 0, b ? 255 : 0]));

  it('REQ-89 coverage = ink inside ÷ visible area; precision = ink inside the band ÷ all ink', () => {
    const target = mask([1, 1, 1, 1, 0, 0, 0, 0]);
    const band = mask([1, 1, 1, 1, 1, 0, 0, 0]);
    const ink = mask([1, 1, 1, 0, 1, 1, 0, 0]);
    const result = compareMasks({ target, targetBand: band, ink, inkBand: ink });
    expect(result.coverage).toBe(0.75);
    expect(result.precision).toBe(0.8);
    expect([...result.missed]).toEqual([0, 0, 0, 1, 0, 0, 0, 0]);
    expect([...result.outside]).toEqual([0, 0, 0, 0, 0, 1, 0, 0]);
  });

  it('REQ-100 erased ink is gone from the ink mask, so it counts for neither side', () => {
    const target = mask([1, 1, 0, 0]);
    const drawn = mask([1, 1, 1, 0]);
    const erased = mask([1, 1, 0, 0]); // the eraser removed the stroke outside
    const before = compareMasks({ target, targetBand: target, ink: drawn, inkBand: drawn });
    const after = compareMasks({ target, targetBand: target, ink: erased, inkBand: erased });
    expect(before.precision).toBeCloseTo(2 / 3);
    expect(after.precision).toBe(1);
  });

  it('REQ-90 base = 100 × min(1, cov/0.95)^1.2 × min(1, prec/0.97); final = 0.85 × base + 5 per habit', () => {
    expect(baseScore({ coverage: 1, precision: 1 })).toBe(100);
    expect(baseScore({ coverage: 0.95, precision: 0.97 })).toBe(100);
    expect(baseScore({ coverage: 0.475, precision: 0.97 })).toBeCloseTo(100 * 0.5 ** 1.2, 6);
    expect(baseScore({ coverage: 0.95, precision: 0.485 })).toBeCloseTo(50, 6);
    const all = { edge: true, smooth: true, noGaps: true };
    const none = { edge: false, smooth: false, noGaps: false };
    expect(finalScore({ coverage: 1, precision: 1 }, all)).toBe(100);
    expect(finalScore({ coverage: 1, precision: 1 }, none)).toBe(85);
    expect(finalScore({ coverage: 1, precision: 1 }, { ...none, edge: true })).toBe(90);
    expect(finalScore({ coverage: 0, precision: 0 }, all)).toBe(15);
    expect(habitsPassed({ edge: true, smooth: false, noGaps: true })).toBe(2);
  });

  it('REQ-94 feedback names the weakest part first, else praise', () => {
    const good = { edge: true, smooth: true, noGaps: true };
    expect(feedbackFor({ coverage: 0.5, precision: 1 }, good)).toBe(TIPS.coverage);
    expect(feedbackFor({ coverage: 1, precision: 0.6 }, good)).toBe(TIPS.precision);
    expect(feedbackFor({ coverage: 0.9, precision: 1 }, { ...good, noGaps: false })).toBe(TIPS.gaps);
    expect(feedbackFor({ coverage: 0.9, precision: 1 }, { ...good, smooth: false })).toBe(TIPS.scribble);
    expect(feedbackFor({ coverage: 0.9, precision: 1 }, { ...good, edge: false })).toBe(TIPS.edge);
    expect(feedbackFor({ coverage: 0.99, precision: 0.99 }, good)).toBe(TIPS.allPraise);
    expect(feedbackFor({ coverage: 0.9, precision: 0.95 }, good)).toBe(TIPS.edgePraise);
  });

  it('REQ-98 summarize counts habits over played pictures', () => {
    expect(summarize({ detail: [null, null] })).toBe('');
    const world = { detail: [
      { habits: { edge: true, smooth: false, noGaps: true } },
      null,
      { habits: { edge: true, smooth: true, noGaps: true } },
    ] };
    expect(summarize(world)).toBe('Habits: edge 2, smooth 1, no gaps 2');
  });
});

describe('coloring: habits', () => {
  const near = BRUSH_WIDTH[1] / 2 + HABITS.edgeSlack;

  it('REQ-91 edge first passes when the first strokes trace the border, fails when they start in the middle', () => {
    expect(edgeFirst(squareGrid, [...border, ...rows(260, 740, 20)], near).passed).toBe(true);
    expect(edgeFirst(squareGrid, [...rows(260, 740, 20), ...border], near).passed).toBe(false);
    expect(edgeFirst(squareGrid, [], near).passed).toBe(false);
  });

  it('REQ-91 edge first passes when at least half the coloured regions started at their border', () => {
    const picture = PICTURES.find((p) => p.id === 'house-2');
    const grid = gridFor(picture);
    // Walls (200..800 × 440..900): traced first. Roof: filled from the middle.
    const walls = [line(215, 470, 785, 470), line(785, 470, 785, 885), line(785, 885, 215, 885), line(215, 885, 215, 470)];
    const roof = [line(420, 330, 580, 330), line(400, 380, 600, 380)];
    expect(edgeFirst(grid, [...walls, ...roof], near)).toMatchObject({ regions: 2, regionsPassed: 1, passed: true });
  });

  it('REQ-92 parallel rows have low spread; a zigzag scribble has many reversals', () => {
    const smooth = directionStats(rows(260, 740, 20));
    expect(smooth.spread).toBeLessThan(0.05);
    expect(smooth.reversalsPer100).toBe(0);
    // Right then left on separate strokes is still one direction.
    const both = directionStats([line(230, 300, 770, 300), line(770, 320, 230, 320)]);
    expect(both.spread).toBeLessThan(0.05);
    const scribble = directionStats([zigzag(300, 40)]);
    expect(scribble.reversalsPer100).toBeGreaterThan(HABITS.maxReversalsPer100);
    const circles = directionStats([line(300, 300, 700, 300), line(300, 300, 300, 700), line(300, 300, 700, 700), line(700, 300, 300, 700)]);
    expect(circles.spread).toBeGreaterThan(HABITS.maxSpread);
  });

  it('REQ-92 same direction judges the fill strokes, not the edge tracing', () => {
    expect(sameDirection(squareGrid, [...border, ...rows(260, 740, 20)]).passed).toBe(true);
    expect(sameDirection(squareGrid, [...border, zigzag(260, 100)]).passed).toBe(false);
  });

  it('REQ-93 white holes over 1 % of a region are found; a thin strip along the border is ignored', () => {
    const { labels, w, h, regionCells } = squareGrid;
    const missedWhere = (test) => {
      const missed = new Uint8Array(w * h);
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        const i = y * w + x;
        if (labels[i] && test((x + 0.5) * CELL, (y + 0.5) * CELL)) missed[i] = 1;
      }
      return missed;
    };
    // A 100 × 100 hole in a 590 × 590 region is about 3 %.
    const gaps = findGaps(squareGrid, missedWhere((x, y) => x > 450 && x < 550 && y > 450 && y < 550));
    expect(gaps).toHaveLength(1);
    expect(gaps[0]).toMatchObject({ region: 1 });
    expect(gaps[0].x).toBeCloseTo(500, -1);
    expect(gaps[0].cells).toBeGreaterThan(regionCells[0] * 0.01);
    // A 20 × 20 hole is about 0.1 %: too small.
    expect(findGaps(squareGrid, missedWhere((x, y) => x > 490 && x < 510 && y > 490 && y < 510))).toEqual([]);
    // Uncoloured 5-unit strip right along the border: not a hole.
    expect(findGaps(squareGrid, missedWhere((x, y) => x < 210 || x > 790 || y < 210 || y > 790))).toEqual([]);
  });

  it('REQ-91 REQ-92 REQ-93 evaluateHabits combines all three', () => {
    const none = new Uint8Array(squareGrid.w * squareGrid.h);
    const good = evaluateHabits({ grid: squareGrid, strokes: [...border, ...rows(260, 740, 20)], missed: none, brushWidth: BRUSH_WIDTH[1] });
    expect(good).toMatchObject({ edge: true, smooth: true, noGaps: true, gaps: [] });
  });

  it('REQ-95 live coach: scribbling and starting in the middle each give one tip per picture', () => {
    const coach = createCoach({ grid: () => squareGrid, brushWidth: BRUSH_WIDTH[1] });
    const strokes = [line(300, 500, 700, 500)];
    expect(coach.afterStroke(strokes)).toBe(TIPS.edge);
    strokes.push(line(300, 520, 700, 520));
    expect(coach.afterStroke(strokes)).toBeNull();
    strokes.push(zigzag(300, 60));
    expect(coach.afterStroke(strokes)).toBe(TIPS.scribble);
    strokes.push(zigzag(560, 40));
    expect(coach.afterStroke(strokes)).toBeNull();

    const careful = createCoach({ grid: () => squareGrid, brushWidth: BRUSH_WIDTH[1] });
    expect(careful.afterStroke([border[0]])).toBeNull();
    expect(careful.afterStroke([border[0], ...rows(260, 740, 40)])).toBeNull();
  });
});
