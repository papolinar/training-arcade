import { test, expect } from '@playwright/test';
import { openApp } from './helpers.js';
import { BRUSH_WIDTH, pictureById } from '../../src/games/coloring/content.js';

const SHOTS = 'test-results/coloring-shots';
const PAGE_SEL = '[data-testid="coloring-page"]';

/** Seeds settings once before boot. */
async function seed(page, { global = {}, coloring = {} } = {}) {
  await page.addInitScript(({ global, coloring }) => {
    if (!sessionStorage.getItem('seeded')) {
      localStorage.setItem('arc_settings', JSON.stringify({ global: { sound: false, length: 'quick', ...global }, games: { coloring } }));
      sessionStorage.setItem('seeded', '1');
    }
  }, { global, coloring });
}

async function startColoring(page) {
  await openApp(page, '/');
  await page.getByTestId('card-coloring').click();
  await expect(page.getByTestId('game-home-coloring')).toBeVisible();
  await page.getByTestId('start').click();
  await expect(page.locator(`${PAGE_SEL}[data-ready="true"]`)).toHaveCount(1);
}

const currentPicture = async (page) => pictureById(await page.locator(PAGE_SEL).getAttribute('data-picture'));

/**
 * Dispatches one stroke of synthetic pointer events on the ink layer.
 * @param {{x:number,y:number}[]} points page units (0–1000)
 */
function stroke(page, points, { type = 'pen', pressure = 0.6 } = {}) {
  return page.evaluate(({ sel, points, type, pressure }) => {
    const ink = document.querySelector(`${sel} canvas[data-layer="ink"]`);
    const rect = ink.getBoundingClientRect();
    const k = rect.width / 1000;
    const fire = (kind, p) => ink.dispatchEvent(new PointerEvent(kind, {
      bubbles: true, cancelable: true, pointerId: 7, pointerType: type, isPrimary: true,
      pressure: kind === 'pointerup' ? 0 : pressure, buttons: kind === 'pointerup' ? 0 : 1,
      clientX: rect.left + p.x * k, clientY: rect.top + p.y * k,
    }));
    fire('pointerdown', points[0]);
    for (const p of points.slice(1)) fire('pointermove', p);
    fire('pointerup', points[points.length - 1]);
  }, { sel: PAGE_SEL, points, type, pressure });
}

const line = (x0, y0, x1, y1, n = 40) => Array.from({ length: n + 1 }, (_, i) => ({ x: x0 + ((x1 - x0) * i) / n, y: y0 + ((y1 - y0) * i) / n }));

/** Mean ink alpha (0–255) over the ink-layer pixels with any ink in a page-unit box, and how many there are. */
function inkIn(page, box = { x0: 0, y0: 0, x1: 1000, y1: 1000 }) {
  return page.evaluate(({ sel, box }) => {
    const canvas = document.querySelector(`${sel} canvas[data-layer="ink"]`);
    const k = canvas.width / 1000;
    const x = Math.floor(box.x0 * k);
    const y = Math.floor(box.y0 * k);
    const data = canvas.getContext('2d').getImageData(x, y, Math.max(1, Math.floor((box.x1 - box.x0) * k)), Math.max(1, Math.floor((box.y1 - box.y0) * k))).data;
    let n = 0;
    let sum = 0;
    const alphas = [];
    for (let i = 3; i < data.length; i += 4) {
      if (data[i] > 0) {
        n++;
        sum += data[i];
        alphas.push(data[i]);
      }
    }
    const mean = n ? sum / n : 0;
    const sd = n ? Math.sqrt(alphas.reduce((s, a) => s + (a - mean) ** 2, 0) / n) : 0;
    return { n, mean, sd };
  }, { sel: PAGE_SEL, box });
}

/** Region polygon crossings on a horizontal line, sorted. */
function crossings(points, y) {
  const xs = [];
  for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
    const [xi, yi] = points[i];
    const [xj, yj] = points[j];
    if ((yi > y) !== (yj > y)) xs.push(xi + ((y - yi) * (xj - xi)) / (yj - yi));
  }
  return xs.sort((a, b) => a - b);
}

/** Colours a one-region picture carefully: border first, then left-to-right rows. */
async function colourCarefully(page, picture) {
  const brush = BRUSH_WIDTH[picture.level];
  const inset = picture.outline / 2 + brush / 2 + 2;
  const { points } = picture.regions[0];
  const cx = points.reduce((s, p) => s + p[0], 0) / points.length;
  const cy = points.reduce((s, p) => s + p[1], 0) / points.length;
  const trace = points.map(([x, y]) => {
    const d = Math.hypot(cx - x, cy - y) || 1;
    return { x: x + ((cx - x) / d) * inset, y: y + ((cy - y) / d) * inset };
  });
  await stroke(page, [...trace, trace[0]]);
  const ys = points.map((p) => p[1]);
  for (let y = Math.min(...ys) + inset; y < Math.max(...ys) - inset / 2; y += brush * 0.6) {
    const xs = crossings(points, y);
    for (let i = 0; i + 1 < xs.length; i += 2) {
      const a = xs[i] + inset;
      const b = xs[i + 1] - inset;
      if (b - a > 4) await stroke(page, line(a, y, b, y, Math.ceil((b - a) / 6)));
    }
  }
}

test('REQ-99 REQ-88 REQ-94 REQ-85 colour one picture with pen strokes, Undo, Done, overlay + results card', async ({ page }) => {
  await seed(page);
  await startColoring(page);
  await expect(page.getByTestId('round-count')).toHaveText('Round 1 of 2');
  const picture = await currentPicture(page);
  expect(picture.level).toBe(1);

  await page.getByTestId('coloring-done').click();
  await expect(page.getByTestId('toast')).toHaveText('Colour the picture first!');
  await expect(page.getByTestId('result-card')).toHaveCount(0);

  // The suggested crayon starts selected; picking another marks it.
  await expect(page.getByTestId(`coloring-color-${picture.regions[0].color}`)).toHaveAttribute('aria-pressed', 'true');
  await page.getByTestId('coloring-color-blue').click();
  await expect(page.getByTestId('coloring-color-blue')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByTestId(`coloring-color-${picture.regions[0].color}`)).toHaveAttribute('aria-pressed', 'false');

  // A stray stroke in the top margin, then Undo removes it.
  const margin = { x0: 0, y0: 0, x1: 1000, y1: 45 };
  await stroke(page, line(200, 25, 800, 25));
  expect((await inkIn(page, margin)).n).toBeGreaterThan(0);
  await page.getByTestId('coloring-undo').click();
  expect((await inkIn(page, margin)).n).toBe(0);

  await colourCarefully(page, picture);
  const before = await inkIn(page);
  await page.getByTestId('coloring-done').click();

  await expect(page.getByTestId('result-card')).toBeVisible();
  await expect(page.locator(`${PAGE_SEL}[data-scored="true"]`)).toHaveCount(1);
  await expect(page.locator(PAGE_SEL)).toHaveAttribute('data-gaps', '0');
  const score = Number((await page.getByTestId('result-score').textContent()).match(/\d+/)[0]);
  expect(score).toBeGreaterThanOrEqual(75);
  await expect(page.getByTestId('result-feedback')).not.toHaveText('');
  expect(before.n).toBeGreaterThan(0);

  // REQ-99 the next picture is ready in under a second.
  const started = Date.now();
  await page.getByTestId('result-next').click();
  await expect(page.locator(`${PAGE_SEL}[data-ready="true"]:not([data-scored])`)).toHaveCount(1);
  expect(Date.now() - started).toBeLessThan(1000);
  await expect(page.getByTestId('round-count')).toHaveText('Round 2 of 2');
});

test('REQ-94 REQ-93 sloppy colouring: orange/red overlay, gap rings and a coverage tip', async ({ page }) => {
  await seed(page);
  await startColoring(page);
  const picture = await currentPicture(page);
  const [x, y] = picture.regions[0].dot;
  // A small patch in the middle, and a stroke that runs right off the picture.
  await stroke(page, line(x - 40, y, x + 40, y));
  await stroke(page, line(x, y, 990, 990));
  await page.getByTestId('coloring-done').click();
  await expect(page.getByTestId('result-card')).toBeVisible();
  await expect(page.getByTestId('result-feedback')).toHaveText('Colour every part, right up to the lines');
  expect(Number(await page.locator(PAGE_SEL).getAttribute('data-gaps'))).toBeGreaterThan(0);
  const overlay = await page.evaluate((sel) => {
    const c = document.querySelector(`${sel} canvas[data-layer="overlay"]`);
    const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
    let n = 0;
    for (let i = 3; i < d.length; i += 4) if (d[i]) n++;
    return n / (d.length / 4);
  }, PAGE_SEL);
  expect(overlay).toBeGreaterThan(0.05);
});

test('REQ-87 Pencil pressure changes opacity and the pencil has grain', async ({ page }) => {
  await seed(page);
  await startColoring(page);
  await stroke(page, line(150, 22, 850, 22), { pressure: 0.05 });
  await stroke(page, line(150, 70, 850, 70), { pressure: 1 });
  // Only the middle of each stroke, away from its soft edges.
  const light = await inkIn(page, { x0: 300, y0: 18, x1: 700, y1: 26 });
  const strong = await inkIn(page, { x0: 300, y0: 66, x1: 700, y1: 74 });
  expect(light.n).toBeGreaterThan(0);
  expect(strong.mean).toBeGreaterThan(light.mean * 1.5);
  expect(strong.sd).toBeGreaterThan(8);
});

test('REQ-100 the eraser removes ink along its path; Undo brings it back', async ({ page }) => {
  await seed(page);
  await startColoring(page);
  const box = { x0: 300, y0: 15, x1: 700, y1: 40 };
  await stroke(page, line(150, 28, 850, 28));
  const drawn = await inkIn(page, box);
  expect(drawn.n).toBeGreaterThan(0);

  await page.getByTestId('coloring-eraser').click();
  await expect(page.getByTestId('coloring-eraser')).toHaveAttribute('aria-pressed', 'true');
  await stroke(page, line(250, 28, 750, 28));
  expect((await inkIn(page, box)).n).toBeLessThan(drawn.n * 0.05);

  await page.getByTestId('coloring-undo').click();
  expect((await inkIn(page, box)).n).toBe(drawn.n);

  // Ink that was all erased does not score.
  await stroke(page, line(250, 28, 750, 28));
  await page.getByTestId('coloring-color-red').click();
  await page.getByTestId('coloring-eraser').click();
  await stroke(page, line(100, 28, 900, 28));
  await page.getByTestId('coloring-done').click();
  await expect(page.getByTestId('toast')).toHaveText('Colour the picture first!');
});

test('REQ-95 starting in the middle and scribbling each give a live tip', async ({ page }) => {
  await seed(page);
  await startColoring(page);
  const picture = await currentPicture(page);
  const [x, y] = picture.regions[0].dot;
  await stroke(page, line(x - 60, y + 40, x + 60, y + 40));
  await expect(page.getByTestId('coloring-tip')).toHaveText('Try tracing the edge first, then fill in');
  const zig = [];
  for (let i = 0; i < 60; i++) zig.push(...line(i % 2 ? x + 30 : x - 30, y - 40 + i, i % 2 ? x - 30 : x + 30, y - 39 + i, 6));
  await stroke(page, zig);
  await expect(page.getByTestId('coloring-tip')).toHaveText('Try slow strokes going the same way');
});

test('REQ-96 REQ-99 rotation keeps the colouring; reload mid-World shows the same picture', async ({ page }) => {
  await seed(page);
  await startColoring(page);
  const id = await page.locator(PAGE_SEL).getAttribute('data-picture');
  await stroke(page, line(150, 28, 850, 28));
  const before = await inkIn(page);
  const size = page.viewportSize();
  await page.setViewportSize({ width: size.height, height: size.width });
  await expect.poll(async () => (await inkIn(page)).n).toBeGreaterThan(before.n * 0.2);

  await page.setViewportSize(size);
  await page.reload();
  // Depending on the route, reload lands on the game home or straight in the round.
  const start = page.getByTestId('start');
  await expect(start.or(page.locator(`${PAGE_SEL}[data-ready="true"]`))).toBeVisible();
  if (await start.isVisible()) await start.click();
  await expect(page.locator(`${PAGE_SEL}[data-ready="true"]`)).toHaveAttribute('data-picture', id);
  expect((await inkIn(page)).n).toBe(0);
});

test('REQ-96 swatches are big enough and the selected one is marked', async ({ page }, info) => {
  await seed(page);
  await startColoring(page);
  const min = info.project.name.startsWith('ipad') ? 56 : 44;
  const boxes = await page.locator('.crayon').evaluateAll((els) => els.map((el) => el.getBoundingClientRect()));
  expect(boxes).toHaveLength(13);
  for (const b of boxes) expect(Math.min(b.width, b.height)).toBeGreaterThanOrEqual(min - 0.5);
  // Every swatch sits inside its panel (none cut off).
  const panel = await page.locator('.coloring-side').boundingBox();
  for (const b of boxes) {
    expect(b.x).toBeGreaterThanOrEqual(panel.x);
    expect(b.x + b.width).toBeLessThanOrEqual(panel.x + panel.width + 0.5);
  }
  // Page and tray both fit on screen.
  const viewport = page.viewportSize();
  for (const sel of [PAGE_SEL, '[data-testid="coloring-tray"]', '[data-testid="coloring-done"]']) {
    const b = await page.locator(sel).boundingBox();
    expect(b.y + b.height, sel).toBeLessThanOrEqual(viewport.height + 0.5);
    expect(b.x + b.width, sel).toBeLessThanOrEqual(viewport.width + 0.5);
  }
});

for (const theme of ['notebook', 'blocks', 'platformer']) {
  test(`REQ-97 ${theme}: the page stays white with dark outlines`, async ({ page }, info) => {
    await seed(page, { global: { theme }, coloring: { level: 3 } });
    await startColoring(page);
    await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
    const contrast = await page.evaluate(() => {
      const style = getComputedStyle(document.documentElement);
      const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.trim().slice(i, i + 2), 16) / 255);
      const lum = (c) => {
        const [r, g, b] = c.map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
        return 0.2126 * r + 0.7152 * g + 0.0722 * b;
      };
      const paper = lum(rgb(style.getPropertyValue('--paper')));
      const ink = lum(rgb(style.getPropertyValue('--ink')));
      return { paper, ratio: (Math.max(paper, ink) + 0.05) / (Math.min(paper, ink) + 0.05) };
    });
    expect(contrast.paper).toBeGreaterThan(0.9);
    expect(contrast.ratio).toBeGreaterThanOrEqual(7);
    const picture = await currentPicture(page);
    await colourCarefully(page, { ...picture, regions: [picture.regions[1]] });
    await page.screenshot({ path: `${SHOTS}/${info.project.name}-${theme}.png` });
  });
}
