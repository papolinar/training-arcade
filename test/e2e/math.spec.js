import { test, expect } from '@playwright/test';
import { openApp, expectReadable } from './helpers.js';

const SHOTS = 'test-results/math-shots';

/** Seeds settings once before boot; counts keydown listeners on document (REQ-81). */
async function seed(page, { global = {}, math = {} } = {}) {
  await page.addInitScript(({ global, math }) => {
    window.__keydownListeners = 0;
    const add = document.addEventListener.bind(document);
    const remove = document.removeEventListener.bind(document);
    document.addEventListener = (type, fn, opts) => {
      if (type === 'keydown') window.__keydownListeners++;
      return add(type, fn, opts);
    };
    document.removeEventListener = (type, fn, opts) => {
      if (type === 'keydown') window.__keydownListeners--;
      return remove(type, fn, opts);
    };
    if (!sessionStorage.getItem('seeded')) {
      localStorage.setItem('arc_settings', JSON.stringify({ global: { sound: false, length: 'quick', ...global }, games: { math } }));
      sessionStorage.setItem('seeded', '1');
    }
  }, { global, math });
}

async function startMath(page) {
  await openApp(page, '/');
  await page.getByTestId('card-math').click();
  await expect(page.getByTestId('game-home-math')).toBeVisible();
  await page.getByTestId('start').click();
  await expect(page.getByTestId('math')).toBeVisible();
}

/** Reads "8+?=15" from the sentence and returns the hidden number. */
async function answer(page) {
  const text = (await page.getByTestId('math-sentence').textContent()).replace(/\s/g, '');
  const [left, c] = text.split('=');
  const [a, b] = left.split(/[+−×÷]/);
  const op = left.match(/[+−×÷]/)[0];
  const n = (v) => Number(v);
  if (c === '?') return { '+': n(a) + n(b), '−': n(a) - n(b), '×': n(a) * n(b), '÷': n(a) / n(b) }[op];
  if (a === '?') return op === '+' ? n(c) - n(b) : n(c) + n(b);
  return op === '+' ? n(c) - n(a) : n(a) - n(c);
}

async function tapNumber(page, value) {
  for (const d of String(value)) await page.getByTestId(`pad-${d}`).click();
  await page.getByTestId('pad-ok').click();
}

const wrong = (right) => (right === 9 ? 8 : right + 1);

async function expectProblem(page, n) {
  await expect(page.getByTestId('math-progress')).toHaveText(`Problem ${n} of 5`);
}

test('REQ-80 REQ-73 REQ-74 REQ-75 REQ-76 one set on the pad: right, wrong then right, shown, hint, keys → score 70', async ({ page }) => {
  await seed(page);
  await startMath(page);

  await expectProblem(page, 1);
  await tapNumber(page, await answer(page));
  await expect(page.getByTestId('math-message')).toHaveText('Yes! Right on the first try!');

  await expectProblem(page, 2);
  const second = await answer(page);
  await tapNumber(page, wrong(second));
  await expect(page.getByTestId('math-message')).toHaveText('Not quite. Try again!');
  await expect(page.getByTestId('math-answer')).toHaveText('?');
  await tapNumber(page, second);
  await expect(page.getByTestId('math-message')).toHaveText('Yes! You got it!');

  await expectProblem(page, 3);
  const third = await answer(page);
  await tapNumber(page, wrong(third));
  await tapNumber(page, wrong(third));
  await expect(page.getByTestId('math-answer')).toHaveText(String(third));
  await expect(page.getByTestId('math-message')).toContainText(`The answer is ${third}`);
  await expect(page.getByTestId('math-picture').locator('svg')).toBeVisible();
  await page.getByTestId('math-next').click();

  await expectProblem(page, 4);
  await expect(page.getByTestId('math-picture')).toBeHidden();
  await page.getByTestId('math-hint').click();
  await expect(page.getByTestId('math-picture').locator('svg')).toBeVisible();
  await tapNumber(page, await answer(page));
  await expect(page.getByTestId('math-message')).toHaveText('Yes! Right on the first try!');

  await expectProblem(page, 5);
  const fifth = await answer(page);
  await page.keyboard.press('9');
  await page.keyboard.press('Backspace');
  await expect(page.getByTestId('math-answer')).toHaveText('?');
  for (const d of String(fifth)) await page.keyboard.press(d);
  await page.keyboard.press('Enter');

  await expect(page.getByTestId('result-card')).toBeVisible();
  await expect(page.getByTestId('result-card')).toContainText('70');
  await expect(page.getByTestId('result-card')).toContainText('3 right first try, 1 on the second try, 1 answer shown');
  expect(await page.evaluate(() => document.querySelectorAll('input, textarea, [contenteditable]').length)).toBe(0);
});

test('REQ-73 empty ✓ does nothing; at most 3 digits; pad keys are big enough', async ({ page }, info) => {
  await seed(page);
  await startMath(page);
  await page.getByTestId('pad-ok').click();
  await expect(page.getByTestId('math-message')).toHaveText('');
  await expectProblem(page, 1);
  for (const d of '1234') await page.getByTestId(`pad-${d}`).click();
  await expect(page.getByTestId('math-answer')).toHaveText('123');
  const box = await page.getByTestId('pad-5').boundingBox();
  const min = info.project.name === 'iphone' ? 56 : 64;
  expect(box.height).toBeGreaterThanOrEqual(min);
  expect(box.width).toBeGreaterThanOrEqual(min);
  const active = await page.evaluate(() => document.activeElement?.tagName);
  expect(['INPUT', 'TEXTAREA']).not.toContain(active);
});

test('REQ-72 × and ÷ always show their picture', async ({ page }) => {
  await seed(page, { math: { op_add: false, op_sub: false, op_mul: true, op_div: true } });
  await startMath(page);
  for (let n = 1; n <= 5; n++) {
    await expectProblem(page, n);
    await expect(page.getByTestId('math-picture').locator('svg')).toBeVisible();
    await tapNumber(page, await answer(page));
  }
  await expect(page.getByTestId('result-card')).toContainText('All 5 right on the first try!');
});

test('REQ-80 REQ-66 reload mid-World shows the same problems', async ({ page }) => {
  await seed(page);
  await startMath(page);
  for (let n = 1; n <= 5; n++) {
    await expectProblem(page, n);
    await tapNumber(page, await answer(page));
  }
  await page.getByTestId('result-next').click();
  await expectProblem(page, 1);
  const before = await page.getByTestId('math-sentence').textContent();
  await page.reload();
  await expect(page.locator('html[data-ready="true"]')).toHaveCount(1);
  if (!(await page.getByTestId('math').isVisible())) {
    await page.getByTestId('start').click();
  }
  await expect(page.getByTestId('round-count')).toHaveText('Round 2 of 3');
  await expect(page.getByTestId('math-sentence')).toHaveText(before);
});

test('REQ-77 Beat the clock: running out is a wrong try, twice shows the answer', async ({ page }) => {
  await page.clock.install();
  await seed(page, { math: { clock: true, level: 1 } });
  await startMath(page);
  await expect(page.getByTestId('math-timer')).toBeVisible();
  await page.clock.runFor(21_000);
  await expect(page.getByTestId('math-message')).toHaveText("Time's up! Try again.");
  await page.clock.runFor(21_000);
  await expect(page.getByTestId('math-message')).toContainText("Time's up. The answer is");
  await expect(page.getByTestId('math-next')).toBeVisible();
});

test('REQ-77 Beat the clock off: no timer', async ({ page }) => {
  await seed(page);
  await startMath(page);
  await expect(page.getByTestId('math-timer')).toHaveCount(0);
});

test('REQ-81 leaving a set removes its key listener', async ({ page }) => {
  await seed(page);
  await openApp(page, '/');
  const idle = await page.evaluate(() => window.__keydownListeners);
  await page.getByTestId('card-math').click();
  await page.getByTestId('start').click();
  await expect(page.getByTestId('math')).toBeVisible();
  expect(await page.evaluate(() => window.__keydownListeners)).toBe(idle + 1);
  await page.getByTestId('round-back').click();
  await expect(page.getByTestId('game-home-math')).toBeVisible();
  expect(await page.evaluate(() => window.__keydownListeners)).toBe(idle);
});

for (const theme of ['notebook', 'blocks', 'platformer']) {
  test(`REQ-79 ${theme}: Math round is readable`, async ({ page }, info) => {
    await seed(page, { global: { theme }, math: { op_mul: true, op_div: true } });
    await startMath(page);
    await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
    await expectReadable(page, ['.math-num', '.math-progress', '.math-key.digit']);
    await expectReadable(page, ['.math-key.ok'], 3);
    await page.getByTestId('math-hint').click();
    await page.screenshot({ path: `${SHOTS}/${info.project.name}-${theme}.png` });
  });
}
