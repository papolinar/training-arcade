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

/**
 * WCAG contrast of each element's text against the first opaque background behind it.
 * Returns the lowest ratio per selector.
 */
export function lowestContrast(page, selectors) {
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

export async function expectReadable(page, selectors, min = 4.5) {
  const ratios = await lowestContrast(page, selectors);
  for (const [selector, ratio] of Object.entries(ratios)) {
    expect(ratio, `${selector} has text on an opaque background`).not.toBeNull();
    expect(ratio, `${selector} contrast`).toBeGreaterThanOrEqual(min);
  }
}
