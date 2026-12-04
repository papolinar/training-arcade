import { beforeAll, describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { readFile, readdir, stat } from 'node:fs/promises';
import { join } from 'node:path';

async function filesUnder(dir) {
  const out = [];
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) out.push(...(await filesUnder(path)));
    else out.push(path);
  }
  return out;
}

describe('build output', () => {
  beforeAll(() => {
    execFileSync('node', ['build.mjs'], { stdio: 'pipe' });
  }, 30_000);

  it('REQ-14 writes index.html, sw.js, manifest and both icons', async () => {
    const files = (await filesUnder('dist')).map((f) => f.slice('dist/'.length)).sort();
    expect(files).toEqual(['icons/icon-180.png', 'icons/icon-512.png', 'index.html', 'manifest.webmanifest', 'sw.js']);
  });

  it('REQ-14 inlines all JS, CSS and fonts and references no external host', async () => {
    const html = await readFile('dist/index.html', 'utf8');
    expect(html).not.toMatch(/<script[^>]+src=/);
    expect(html).not.toMatch(/<link[^>]+rel="stylesheet"/);
    expect(html).toContain('data:font/woff2;base64,');
    for (const file of ['dist/index.html', 'dist/sw.js', 'dist/manifest.webmanifest']) {
      const text = await readFile(file, 'utf8');
      const urls = (text.match(/https?:\/\/[^\s"'`)<>]+/g) ?? []).filter((u) => !u.startsWith('http://www.w3.org/'));
      expect(urls, file).toEqual([]);
    }
    expect(html).toContain("connect-src 'none'");
  });

  it('REQ-15 the service worker cache name carries the build hash', async () => {
    const sw = await readFile('dist/sw.js', 'utf8');
    expect(sw).toMatch(/const CACHE = 'arc-[0-9a-f]{12}';/);
    expect(sw).not.toContain('__VERSION__');
  });

  it('REQ-14 manifest is installable as a standalone app with 180 and 512 icons', async () => {
    const manifest = JSON.parse(await readFile('dist/manifest.webmanifest', 'utf8'));
    expect(manifest.display).toBe('standalone');
    expect(manifest.start_url).toBe('./');
    expect(manifest.icons.map((i) => i.sizes)).toEqual(['180x180', '512x512']);
    const html = await readFile('dist/index.html', 'utf8');
    expect(html).toContain('rel="apple-touch-icon" href="icons/icon-180.png"');
    expect(html).toContain('name="apple-mobile-web-app-capable" content="yes"');
  });

  it('REQ-18 dist/ stays under the 600 KB budget', async () => {
    let total = 0;
    for (const file of await filesUnder('dist')) total += (await stat(file)).size;
    expect(total).toBeLessThan(600 * 1024);
  });
});

describe('theme fonts', () => {
  it('REQ-56 REQ-62 the Blocks pixel font is inlined and its OFL notice ships with the fonts', async () => {
    const html = await readFile('dist/index.html', 'utf8');
    expect(html).toContain('font-family:"Jersey 10"');
    expect((html.match(/data:font\/woff2;base64,/g) ?? []).length).toBe(4);
    const ofl = await readFile('src/assets/fonts/OFL.txt', 'utf8');
    expect(ofl).toMatch(/^Jersey 10:\nCopyright 2023 The Soft Type Project Authors/m);
    expect(ofl).toContain('SIL Open Font License, Version 1.1');
  });
});

describe('source rules', () => {
  const CONTENT_COLOUR_FILES = new Set(['src/games/coloring/content.js']);
  const COLOUR = /(?<![\w-])#(?:[0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})(?![\w-])|\brgba?\(|\bhsla?\(/i;

  it('REQ-13 colours appear only in themes/ (everything else reads tokens)', async () => {
    const offenders = [];
    for (const file of await filesUnder('src')) {
      if (!/\.(js|css|html)$/.test(file) || file.startsWith('src/themes/') || file.startsWith('src/assets/')) continue;
      // Crayon colours are content (the pencils in the box), not theme colours.
      if (CONTENT_COLOUR_FILES.has(file)) continue;
      const lines = (await readFile(file, 'utf8')).split('\n');
      lines.forEach((line, i) => { if (COLOUR.test(line)) offenders.push(`${file}:${i + 1}: ${line.trim()}`); });
    }
    expect(offenders).toEqual([]);
  });

  it('REQ-02 games never touch localStorage or compute ranks', async () => {
    const offenders = [];
    for (const file of await filesUnder('src/games')) {
      const text = await readFile(file, 'utf8');
      if (/localStorage|sessionStorage|indexedDB/.test(text)) offenders.push(`${file}: storage`);
      if (/rankOf|RANKS|core\/ranks/.test(text)) offenders.push(`${file}: ranks`);
    }
    expect(offenders).toEqual([]);
  });

  it('REQ-14 no runtime network APIs in the app source', async () => {
    const offenders = [];
    for (const file of await filesUnder('src')) {
      if (!file.endsWith('.js') || file === 'src/sw.js') continue;
      const text = await readFile(file, 'utf8');
      if (/\bfetch\(|XMLHttpRequest|WebSocket|EventSource|sendBeacon/.test(text)) offenders.push(file);
    }
    expect(offenders).toEqual([]);
  });
});
