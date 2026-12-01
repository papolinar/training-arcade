/**
 * Renders src/assets/icons/icon.svg to the PNG icons the manifest and iOS need.
 * Run once after changing the SVG: npm run icons. The PNGs are committed.
 */
import { webkit } from '@playwright/test';
import { readFile } from 'node:fs/promises';

const DIR = 'src/assets/icons';
const svg = await readFile(`${DIR}/icon.svg`, 'utf8');
const browser = await webkit.launch();
try {
  for (const size of [180, 512]) {
    const page = await browser.newPage({ viewport: { width: size, height: size } });
    await page.setContent(`<style>html,body{margin:0}svg{display:block;width:${size}px;height:${size}px}</style>${svg}`);
    await page.screenshot({ path: `${DIR}/icon-${size}.png`, omitBackground: false });
    await page.close();
  }
} finally {
  await browser.close();
}
console.log('Wrote icon-180.png and icon-512.png');
