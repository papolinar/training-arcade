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

/** Where both panels sit, and the page's scroll height with and without them. */
const measure = (page) => page.evaluate(() => {
  const box = (side) => document.querySelector(`[data-testid="overscroll-${side}"]`).getBoundingClientRect();
  const panels = [...document.querySelectorAll('.overscroll')];
  const withPanels = document.documentElement.scrollHeight;
  for (const p of panels) p.style.display = 'none';
  const without = document.documentElement.scrollHeight;
  for (const p of panels) p.style.display = '';
  return {
    aboveBottom: box('above').bottom,
    belowTop: box('below').top,
    viewport: innerHeight,
    withPanels,
    without,
    pointer: panels.map((p) => getComputedStyle(p).pointerEvents),
  };
});

/** Moves both scenes into view for a screenshot (the iPad shows them only while rubber-banding). */
const reveal = (page) => page.evaluate(() => {
  for (const p of document.querySelectorAll('.overscroll')) {
    Object.assign(p.style, { position: 'fixed', top: p.classList.contains('above') ? '0' : '50%', bottom: 'auto', height: '50vh', zIndex: '9' });
  }
});

for (const theme of THEMES) {
  test(`REQ-65 ${theme}: scenes sit just past both page ends, add no scroll and take no taps`, async ({ page }, info) => {
    await seed(page, theme);
    await openApp(page, '/');
    const home = await measure(page);
    expect(home.aboveBottom).toBeLessThanOrEqual(0);
    expect(home.belowTop).toBeGreaterThanOrEqual(home.viewport);
    expect(home.withPanels).toBe(home.without);
    expect(home.pointer).toEqual(['none', 'none']);

    await page.getByTestId('card-rhythm').click();
    await page.getByTestId('start').click();
    await expect(page.locator('.rhythm-round')).toHaveCount(1);
    const round = await measure(page);
    expect(round.aboveBottom).toBeLessThanOrEqual(0);
    expect(round.belowTop).toBeGreaterThanOrEqual(round.viewport);
    expect(round.withPanels).toBe(round.without);

    await reveal(page);
    await page.screenshot({ path: `test-results/theme-shots/${info.project.name}-${theme}-7-overscroll.png` });
  });
}

test('REQ-65 switching theme swaps the scenes', async ({ page }) => {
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
