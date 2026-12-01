import { test, expect } from '@playwright/test';
import { cp, readFile, writeFile, rm } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import { openApp, openDemoHome, startPlaying, tapAllStars, finishWithScore } from './helpers.js';

test('REQ-10 REQ-19 the Demo card shows only with ?demo', async ({ page }) => {
  await openApp(page, '/');
  await expect(page.getByTestId('card-demo')).toHaveCount(0);
  await openApp(page, '/?demo');
  await expect(page.getByTestId('card-demo')).toContainText('Not started yet');
});

test('REQ-09 REQ-17 play a round: results card with sticker, message, score, feedback, Again and Next', async ({ page }) => {
  await openDemoHome(page);
  await startPlaying(page);
  await expect(page.getByTestId('round-count')).toHaveText('Round 1 of 5');
  await tapAllStars(page);
  await expect(page.getByTestId('rank-sticker').last()).toHaveAttribute('data-rank', 'S');
  await expect(page.getByTestId('result-msg')).toHaveText('Super star!');
  await expect(page.getByTestId('result-score')).toHaveText('Score 100 out of 100');
  await expect(page.getByTestId('result-feedback')).toHaveText('No missed taps!');
  await page.getByTestId('result-next').click();
  await expect(page.getByTestId('round-count')).toHaveText('Round 2 of 5');
});

test('REQ-01 REQ-09 the core assigns the rank from the score the game returns', async ({ page }) => {
  await openDemoHome(page);
  await startPlaying(page);
  const cases = [[80, 'B', 'Great job!'], [50, 'D', 'Keep practicing!']];
  for (const [score, rank, msg] of cases) {
    await finishWithScore(page, score);
    await expect(page.getByTestId('result-card').getByTestId('rank-sticker')).toHaveAttribute('data-rank', rank);
    await expect(page.getByTestId('result-msg')).toHaveText(msg);
    await page.getByTestId('result-again').click();
  }
});

test('REQ-07 REQ-17 reloading mid-World resumes the same World', async ({ page }) => {
  await openDemoHome(page);
  await startPlaying(page);
  await finishWithScore(page, 100);
  await page.getByTestId('result-next').click();
  await finishWithScore(page, 80);
  const roundsBefore = await page.evaluate(() => localStorage.getItem('arc_world_demo'));
  await page.reload();
  await expect(page.getByTestId('game-home-demo')).toBeVisible();
  await expect(page.getByTestId('progress-label')).toHaveText('2 of 5 done');
  expect(await page.evaluate(() => localStorage.getItem('arc_world_demo'))).toBe(roundsBefore);
  await page.getByTestId('start').click();
  await expect(page.getByTestId('round-count')).toHaveText('Round 3 of 5');
});

test('REQ-10 finishing every round shows the World rank and makes New World the main button', async ({ page }) => {
  await openApp(page);
  await page.evaluate(() => {
    const settings = { global: { length: 'quick' }, games: {} };
    localStorage.setItem('arc_settings', JSON.stringify(settings));
  });
  await openDemoHome(page);
  await startPlaying(page);
  for (const score of [100, 80, 100]) {
    await finishWithScore(page, score);
    await page.getByTestId('result-next').click();
  }
  await expect(page.getByTestId('world-headline')).toHaveText('All done! You got A rank');
  await expect(page.getByTestId('new-world')).toHaveClass(/big/);
  await page.getByTestId('go-home').click();
  await expect(page.getByTestId('card-demo')).toHaveAttribute('data-rank', 'A');
  await expect(page.getByTestId('card-demo')).toContainText('All done!');
});

test('REQ-08 New World asks first, resets only this game, and long-press skips the question', async ({ page }) => {
  await openApp(page);
  await page.evaluate(() => localStorage.setItem('arc_world_other', JSON.stringify({ keep: true })));
  await openDemoHome(page);
  await startPlaying(page);
  await finishWithScore(page, 100);
  await page.getByTestId('round-back').click();
  await expect(page.getByTestId('progress-label')).toHaveText('1 of 5 done');

  await page.getByTestId('new-world').click();
  await expect(page.getByRole('alertdialog')).toContainText('Start a new world?');
  await expect(page.getByRole('alertdialog')).toContainText('Your scores here will reset.');
  await page.getByTestId('confirm-no').click();
  await expect(page.getByTestId('progress-label')).toHaveText('1 of 5 done');

  await page.getByTestId('new-world').click();
  await page.getByTestId('confirm-yes').click();
  await expect(page.getByTestId('progress-label')).toHaveText('0 of 5 done');
  expect(await page.evaluate(() => localStorage.getItem('arc_world_other'))).toBe('{"keep":true}');

  await startPlaying(page);
  await finishWithScore(page, 100);
  await page.getByTestId('round-back').click();
  const button = page.getByTestId('new-world');
  const box = await button.boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.waitForTimeout(900);
  await page.mouse.up();
  await expect(page.getByRole('alertdialog')).toHaveCount(0);
  await expect(page.getByTestId('progress-label')).toHaveText('0 of 5 done');
});

test('REQ-05 REQ-11 a content setting changed mid-World waits for the next World', async ({ page }) => {
  await openDemoHome(page);
  await startPlaying(page);
  await finishWithScore(page, 100);
  await page.getByTestId('round-back').click();

  await page.getByTestId('open-settings').click();
  await expect(page.getByTestId('tab-game')).toHaveAttribute('aria-selected', 'true');
  await page.getByTestId('setting-length').getByRole('button', { name: 'Quick (~3 min)' }).click();
  await expect(page.getByTestId('pending-length')).toHaveText('Applies to your next world');
  await expect(page.getByTestId('use-global-length')).toBeVisible();
  await page.getByTestId('settings-close').click();

  await expect(page.getByTestId('pending-note')).toBeVisible();
  await expect(page.getByTestId('progress-label')).toHaveText('1 of 5 done');
  await page.getByTestId('new-world').click();
  await page.getByTestId('confirm-yes').click();
  await expect(page.getByTestId('progress-label')).toHaveText('0 of 3 done');
  await expect(page.getByTestId('pending-note')).toHaveCount(0);
});

test('REQ-04 REQ-11 per-game override and "Use all-games setting"', async ({ page }) => {
  await openDemoHome(page);
  await page.getByTestId('open-settings').click();
  await page.getByTestId('setting-length').getByRole('button', { name: 'Long (~10 min)' }).click();
  await page.getByTestId('use-global-length').click();
  await expect(page.getByTestId('use-global-length')).toHaveCount(0);
  await expect(page.getByTestId('setting-length').getByRole('button', { name: 'Standard (~6 min)' })).toHaveAttribute('aria-pressed', 'true');

  await page.getByTestId('tab-global').click();
  await page.getByTestId('setting-sound').getByRole('switch').click();
  await expect(page.getByTestId('setting-sound').getByRole('switch')).toHaveAttribute('aria-checked', 'false');
});

test('REQ-11 the name setting updates the greeting and is shown as text, not HTML', async ({ page }) => {
  await openApp(page);
  await page.getByTestId('open-settings').click();
  await expect(page.getByTestId('tab-game')).toHaveCount(0);
  await page.getByTestId('input-name').fill('Sam <b>');
  await page.getByTestId('input-name').press('Enter');
  await page.getByTestId('input-name').blur();
  await page.getByTestId('settings-close').click();
  await expect(page.getByTestId('greet')).toHaveText('Hi Sam <b>! Pick a game.');
  await expect(page.locator('h1')).toHaveText("Sam <b>'s Training Arcade");
});

test('REQ-12 export a backup and import it into a fresh app', async ({ page, browser }) => {
  // iPads use the share sheet; the test takes the download path instead.
  await page.addInitScript(() => Object.defineProperty(navigator, 'canShare', { value: undefined }));
  await openDemoHome(page);
  await startPlaying(page);
  await finishWithScore(page, 80);
  await page.getByTestId('round-back').click();
  await page.getByTestId('open-settings').click();
  await page.getByTestId('tab-global').click();
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByTestId('export').click()]);
  const path = test.info().outputPath('backup.json');
  await download.saveAs(path);
  const backup = JSON.parse(await readFile(path, 'utf8'));
  expect(backup.app).toBe('training-arcade');
  expect(backup.data.world_demo.best[0]).toBe(80);

  const fresh = await browser.newContext({ ...test.info().project.use, serviceWorkers: 'block' });
  const page2 = await fresh.newPage();
  await openApp(page2);
  await page2.getByTestId('open-settings').click();
  await page2.getByTestId('import-file').setInputFiles(path);
  await expect(page2.getByTestId('backup-status')).toContainText('Restored');
  await page2.getByTestId('settings-close').click();
  await expect(page2.getByTestId('card-demo')).toHaveAttribute('data-rank', 'B');

  await page2.getByTestId('open-settings').click();
  await page2.getByTestId('import-file').setInputFiles({ name: 'x.json', mimeType: 'application/json', buffer: Buffer.from('{"hi":1}') });
  await expect(page2.getByTestId('backup-status')).toHaveText('This file is not a Training Arcade backup.');
  await fresh.close();
});

test('REQ-18 the home screen is ready in under 1.5 s', async ({ page }) => {
  await openApp(page);
  const readyAt = await page.evaluate(() => performance.getEntriesByName('arc-ready')[0]?.startTime);
  expect(readyAt).toBeLessThan(1500);
});

test('REQ-19 every button is at least 44 px and play surfaces block zoom and callouts', async ({ page }) => {
  const checkTargets = async (where) => {
    const small = await page.evaluate(() => [...document.querySelectorAll('button, [role="switch"], input[type="range"]')]
      .filter((el) => el.offsetParent !== null)
      .map((el) => ({ label: el.getAttribute('aria-label') || el.textContent.trim(), ...el.getBoundingClientRect().toJSON() }))
      .filter((r) => r.width < 44 || r.height < 44));
    expect(small, `small targets on ${where}`).toEqual([]);
  };
  await openDemoHome(page);
  await checkTargets('game home');
  await page.getByTestId('open-settings').click();
  await checkTargets('settings (this game)');
  await page.getByTestId('tab-global').click();
  await checkTargets('settings (all games)');
  await page.getByTestId('settings-close').click();
  await startPlaying(page);
  await checkTargets('round');
  await finishWithScore(page, 100);
  await checkTargets('results');

  const styles = await page.evaluate(() => {
    const body = getComputedStyle(document.body);
    return {
      select: body.webkitUserSelect || body.userSelect,
      viewport: document.querySelector('meta[name=viewport]').content,
      field: getComputedStyle(document.querySelector('[data-testid=demo-field]')).touchAction,
    };
  });
  expect(styles.select).toBe('none');
  expect(styles.viewport).toContain('user-scalable=no');
  expect(styles.field).toBe('none');
});

test('REQ-15 REQ-17 after the first visit the app boots offline from the service worker', async ({ page, context }) => {
  await openApp(page);
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
    if (!navigator.serviceWorker.controller) {
      await new Promise((r) => navigator.serviceWorker.addEventListener('controllerchange', r, { once: true }));
    }
  });
  await context.setOffline(true);
  await page.reload();
  await expect(page.locator('html[data-ready="true"]')).toHaveCount(1);
  await expect(page.getByTestId('card-demo')).toBeVisible();
  await openDemoHome(page);
  await startPlaying(page);
  await finishWithScore(page, 100);
  await context.setOffline(false);
});

test('REQ-15 a new version shows "Update ready, tap to reload" and reloads only when tapped', async ({ browser }, testInfo) => {
  const dir = testInfo.outputPath('site');
  await rm(dir, { recursive: true, force: true });
  await cp('dist', dir, { recursive: true });
  const port = 4300 + testInfo.workerIndex + testInfo.parallelIndex * 10;
  const server = spawn('node', ['scripts/serve.mjs', dir, String(port)], { stdio: 'ignore' });
  try {
    await new Promise((r) => setTimeout(r, 400));
    const context = await browser.newContext({ ...testInfo.project.use, baseURL: `http://localhost:${port}` });
    const page = await context.newPage();
    await openApp(page);
    await page.evaluate(async () => {
      await navigator.serviceWorker.ready;
      if (!navigator.serviceWorker.controller) {
        await new Promise((r) => navigator.serviceWorker.addEventListener('controllerchange', r, { once: true }));
      }
    });
    const sw = await readFile(`${dir}/sw.js`, 'utf8');
    await writeFile(`${dir}/sw.js`, sw.replace(/arc-[0-9a-f]+/, 'arc-newversion'));
    await page.evaluate(async () => (await navigator.serviceWorker.getRegistration()).update());
    const toast = page.getByTestId('update-toast');
    await expect(toast).toHaveText('Update ready, tap to reload');
    await page.waitForTimeout(500);
    expect(await page.evaluate(() => performance.getEntriesByType('navigation').length)).toBe(1);
    await Promise.all([page.waitForEvent('load'), toast.click()]);
    await expect(page.locator('html[data-ready="true"]')).toHaveCount(1);
    expect(await page.evaluate(async () => (await caches.keys()).join())).toBe('arc-newversion');
    await context.close();
  } finally {
    server.kill();
  }
});

test('REQ-16 dist/index.html runs from file:// without a service worker', async ({ page }) => {
  await page.goto(`${pathToFileURL(resolve('dist/index.html')).href}?demo`);
  await expect(page.locator('html[data-ready="true"]')).toHaveCount(1);
  await page.getByTestId('card-demo').click();
  await startPlaying(page);
  await finishWithScore(page, 100);
});
