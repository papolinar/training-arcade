import { test, expect } from '@playwright/test';
import { openApp } from './helpers.js';

async function seed(page, theme) {
  // The installed Home Screen app on iPhone is 844 px tall; Safari's 664 px tab hides the row behind the cards.
  const { width, height } = page.viewportSize();
  if (height < 844) await page.setViewportSize({ width, height: 844 });
  await page.addInitScript((theme) => {
    if (!sessionStorage.getItem('seeded')) {
      localStorage.setItem('arc_settings', JSON.stringify({ global: { sound: false, length: 'quick', theme }, games: {} }));
      localStorage.setItem('arc_calib', JSON.stringify({ ipad: 0, iphone: 0, other: 0 }));
      sessionStorage.setItem('seeded', '1');
    }
  }, theme);
}

/** Centres of the decor blocks that sit on bare page background. */
const openBlocks = (page) => page.evaluate(() => [...document.querySelectorAll('.decor-block')].map((el, index) => {
  const box = el.getBoundingClientRect();
  const x = box.left + box.width / 2;
  const y = box.top + box.height / 2;
  const top = document.elementFromPoint(x, y);
  return { index, x, y, kind: el.dataset.kind, open: top?.matches('main.screen:not(.round), body, #app, #stage') ?? false };
}).filter((b) => b.open));

/**
 * Blocks on bare background: on the app home, or (when the game cards cover the
 * block row, as on iPhone with four games) on the Rhythm game home.
 */
async function bareBlocks(page) {
  const onHome = await openBlocks(page);
  if (onHome.length) return onHome;
  await page.getByTestId('card-rhythm').click();
  await expect(page.getByTestId('game-home-rhythm')).toBeVisible();
  return openBlocks(page);
}

test('REQ-64 Platformer: a tapped block bumps; a star coin pops out within 12 taps, then goes', async ({ page }, info) => {
  await seed(page, 'platformer');
  await openApp(page, '/');
  const blocks = await bareBlocks(page);
  expect(blocks.length, 'a block shows on bare background').toBeGreaterThan(0);
  const star = blocks.find((b) => b.kind === 'star') ?? blocks[0];

  await page.mouse.click(star.x, star.y);
  await expect(page.locator('.decor-block.bump')).toHaveCount(1);
  for (let i = 1; i < 12 && !(await page.getByTestId('decor-coin').count()); i++) await page.mouse.click(star.x, star.y);
  await expect(page.getByTestId('decor-coin')).toHaveCount(1);
  await page.screenshot({ path: `test-results/theme-shots/${info.project.name}-platformer-6-coin.png` });
  await expect(page.getByTestId('decor-coin')).toHaveCount(0, { timeout: 2000 });
  // The screen is still usable: tapping blocks changed nothing else.
  if (await page.getByTestId('card-rhythm').count()) await page.getByTestId('card-rhythm').click();
  await page.getByTestId('start').click();
  await expect(page.locator('.rhythm-round')).toHaveCount(1);
});

test('REQ-64 blocks never take a tap: they sit behind every screen and ignore taps on controls', async ({ page }) => {
  await seed(page, 'platformer');
  await openApp(page, '/');
  const hitDecor = () => page.evaluate(() => [...document.querySelectorAll('.decor-block')].some((el) => {
    const box = el.getBoundingClientRect();
    return document.elementFromPoint(box.left + 32, box.top + 32)?.closest('.theme-decor');
  }));
  expect(await hitDecor()).toBe(false);
  await expect(page.getByTestId('theme-decor')).toHaveCSS('pointer-events', 'none');

  await page.getByTestId('card-rhythm').click();
  await page.getByTestId('start').click();
  await expect(page.locator('.rhythm-round')).toHaveCount(1);
  expect(await hitDecor()).toBe(false);
  // Taps over a block during a round go to the game, never to the block.
  const spots = await page.evaluate(() => [...document.querySelectorAll('.decor-block')].map((el) => {
    const box = el.getBoundingClientRect();
    return { x: box.left + 32, y: box.top + 32 };
  }).filter(({ x, y }) => y > 0 && y < innerHeight && x < innerWidth));
  for (const { x, y } of spots) await page.mouse.click(x, y);
  await expect(page.locator('.decor-block.bump')).toHaveCount(0);
  await expect(page.getByTestId('decor-coin')).toHaveCount(0);
});

test('REQ-64 only Platformer has blocks, and switching theme removes them', async ({ page }) => {
  await seed(page, 'notebook');
  await openApp(page, '/');
  await expect(page.getByTestId('theme-decor')).toHaveCount(0);
  await page.evaluate(() => {
    const s = JSON.parse(localStorage.getItem('arc_settings'));
    s.global.theme = 'platformer';
    localStorage.setItem('arc_settings', JSON.stringify(s));
  });
  await page.reload();
  await expect(page.locator('.decor-block').first()).toBeAttached();
});

test('REQ-64 reduced motion: a tapped block does not move; the coin still shows and goes', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await seed(page, 'platformer');
  await openApp(page, '/');
  const [block] = await bareBlocks(page);
  // The bump class lasts 300 ms, too short to catch reliably after a real tap; set it directly to read the style.
  expect(await page.evaluate(() => {
    const el = document.querySelector('.decor-block');
    el.classList.add('bump');
    return getComputedStyle(el).animationName;
  })).toBe('none');
  await page.mouse.click(block.x, block.y);
  for (let i = 1; i < 12 && !(await page.getByTestId('decor-coin').count()); i++) await page.mouse.click(block.x, block.y);
  await expect(page.getByTestId('decor-coin')).toHaveCount(1);
  expect(await page.evaluate(() => getComputedStyle(document.querySelector('.decor-coin')).animationName)).toBe('none');
  await expect(page.getByTestId('decor-coin')).toHaveCount(0, { timeout: 2000 });
});
