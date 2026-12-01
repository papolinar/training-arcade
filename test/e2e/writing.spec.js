import { test, expect } from '@playwright/test';
import { openApp } from './helpers.js';

/** Seeds settings before the app boots (Quick = 16 rounds: name round is index 13). */
async function seedSettings(page, global) {
  await page.addInitScript((value) => {
    if (!sessionStorage.getItem('seeded')) {
      localStorage.setItem('arc_settings', JSON.stringify({ global: value, games: {} }));
      sessionStorage.setItem('seeded', '1');
    }
  }, global);
}

async function startWriting(page) {
  await openApp(page, '/');
  await page.getByTestId('card-writing').click();
  await expect(page.getByTestId('game-home-writing')).toBeVisible();
  await page.getByTestId('start').click();
  await expect(page.getByTestId('round-writing')).toBeVisible();
  await expect(page.locator('[data-testid="writing-sheet"][data-ready="true"]')).toHaveCount(1);
}

/** Scribbles left-right across the middle band of the sheet with the mouse. */
async function scribble(page) {
  const box = await page.getByTestId('writing-sheet').boundingBox();
  const rows = 4;
  for (let r = 0; r < rows; r++) {
    const y = box.y + box.height * (0.35 + (0.3 * r) / (rows - 1));
    await page.mouse.move(box.x + box.width * 0.1, y);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width * 0.9, y, { steps: 12 });
    await page.mouse.up();
  }
}

const inkPixels = (page) => page.evaluate(() => {
  const canvas = document.querySelector('[data-testid="writing-sheet"] canvas[data-layer="ink"]');
  const data = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data;
  let n = 0;
  for (let i = 3; i < data.length; i += 4) if (data[i] > 0) n++;
  return n;
});

async function skipTo(page, index) {
  for (let i = 0; i < index; i++) await page.getByTestId('round-skip').click();
  await expect(page.getByTestId('round-count')).toHaveText(`Round ${index + 1} of 16`);
}

test.beforeEach(async ({ page }) => {
  await seedSettings(page, { length: 'quick', name: 'Sam', sound: false });
});

test('REQ-34 REQ-28 REQ-29 trace one item, Done, see the shared results card', async ({ page }) => {
  await startWriting(page);
  await expect(page.getByTestId('writing-category')).toHaveText('Capital letters');
  await expect(page.getByTestId('round-count')).toHaveText('Round 1 of 16');

  await page.getByTestId('writing-done').click();
  await expect(page.getByTestId('toast')).toHaveText('Trace the gray letters first!');
  await expect(page.getByTestId('result-card')).toHaveCount(0);

  await scribble(page);
  const before = await inkPixels(page);
  expect(before).toBeGreaterThan(0);
  await page.getByTestId('writing-done').click();

  await expect(page.getByTestId('result-card')).toBeVisible();
  await expect(page.getByTestId('result-score')).toHaveText(/^Score \d{1,3} out of 100$/);
  await expect(page.getByTestId('result-feedback')).toHaveText(/missed|outside|Super/);
  await expect(page.locator('[data-testid="writing-sheet"][data-scored="true"]')).toHaveCount(1);
  // The orange/red overlay adds pixels on top of the ink.
  expect(await inkPixels(page)).toBeGreaterThan(before);

  await page.getByTestId('result-next').click();
  await expect(page.getByTestId('round-count')).toHaveText('Round 2 of 16');
});

test('REQ-25 Undo removes the last stroke and Clear removes all ink', async ({ page }) => {
  await startWriting(page);
  await scribble(page);
  const full = await inkPixels(page);
  await page.getByTestId('writing-undo').click();
  const afterUndo = await inkPixels(page);
  expect(afterUndo).toBeLessThan(full);
  expect(afterUndo).toBeGreaterThan(0);
  await page.getByTestId('writing-clear').click();
  expect(await inkPixels(page)).toBe(0);
});

test('REQ-25 after the Pencil touches the sheet, finger strokes are ignored', async ({ page }) => {
  await startWriting(page);
  const stroke = (pointerType, pointerId, y) => page.evaluate(({ pointerType, pointerId, y }) => {
    const canvas = document.querySelector('[data-testid="writing-sheet"] canvas[data-layer="ink"]');
    const r = canvas.getBoundingClientRect();
    const fire = (type, x) => canvas.dispatchEvent(new PointerEvent(type, {
      pointerType, pointerId, isPrimary: true, bubbles: true, cancelable: true, clientX: r.left + r.width * x, clientY: r.top + r.height * y,
    }));
    fire('pointerdown', 0.2);
    for (let x = 0.25; x <= 0.8; x += 0.05) fire('pointermove', x);
    fire('pointerup', 0.8);
  }, { pointerType, pointerId, y });

  await stroke('touch', 11, 0.3);
  const afterFinger = await inkPixels(page);
  expect(afterFinger).toBeGreaterThan(0);
  await stroke('pen', 12, 0.5);
  const afterPen = await inkPixels(page);
  expect(afterPen).toBeGreaterThan(afterFinger);
  await stroke('touch', 13, 0.7);
  expect(await inkPixels(page)).toBe(afterPen);
});

test('REQ-30 Show me is offered for letters and not for sentences', async ({ page }) => {
  await startWriting(page);
  await expect(page.getByTestId('writing-showme')).toBeVisible();
  await skipTo(page, 14);
  await expect(page.getByTestId('writing-category')).toHaveText('Silly sentences');
  await expect(page.getByTestId('writing-showme')).toBeHidden();
});

test('REQ-23 punctuation rounds show what to look for', async ({ page }) => {
  await startWriting(page);
  await skipTo(page, 11);
  await expect(page.getByTestId('writing-category')).toHaveText('Punctuation');
  await expect(page.getByTestId('writing-hint')).toHaveText(/^Find the /);
});

test('REQ-24 a name round traces the Name setting; changing Name clears its score', async ({ page }) => {
  await startWriting(page);
  await skipTo(page, 13);
  await expect(page.getByTestId('writing-category')).toHaveText('My name');
  await scribble(page);
  await page.getByTestId('writing-done').click();
  await expect(page.getByTestId('result-card')).toBeVisible();
  await page.getByTestId('round-back').click();
  await expect(page.getByTestId('progress-label')).toHaveText('1 of 16 done');

  await page.getByTestId('open-settings').click();
  await page.getByTestId('tab-global').click();
  await page.getByTestId('input-name').fill('Max');
  await page.getByTestId('input-name').press('Enter');
  await page.getByTestId('settings-close').click();
  await expect(page.getByTestId('progress-label')).toHaveText('0 of 16 done');
});

test('REQ-24 with no Name set, the name round asks for a grown-up', async ({ page }) => {
  await page.addInitScript(() => {
    const s = JSON.parse(localStorage.getItem('arc_settings') ?? '{"global":{}}');
    s.global.name = '';
    localStorage.setItem('arc_settings', JSON.stringify(s));
  });
  await startWriting(page);
  await skipTo(page, 13);
  await expect(page.getByTestId('writing-empty')).toContainText('add your name');
  await expect(page.getByTestId('writing-done')).toHaveCount(0);
});

test('REQ-32 REQ-33 the World resumes after a reload and the card shows category scores', async ({ page }) => {
  await startWriting(page);
  await scribble(page);
  await page.getByTestId('writing-done').click();
  await expect(page.getByTestId('result-card')).toBeVisible();

  await page.reload();
  await expect(page.locator('html[data-ready="true"]')).toHaveCount(1);
  await expect(page.getByTestId('game-home-writing')).toBeVisible();
  await expect(page.getByTestId('progress-label')).toHaveText('1 of 16 done');

  await page.getByTestId('go-home').click();
  await expect(page.getByTestId('card-writing').getByTestId('card-sub')).toHaveText(/^1 of 16 done · ABC \d+$/);
});

test('REQ-32 rotating re-lays out the sheet and clears the ink', async ({ page }) => {
  await startWriting(page);
  await scribble(page);
  expect(await inkPixels(page)).toBeGreaterThan(0);
  const { width, height } = page.viewportSize();
  await page.setViewportSize({ width: height, height: width });
  await expect.poll(() => inkPixels(page)).toBe(0);
  await expect(page.locator('[data-testid="writing-sheet"][data-ready="true"]')).toHaveCount(1);
  await scribble(page);
  await page.getByTestId('writing-done').click();
  await expect(page.getByTestId('result-card')).toBeVisible();
});
