import { test, expect } from '@playwright/test';
import { openApp } from './helpers.js';

const THEMES = ['notebook', 'blocks', 'platformer'];

async function seed(page, theme) {
  await page.addInitScript((theme) => {
    if (!sessionStorage.getItem('seeded')) {
      localStorage.setItem('arc_settings', JSON.stringify({ global: { sound: false, length: 'quick', theme }, games: {} }));
      localStorage.setItem('arc_calib', JSON.stringify({ ipad: 0, iphone: 0, other: 0 }));
      sessionStorage.setItem('seeded', '1');
    }
  }, theme);
}

/** Scroll position, stage top and where both scenes sit on screen. */
const measure = (page) => page.evaluate(() => {
  const box = (side) => document.querySelector(`[data-testid="overscroll-${side}"]`).getBoundingClientRect();
  return {
    scrollY: Math.round(scrollY),
    stageTop: document.getElementById('stage').offsetTop,
    aboveBottom: box('above').bottom,
    belowTop: box('below').top,
    viewport: innerHeight,
    pointer: [...document.querySelectorAll('.overscroll')].map((p) => getComputedStyle(p).pointerEvents),
  };
});

const scrollToY = (page, y) => page.evaluate((top) => window.scrollTo(0, top), y);

for (const theme of THEMES) {
  test(`REQ-101 ${theme}: scenes wait past both stage ends, show when pulled, then the page springs back`, async ({ page }, info) => {
    await seed(page, theme);
    await openApp(page, '/');
    const rest = await measure(page);
    expect(rest.stageTop).toBeGreaterThan(100);
    expect(rest.scrollY).toBe(rest.stageTop);
    expect(rest.aboveBottom).toBeLessThanOrEqual(1);
    expect(rest.belowTop).toBeGreaterThanOrEqual(rest.viewport - 1);
    expect(rest.pointer).toEqual(['none', 'none']);

    await scrollToY(page, 0);
    expect((await measure(page)).aboveBottom).toBeGreaterThan(100);
    await page.screenshot({ path: `test-results/theme-shots/${info.project.name}-${theme}-7-above.png` });
    await expect.poll(async () => (await measure(page)).scrollY, { timeout: 3000 }).toBe(rest.stageTop);

    const stageBottomScroll = await page.evaluate(() => {
      const stage = document.getElementById('stage');
      return stage.offsetTop + Math.max(0, stage.offsetHeight - innerHeight);
    });
    await scrollToY(page, 1e6);
    expect((await measure(page)).belowTop).toBeLessThan(rest.viewport - 100);
    await page.screenshot({ path: `test-results/theme-shots/${info.project.name}-${theme}-8-below.png` });
    await expect.poll(async () => (await measure(page)).scrollY, { timeout: 3000 }).toBe(stageBottomScroll);

    await page.getByTestId('card-rhythm').click();
    await page.getByTestId('start').click();
    await expect(page.locator('.rhythm-round')).toHaveCount(1);
    await expect(page.locator('.overscroll.above')).toBeHidden();
    await expect(page.locator('.overscroll.below')).toBeHidden();
    expect((await measure(page)).scrollY).toBe(0);
  });
}

test('REQ-101 switching theme swaps the scenes', async ({ page }) => {
  await seed(page, 'notebook');
  await openApp(page, '/');
  await expect(page.getByTestId('overscroll-below')).toContainText('Do your best!');
  await page.evaluate(() => {
    const s = JSON.parse(localStorage.getItem('arc_settings'));
    s.global.theme = 'platformer';
    localStorage.setItem('arc_settings', JSON.stringify(s));
  });
  await page.reload();
  await expect(page.getByTestId('overscroll-below')).toContainText('50');
  await expect(page.locator('.overscroll')).toHaveCount(2);
});
