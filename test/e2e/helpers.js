import { expect } from '@playwright/test';

/** Opens the app with the hidden Demo game visible and waits for the first render. */
export async function openApp(page, path = '/?demo') {
  await page.goto(path);
  await expect(page.locator('html[data-ready="true"]')).toHaveCount(1);
}

export async function openDemoHome(page) {
  await openApp(page);
  await page.getByTestId('card-demo').click();
  await expect(page.getByTestId('game-home-demo')).toBeVisible();
}

/** From the Demo game home, start or continue playing. */
export async function startPlaying(page) {
  await page.getByTestId('start').click();
  await expect(page.getByTestId('round-demo')).toBeVisible();
}

/** Finishes the current Demo round by tapping every star. */
export async function tapAllStars(page) {
  const stars = page.getByTestId('demo-star');
  const count = await stars.count();
  for (let i = 0; i < count; i++) await stars.nth(i).click();
  await expect(page.getByTestId('result-card')).toBeVisible();
}

export async function finishWithScore(page, score) {
  await page.getByTestId(`demo-score-${score}`).click();
  await expect(page.getByTestId('result-card')).toBeVisible();
}
