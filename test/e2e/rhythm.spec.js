import { test, expect } from '@playwright/test';
import { openApp } from './helpers.js';

/**
 * Seeds storage once per test and installs a controlled clock: the game reads
 * time from `__arcTestClock.t`, so taps land exactly where the test puts them.
 */
async function setup(page, { calib = 0, settings = {} } = {}) {
  await page.addInitScript(({ calib, settings }) => {
    window.__arcTestClock = {
      t: 0,
      silent: true,
      now() { return this.t; },
      heardNow() { return this.t; },
      fromEventTime() { return this.t; },
      ready: () => true,
      start: () => Promise.resolve(),
    };
    if (!sessionStorage.getItem('seeded')) {
      localStorage.setItem('arc_settings', JSON.stringify({ global: { length: 'quick', sound: false, ...settings }, games: {} }));
      if (calib != null) localStorage.setItem('arc_calib', JSON.stringify({ ipad: calib, iphone: calib, other: calib }));
      sessionStorage.setItem('seeded', '1');
    }
  }, { calib, settings });
}

const setTime = (page, t) => page.evaluate((value) => { window.__arcTestClock.t = value; }, t);

async function openRhythmHome(page) {
  await openApp(page, '/');
  await page.getByTestId('card-rhythm').click();
  await expect(page.getByTestId('game-home-rhythm')).toBeVisible();
}

/** Starts a round and returns its note times and end on the test clock. */
async function startRound(page) {
  await openRhythmHome(page);
  await page.getByTestId('start').click();
  return roundTimes(page);
}

async function roundTimes(page) {
  const round = page.locator('.rhythm-round[data-onsets]');
  await expect(round).toHaveCount(1);
  const onsets = (await round.getAttribute('data-onsets')).split(',').map(Number);
  const end = Number(await round.getAttribute('data-end'));
  const playStart = Number(await round.getAttribute('data-play-start'));
  return { onsets, end, playStart };
}

/** Taps every note at `offset` seconds from it, alternating pad and Space bar. */
async function playNotes(page, onsets, offset) {
  for (const [i, onset] of onsets.entries()) {
    await setTime(page, onset + offset);
    if (i % 2) await page.keyboard.press('Space');
    else await page.getByTestId('rhythm-pad').click();
  }
}

test('REQ-51 REQ-45 REQ-46 REQ-40 play one round on time: strip, score 100, "Right on the beat!"', async ({ page }) => {
  await setup(page);
  const { onsets, end, playStart } = await startRound(page);
  await expect(page.getByTestId('round-count')).toHaveText('Round 1 of 6');
  await expect(page.locator('.rhythm-bar .beat-cell')).toHaveCount(4);
  await expect(page.locator('.target-line')).toHaveCount(onsets.length);
  await expect(page.locator('.syllable').first()).toHaveText(/^(ta|ti|shh)$/);

  await setTime(page, 0.5);
  await expect(page.getByTestId('rhythm-phase')).toHaveText('Get ready…');
  await expect(page.getByTestId('rhythm-count')).toHaveText('1');
  await setTime(page, playStart + 0.001);
  await expect(page.getByTestId('rhythm-phase')).toHaveText('Your turn!');
  // The red tap line for the first note lights as its moment arrives.
  await setTime(page, onsets[0]);
  await expect(page.locator('.target-line').first()).toHaveClass(/\bhit\b/);
  await expect(page.locator('.target-line.hit')).toHaveCount(1);

  await playNotes(page, onsets, 0.01);
  await setTime(page, end + 1);

  await expect(page.getByTestId('result-card')).toBeVisible();
  await expect(page.getByTestId('result-score')).toHaveText('Score 100 out of 100');
  await expect(page.getByTestId('result-feedback')).toHaveText('Right on the beat!');
  await expect(page.getByTestId('rhythm-strip')).toBeVisible();
  await expect(page.locator('.rhythm-strip .mark.target[data-grade="perfect"]')).toHaveCount(onsets.length);
  await expect(page.getByTestId('rhythm-pad')).toBeHidden();
});

test('REQ-44 REQ-46 early taps say rushing; an extra tap shows on the strip and costs 5', async ({ page }) => {
  await setup(page);
  const { onsets, end } = await startRound(page);
  await playNotes(page, onsets, -0.06);
  await setTime(page, end - 0.01);
  await page.getByTestId('rhythm-pad').click();
  await setTime(page, end + 1);

  await expect(page.getByTestId('result-feedback')).toHaveText("You're rushing: about 60 ms early. Wait for the beat!");
  // Every note is Good (0.8) and one extra tap: 80 − 5.
  await expect(page.getByTestId('result-score')).toHaveText('Score 75 out of 100');
  await expect(page.locator('.rhythm-strip .mark[data-extra="true"]')).toHaveCount(1);
});

test('REQ-43 no taps: every note is a miss and the score is 0', async ({ page }) => {
  await setup(page);
  const { end } = await startRound(page);
  await setTime(page, end + 1);
  await expect(page.getByTestId('result-score')).toHaveText('Score 0 out of 100');
  await expect(page.getByTestId('result-feedback')).toHaveText('Tap the big pad on each note.');
});

test('REQ-47 first open asks for calibration, stores the median in arc_calib, then plays', async ({ page }) => {
  await setup(page, { calib: null });
  await openRhythmHome(page);
  await page.getByTestId('start').click();
  await expect(page.getByTestId('rhythm-calib')).toBeVisible();
  await page.getByTestId('calib-start').click();
  const calib = page.locator('[data-testid="rhythm-calib"][data-clicks]');
  await expect(calib).toHaveCount(1);
  const clicks = (await calib.getAttribute('data-clicks')).split(',').map(Number);
  expect(clicks).toHaveLength(8);
  // 4-beat count-in before the clicks, as in the lessons.
  const countStart = Number(await calib.getAttribute('data-count-start'));
  const beat = (clicks[0] - countStart) / 4;
  for (let n = 1; n <= 4; n++) {
    await setTime(page, countStart + (n - 1) * beat + 0.01);
    await expect(page.getByTestId('calib-count')).toHaveText(String(n));
  }
  for (const click of clicks) {
    await setTime(page, click + 0.05);
    await page.getByTestId('calib-pad').click();
  }
  await setTime(page, clicks.at(-1) + 1);

  const { onsets, end } = await roundTimes(page);
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('arc_calib')));
  expect(Object.values(saved)).toEqual([50]);

  // Taps 50 ms late now count as on time.
  await playNotes(page, onsets, 0.05);
  await setTime(page, end + 1);
  await expect(page.getByTestId('result-score')).toHaveText('Score 100 out of 100');
});

test('REQ-47 Settings → Calibrate reruns the tap test', async ({ page }) => {
  await setup(page, { calib: 0 });
  await openRhythmHome(page);
  await page.getByTestId('open-settings').click();
  await page.getByTestId('action-calibrate').click();
  await expect(page.getByTestId('settings-sheet')).toHaveCount(0);
  await expect(page.getByTestId('calib-sheet')).toBeVisible();
  await page.getByTestId('calib-start').click();
  const clicks = (await page.locator('[data-clicks]').getAttribute('data-clicks')).split(',').map(Number);
  for (const click of clicks) {
    await setTime(page, click - 0.03);
    await page.keyboard.press('Space');
  }
  await setTime(page, clicks.at(-1) + 1);
  await expect(page.getByTestId('calib-msg')).toHaveText(/about 30 ms early/);
  await page.getByTestId('calib-close').click();
  await expect(page.getByTestId('calib-sheet')).toHaveCount(0);
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('arc_calib')));
  expect(new Set(Object.values(saved))).toContain(-30);
});

test('REQ-51 REQ-48 reload mid-World resumes and the game home shows the timing trend', async ({ page }) => {
  await setup(page);
  const { onsets, end } = await startRound(page);
  await playNotes(page, onsets, 0);
  await setTime(page, end + 1);
  await expect(page.getByTestId('result-card')).toBeVisible();
  await page.getByTestId('result-next').click();
  await expect(page.getByTestId('round-count')).toHaveText('Round 2 of 6');

  await page.reload();
  await expect(page.getByTestId('game-home-rhythm')).toBeVisible();
  await expect(page.getByTestId('world-headline')).toHaveText('Keep going!');
  await expect(page.getByText('Timing so far: 0 early, 1 on the beat, 0 late')).toBeVisible();
  await page.getByTestId('start').click();
  await expect(page.getByTestId('round-count')).toHaveText('Round 2 of 6');
});

test('REQ-49 Level 4 rounds show two bars', async ({ page }) => {
  await setup(page);
  await page.addInitScript(() => {
    if (!sessionStorage.getItem('level4')) {
      localStorage.setItem('arc_settings', JSON.stringify({ global: { length: 'quick', sound: false }, games: { rhythm: { level: 4 } } }));
      sessionStorage.setItem('level4', '1');
    }
  });
  await startRound(page);
  await expect(page.locator('.rhythm-bar')).toHaveCount(2);
  await expect(page.locator('.rhythm-bar .beat-cell')).toHaveCount(8);
});

for (const theme of ['notebook', 'blocks', 'platformer']) {
  test(`REQ-63 ${theme}: an extra tap shows as an X in its own colour, unlike every other strip mark`, async ({ page }, info) => {
    await setup(page, { settings: { theme } });
    const { onsets, end } = await startRound(page);
    await playNotes(page, onsets, 0.06);
    await setTime(page, end - 0.01);
    await page.getByTestId('rhythm-pad').click();
    await setTime(page, end + 1);

    const extra = page.locator('.rhythm-strip .mark[data-extra="true"]');
    await expect(extra).toHaveCount(1);
    const looks = await page.evaluate(() => {
      const style = (el) => getComputedStyle(el);
      const extraMark = document.querySelector('.rhythm-strip .mark[data-extra="true"]');
      const others = [...document.querySelectorAll('.rhythm-strip .mark:not([data-extra]), .strip-legend .dot:not(.extra)')];
      return {
        clip: style(extraMark).clipPath,
        legendClip: style(document.querySelector('.strip-legend .dot.extra')).clipPath,
        colour: style(extraMark).backgroundColor,
        otherColours: others.map((el) => style(el).backgroundColor),
        otherClips: others.map((el) => style(el).clipPath),
      };
    });
    expect(looks.clip).toContain('polygon');
    expect(looks.legendClip).toContain('polygon');
    expect(looks.otherClips.every((clip) => clip === 'none')).toBe(true);
    expect(looks.otherColours).not.toContain(looks.colour);
    const legend = await page.evaluate(() => [...document.querySelectorAll('.strip-legend .dot')].map((el) => getComputedStyle(el).backgroundColor));
    expect(new Set(legend).size, 'every legend colour differs').toBe(legend.length);
    await page.getByTestId('rhythm-strip').screenshot({ path: `test-results/theme-shots/${info.project.name}-${theme}-5-rhythm-strip.png` });
  });
}
