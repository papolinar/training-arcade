import { describe, expect, it } from 'vitest';
import notebook from '../../src/themes/notebook.js';
import blocks from '../../src/themes/blocks.js';
import platformer from '../../src/themes/platformer.js';
import { coolS } from '../../src/themes/notebook-eggs.js';
import { snapTarget } from '../../src/core/ui/overscroll.js';

const ALL = [notebook, blocks, platformer];

describe('overscroll easter eggs', () => {
  it('REQ-101 every theme has a scene above and below: inline SVG, no scripts, handlers or outside URLs', () => {
    for (const theme of ALL) {
      for (const side of ['above', 'below']) {
        const scene = theme.overscroll?.[side];
        expect(scene?.background, `${theme.id} ${side}`).toBeTruthy();
        expect(scene.art).toMatch(/^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg"/);
        expect(scene.art).not.toMatch(/<script|\son[a-z]+=|https?:\/\/(?!www\.w3\.org\/2000\/svg)/i);
        expect(scene.background).not.toMatch(/https?:\/\/(?!www\.w3\.org\/2000\/svg)/);
      }
    }
  });

  it('REQ-101 Notebook: a "Do your best!" note with a smiley below; patterns and a Cool S above', () => {
    expect(notebook.overscroll.below.art).toContain('>Do your best!<');
    expect(notebook.overscroll.below.art).toContain('q18 16 36 0');
    const s = coolS(0, 0, 1);
    for (const line of ['M0 20L30 0L60 20', 'M0 120L30 140L60 120', 'M0 50L30 90', 'M30 50L60 90', 'M60 50L45 70', 'M0 90L15 70']) expect(s).toContain(line);
    expect(notebook.overscroll.above.art).toContain('M0 20L30 0L60 20');
    expect(notebook.overscroll.above.art).toContain('<polyline');
  });

  it('REQ-101 Platformer: pipes to a spinning 50 star coin below; a cloud rider fishing above', () => {
    const below = platformer.overscroll.below.art;
    expect(below).toContain('>50<');
    expect(below).toContain('class="egg-spin"');
    expect(below.match(/<rect /g).length).toBeGreaterThan(10);
    const above = platformer.overscroll.above.art;
    expect(above).toContain('class="egg-bob"');
    expect(above).toContain('class="egg-sway"');
  });

  it('REQ-101 Blocks: pockets of five kinds of rare gem blocks below; a flapping bird above', () => {
    const below = blocks.overscroll.below.art;
    const kinds = new Set([...below.matchAll(/href="#egg-gem-(\w+)" x=/g)].map((m) => m[1]));
    expect(kinds.size).toBe(5);
    expect(below).toContain('href="#egg-cave"');
    const above = blocks.overscroll.above.art;
    expect(above).toContain('class="egg-fly"');
    expect(above).toContain('egg-flap-a');
    expect(above).toContain('egg-flap-b');
  });
});

describe('overscroll spring-back', () => {
  const stage = { top: 320, height: 1180, viewport: 1180 };

  it('REQ-101 a pull past either stage end springs back to the stage', () => {
    expect(snapTarget(0, stage)).toBe(320);
    expect(snapTarget(200, stage)).toBe(320);
    expect(snapTarget(700, stage)).toBe(320);
    expect(snapTarget(320, stage)).toBeNull();
  });

  it('REQ-101 a stage taller than the screen scrolls freely inside', () => {
    const tall = { top: 320, height: 2000, viewport: 1180 };
    expect(snapTarget(900, tall)).toBeNull();
    expect(snapTarget(1140, tall)).toBeNull();
    expect(snapTarget(1400, tall)).toBe(1140);
  });
});
