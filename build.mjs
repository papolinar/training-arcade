/**
 * Builds dist/ for GitHub Pages:
 *   index.html            shell with JS, CSS and fonts (base64) inlined
 *   sw.js                 cache-first service worker, cache name = content hash
 *   manifest.webmanifest
 *   icons/icon-180.png, icons/icon-512.png
 *
 * Usage: node build.mjs [--dev]   (--dev skips minification)
 */
import { build } from 'esbuild';
import { createHash } from 'node:crypto';
import { mkdir, readFile, rm, writeFile, copyFile, readdir, stat } from 'node:fs/promises';
import { join } from 'node:path';

const SRC = 'src';
const OUT = 'dist';
const dev = process.argv.includes('--dev');
const BUDGET_BYTES = 600 * 1024;

const result = await build({
  entryPoints: [join(SRC, 'main.js')],
  bundle: true,
  // No code splitting: dynamic imports stay in this one file but run only when a game opens.
  splitting: false,
  format: 'esm',
  target: ['safari17'],
  minify: !dev,
  legalComments: 'none',
  loader: { '.woff2': 'dataurl' },
  outdir: 'out',
  write: false,
  logLevel: 'warning',
});

const pick = (ext) => {
  const file = result.outputFiles.find((f) => f.path.endsWith(ext));
  if (!file) throw new Error(`esbuild produced no ${ext} output`);
  return file.text;
};
// A literal "</script" inside the bundle would end the inline <script> early.
const js = pick('.js').replaceAll('</script', '<\\/script');
const css = pick('.css').replaceAll('</style', '<\\/style');

const template = await readFile(join(SRC, 'index.html'), 'utf8');
const html = template
  .replace('<!--STYLE-->', () => `<style>${css}</style>`)
  .replace('<!--SCRIPT-->', () => `<script type="module">${js}</script>`);

const icons = ['icon-180.png', 'icon-512.png'];
const iconBytes = await Promise.all(icons.map((name) => readFile(join(SRC, 'assets', 'icons', name))));

const manifest = JSON.stringify({
  name: 'Training Arcade',
  short_name: 'Arcade',
  description: 'Practice games for writing, math, typing, spelling, colouring and rhythm.',
  start_url: './',
  scope: './',
  display: 'standalone',
  orientation: 'any',
  background_color: '#fffef8',
  theme_color: '#fffef8',
  icons: [
    { src: 'icons/icon-180.png', sizes: '180x180', type: 'image/png' },
    { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
  ],
}, null, 2);

const hash = createHash('sha256').update(html).update(manifest);
for (const bytes of iconBytes) hash.update(bytes);
const version = hash.digest('hex').slice(0, 12);

const swTemplate = await readFile(join(SRC, 'sw.js'), 'utf8');
if (swTemplate.split('__VERSION__').length !== 2) throw new Error('src/sw.js must contain __VERSION__ exactly once');
const sw = swTemplate.replace('__VERSION__', version);

await rm(OUT, { recursive: true, force: true });
await mkdir(join(OUT, 'icons'), { recursive: true });
await writeFile(join(OUT, 'index.html'), html);
await writeFile(join(OUT, 'manifest.webmanifest'), manifest);
await writeFile(join(OUT, 'sw.js'), sw);
// GitHub Pages: serve files as-is (no Jekyll processing).
await writeFile(join(OUT, '.nojekyll'), '');
await Promise.all(icons.map((name) => copyFile(join(SRC, 'assets', 'icons', name), join(OUT, 'icons', name))));

const total = await folderSize(OUT);
const kb = (n) => `${(n / 1024).toFixed(1)} KB`;
console.log(`dist/ built: version ${version}, index.html ${kb(Buffer.byteLength(html))}, total ${kb(total)}`);
if (total > BUDGET_BYTES) {
  console.error(`Over the ${kb(BUDGET_BYTES)} budget`);
  process.exitCode = 1;
}

async function folderSize(dir) {
  let sum = 0;
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    sum += entry.isDirectory() ? await folderSize(path) : (await stat(path)).size;
  }
  return sum;
}
