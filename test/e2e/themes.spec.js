import { test, expect } from '@playwright/test';
import { openApp, startPlaying, finishWithScore } from './helpers.js';

const THEMES = ['notebook', 'blocks', 'platformer'];
const SHOTS = 'test-results/theme-shots';

/** Seeds settings once before the app boots. */
async function seed(page, global, games = {}) {
  await page.addInitScript(({ global, games }) => {
    if (!sessionStorage.getItem('seeded')) {
      localStorage.setItem('arc_settings', JSON.stringify({ global: { sound: false, length: 'quick', ...global }, games }));
      localStorage.setItem('arc_calib', JSON.stringify({ ipad: 0, iphone: 0, other: 0 }));
      sessionStorage.setItem('seeded', '1');
    }
  }, { global, games });
}

/**
 * WCAG contrast of each element's text against the first opaque background behind it.
 * Returns the lowest ratio per selector.
 */
function lowestContrast(page, selectors) {
  return page.evaluate((list) => {
    const parse = (c) => (c.match(/[\d.]+/g) ?? []).map(Number);
    const lum = ([r, g, b]) => {
      const lin = [r, g, b].map((v) => v / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
      return 0.2126 * lin[0] + 0.7152 * lin[1] + 0.0722 * lin[2];
    };
    const backgroundOf = (el) => {
      for (let node = el; node; node = node.parentElement) {
        const rgba = parse(getComputedStyle(node).backgroundColor);
        if (rgba.length === 3 || rgba[3] === 1) return rgba;
      }
      return null;
    };
    const out = {};
    for (const selector of list) {
      const ratios = [...document.querySelectorAll(selector)].map((el) => {
        const bg = backgroundOf(el);
        if (!bg) return null;
        const [hi, lo] = [lum(parse(getComputedStyle(el).color)), lum(bg)].sort((a, b) => b - a);
        return (hi + 0.05) / (lo + 0.05);
      }).filter((r) => r != null);
      out[selector] = ratios.length ? Math.min(...ratios) : null;
    }
    return out;
  }, selectors);
}

async function expectReadable(page, selectors, min = 4.5) {
  const ratios = await lowestContrast(page, selectors);
  for (const [selector, ratio] of Object.entries(ratios)) {
    expect(ratio, `${selector} has text on an opaque background`).not.toBeNull();
    expect(ratio, `${selector} contrast`).toBeGreaterThanOrEqual(min);
  }
}

const frameImage = (page) => page.evaluate(() => getComputedStyle(document.body).backgroundImage);
const stickerFace = (page) => page.evaluate(() => document.getElementById('arc-sticker-face')?.innerHTML ?? '');

for (const theme of THEMES) {
  test(`REQ-54 REQ-61 ${theme}: home, game home, round and results card are themed and readable`, async ({ page }, info) => {
    await seed(page, { theme });
    await openApp(page);
    await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
    const image = await frameImage(page);
    if (theme === 'notebook') expect(image).toContain('repeating-linear-gradient');
    else expect(image).toContain('data:image/svg+xml');
    await expectReadable(page, ['.card h2', '.card .sub']);
    await page.screenshot({ path: `${SHOTS}/${info.project.name}-${theme}-1-home.png` });

    await page.getByTestId('card-writing').click();
    await expect(page.getByTestId('game-home-writing')).toBeVisible();
    await expectReadable(page, ['.panel .headline']);
    await page.screenshot({ path: `${SHOTS}/${info.project.name}-${theme}-2-game-home.png` });

    await page.getByTestId('start').click();
    await expect(page.locator('[data-testid="writing-sheet"][data-ready="true"]')).toHaveCount(1);
    // The practice area keeps the Notebook paper in every theme.
    const paper = await page.evaluate(() => getComputedStyle(document.querySelector('.writing-sheet') ?? document.querySelector('.stage')).getPropertyValue('--paper').trim());
    expect(paper.toLowerCase()).toBe('#fffef8');
    await expectReadable(page, ['[data-testid="writing-category"]']);
    await page.screenshot({ path: `${SHOTS}/${info.project.name}-${theme}-3-writing.png` });

    await openApp(page);
    await page.getByTestId('card-demo').click();
    await startPlaying(page);
    await finishWithScore(page, 100);
    await expectReadable(page, ['.result .msg', '.result .score', '.result .feedback', '.result .btn']);
    await expect(page.getByTestId('result-card').getByTestId('rank-sticker')).toHaveAttribute('data-rank', 'S');
    await page.waitForTimeout(400);
    await page.screenshot({ path: `${SHOTS}/${info.project.name}-${theme}-4-results.png` });
  });

  test(`REQ-61 ${theme}: the Rhythm lane stays readable`, async ({ page }) => {
    await seed(page, { theme });
    await openApp(page, '/');
    await page.getByTestId('card-rhythm').click();
    await page.getByTestId('start').click();
    await expect(page.locator('.rhythm-round')).toHaveCount(1);
    await expectReadable(page, ['.rhythm-phase', '.syllable:not(.rest):not(.hold-syllable)']);
    await expectReadable(page, ['.rhythm-pad'], 3);
  });
}

test('REQ-56 Blocks uses the bundled pixel font for headings and Andika for reading text', async ({ page }) => {
  await seed(page, { theme: 'blocks' });
  await openApp(page);
  const fonts = await page.evaluate(async () => {
    await document.fonts.ready;
    return {
      heading: getComputedStyle(document.querySelector('.card h2')).fontFamily,
      body: getComputedStyle(document.querySelector('.card .sub')).fontFamily,
      loaded: document.fonts.check('600 30px "Jersey 10"'),
    };
  });
  expect(fonts.heading).toMatch(/^"?Jersey 10/);
  expect(fonts.body).toMatch(/^"?Andika/);
  expect(fonts.loaded).toBe(true);
  expect(await page.evaluate(() => getComputedStyle(document.querySelector('.btn')).borderTopLeftRadius)).toBe('0px');
});

test('REQ-57 Platformer: coin sticker sparkles on rank S only', async ({ page }) => {
  await seed(page, { theme: 'platformer' });
  await openApp(page);
  await page.getByTestId('card-demo').click();
  await startPlaying(page);
  await finishWithScore(page, 100);
  const sparkles = page.getByTestId('result-card').getByTestId('sticker-sparkles');
  await expect(sparkles).toBeVisible();
  await page.getByTestId('result-again').click();
  await finishWithScore(page, 80);
  await expect(page.getByTestId('result-card').getByTestId('sticker-sparkles')).toHaveCount(0);
});

test('REQ-57 sparkles are hidden outside Platformer', async ({ page }) => {
  await seed(page, { theme: 'notebook' });
  await openApp(page);
  await page.getByTestId('card-demo').click();
  await startPlaying(page);
  await finishWithScore(page, 100);
  await expect(page.getByTestId('result-card').getByTestId('sticker-sparkles')).toBeHidden();
});

test('REQ-59 REQ-60 switching the theme in Settings applies at once, stickers included', async ({ page }) => {
  await seed(page, {});
  await openApp(page);
  await page.getByTestId('card-demo').click();
  await startPlaying(page);
  await finishWithScore(page, 100);
  await page.getByTestId('round-back').click();
  await expect(page.getByTestId('game-home-demo')).toBeVisible();
  expect(await stickerFace(page)).toContain('<path');

  await page.getByTestId('open-settings').click();
  await page.getByTestId('tab-global').click();
  await page.getByTestId('setting-theme').getByRole('button', { name: 'Platformer' }).click();
  // Applied under the open sheet, before it closes.
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'platformer');
  expect(await stickerFace(page)).toContain('<circle');
  await page.getByTestId('setting-theme').getByRole('button', { name: 'Blocks' }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'blocks');
  expect(await stickerFace(page)).toMatch(/<path d="M22,4H78/);
  await page.getByTestId('settings-close').click();

  // The World carries on in the new theme.
  await page.getByTestId('start').click();
  await expect(page.getByTestId('round-count')).toHaveText('Round 2 of 3');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'blocks');
});

test('REQ-60 a game can override the theme; "Use all-games setting" clears it', async ({ page }) => {
  await seed(page, { theme: 'blocks' });
  await openApp(page, '/');
  await page.getByTestId('card-rhythm').click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'blocks');
  await page.getByTestId('open-settings').click();
  await page.getByTestId('tab-game').click();
  await page.getByTestId('setting-theme').getByRole('button', { name: 'Platformer' }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'platformer');
  await page.getByTestId('settings-close').click();

  await page.getByTestId('go-home').click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'blocks');
  await page.getByTestId('card-rhythm').click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'platformer');

  await page.getByTestId('open-settings').click();
  await page.getByTestId('tab-game').click();
  await page.getByTestId('use-global-theme').click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'blocks');
});
