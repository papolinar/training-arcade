import { describe, expect, it } from 'vitest';
import { REQUIRED_TOKENS, PRACTICE_TOKENS } from '../../src/core/themes.js';
import { createCoinCounter, MIN_GAP, MAX_GAP } from '../../src/themes/coin-counter.js';
import { blockLayout, BLOCK_SIZE } from '../../src/themes/platformer-blocks.js';
import notebook from '../../src/themes/notebook.js';
import blocks from '../../src/themes/blocks.js';
import platformer, { art, sounds } from '../../src/themes/platformer.js';

const ALL = [notebook, blocks, platformer];

describe('rhythm extra-tap marker', () => {
  it('REQ-63 every theme has its own --extra colour and five distinct grade colours', () => {
    expect(REQUIRED_TOKENS).toContain('--extra');
    expect(PRACTICE_TOKENS).toContain('--extra');
    for (const theme of ALL) {
      const extra = theme.tokens['--extra'].toLowerCase();
      for (const other of ['--good', '--accent', '--miss', '--out', '--ink', '--paper', '--surface']) {
        expect(extra, `${theme.id} ${other}`).not.toBe(theme.tokens[other].toLowerCase());
      }
      const grades = ['--good', '--grade-good', '--miss', '--out', '--extra'].map((t) => theme.tokens[t].toLowerCase());
      expect(new Set(grades).size, `${theme.id} grade colours`).toBe(grades.length);
    }
  });
});

describe('platformer coin counter', () => {
  it('REQ-64 a coin pops after 8 to 12 block taps, counted across blocks', () => {
    const lowest = createCoinCounter(() => 0);
    const pops = Array.from({ length: 16 }, () => lowest.tap());
    expect(pops.indexOf(true)).toBe(MIN_GAP - 1);
    expect(pops.lastIndexOf(true)).toBe(2 * MIN_GAP - 1);

    const highest = createCoinCounter(() => 0.999);
    expect(Array.from({ length: MAX_GAP }, () => highest.tap()).indexOf(true)).toBe(MAX_GAP - 1);
  });

  it('REQ-64 on average about one coin per 10 taps', () => {
    let seed = 7;
    const random = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
    const counter = createCoinCounter(random);
    let coins = 0;
    for (let i = 0; i < 10_000; i++) if (counter.tap()) coins++;
    expect(coins).toBeGreaterThan(900);
    expect(coins).toBeLessThan(1100);
  });
});

describe('platformer blocks', () => {
  it('REQ-64 blocks repeat across the page and none spills past its right edge', () => {
    for (const width of [390, 820, 1180]) {
      const layout = blockLayout(width);
      expect(layout.length).toBeGreaterThan(0);
      for (const { x } of layout) expect(x + BLOCK_SIZE).toBeLessThanOrEqual(width);
      expect(new Set(layout.map((b) => b.kind))).toEqual(new Set(['brick', 'star']));
    }
  });

  it('REQ-64 only Platformer has blocks; bump and coin are square-wave pack sounds', () => {
    expect(typeof platformer.decor).toBe('function');
    expect(notebook.decor).toBeUndefined();
    expect(blocks.decor).toBeUndefined();
    expect(art.coin()).toContain('<polygon');
    expect(sounds.bump.every(([, , , type]) => type === 'square')).toBe(true);
    expect(sounds.coin.length).toBeGreaterThan(1);
    expect(platformer.tokens['--frame-bg']).not.toContain('64px repeat-x');
  });
});
