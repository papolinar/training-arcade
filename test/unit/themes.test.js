import { describe, expect, it } from 'vitest';
import { createThemes, REQUIRED_TOKENS, PRACTICE_TOKENS, contrast } from '../../src/core/themes.js';
import { notesFor, SFX } from '../../src/core/audio.js';
import { createSettings } from '../../src/core/settings.js';
import { createStore } from '../../src/core/store.js';
import notebook from '../../src/themes/notebook.js';
import blocks, { PALETTE, TILE, grassGrid, dirtGrid, stoneGrid, cloudGrid, gridSvg } from '../../src/themes/blocks.js';
import platformer, { art, sounds } from '../../src/themes/platformer.js';
import { pixelGridSvg } from '../../src/themes/svg-art.js';

const ALL = [notebook, blocks, platformer];

function memoryStorage() {
  const map = new Map();
  return {
    get length() { return map.size; },
    key: (i) => [...map.keys()][i] ?? null,
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k),
  };
}

function fakeRoot() {
  const props = {};
  return { props, style: { setProperty: (k, v) => { props[k] = v; } }, dataset: {}, ownerDocument: null };
}

describe('theme registry', () => {
  it('REQ-52 Blocks and Platformer define every required token and a sticker shape', () => {
    const themes = createThemes();
    for (const theme of ALL) themes.registerTheme(theme);
    for (const theme of ALL) {
      const root = fakeRoot();
      themes.applyTheme(theme.id, root);
      for (const token of REQUIRED_TOKENS) expect(root.props[token], `${theme.id} ${token}`).toBeTruthy();
      expect(root.dataset.theme).toBe(theme.id);
    }
    expect(() => themes.registerTheme({ ...blocks, id: 'x', sticker: undefined })).toThrow(/sticker/);
  });

  it('REQ-52 Theme options list Notebook, Blocks, Platformer; unknown ids fall back to Notebook', () => {
    const themes = createThemes();
    for (const theme of ALL) themes.registerTheme(theme);
    expect(themes.list()).toEqual([
      { value: 'notebook', label: 'Notebook' },
      { value: 'blocks', label: 'Blocks' },
      { value: 'platformer', label: 'Platformer' },
    ]);
    expect(themes.applyTheme('gone', fakeRoot()).id).toBe('notebook');
  });
});

describe('readable practice areas', () => {
  it('REQ-53 the Writing sheet tokens are the same in every theme', () => {
    for (const theme of [blocks, platformer]) {
      for (const token of PRACTICE_TOKENS) expect(theme.tokens[token], `${theme.id} ${token}`).toBe(notebook.tokens[token]);
    }
  });

  it.each(ALL.map((t) => [t.id, t]))('REQ-53 %s keeps text contrast high', (_, theme) => {
    const t = theme.tokens;
    const atLeast = (fg, bg, min) => expect(contrast(t[fg], t[bg]), `${theme.id} ${fg} on ${bg}`).toBeGreaterThanOrEqual(min);
    atLeast('--ink', '--surface', 7);
    atLeast('--ink', '--paper', 7);
    atLeast('--ink-soft', '--surface', 4.5);
    atLeast('--ink', '--bg', 4.5);
    atLeast('--secondary-ink', '--secondary', 4.5);
    atLeast('--accent-ink', '--accent', 4.5);
    // Sticker letters are large bold text, where WCAG asks for 3:1.
    for (const rank of ['gold', 'blue', 'teal', 'orange', 'grey']) atLeast('--sticker-ink', `--rank-${rank}`, 3);
  });
});

describe('frame art', () => {
  it('REQ-54 every theme draws its frame from tokens with no external URLs', () => {
    for (const theme of ALL) {
      expect(theme.tokens['--frame-bg']).toBeTruthy();
      expect(theme.tokens['--frame-bg']).not.toMatch(/https?:\/\/(?!www\.w3\.org\/2000\/svg)/);
    }
    expect(notebook.tokens['--frame-bg']).toContain('var(--rule)');
  });

  it('REQ-55 Blocks textures are deterministic 16×16 grids in the theme palette only', () => {
    const allowed = new Set([PALETTE.grass, PALETTE.dirt, PALETTE.stone].flat().map(([c]) => c).concat(PALETTE.pebble, PALETTE.crack));
    for (const make of [grassGrid, dirtGrid, stoneGrid]) {
      const grid = make();
      expect(grid).toHaveLength(TILE);
      expect(grid.every((row) => row.length === TILE)).toBe(true);
      expect(grid.flat().every((c) => allowed.has(c))).toBe(true);
      expect(gridSvg(make())).toBe(gridSvg(grid));
    }
    const grass = grassGrid();
    const greens = new Set(PALETTE.grass.map(([c]) => c));
    expect(grass[0].every((c) => greens.has(c))).toBe(true);
    expect(grass[TILE - 1].some((c) => greens.has(c))).toBe(false);
    expect(cloudGrid().flat().filter(Boolean).every((c) => c === PALETTE.cloud || c === PALETTE.cloudShade)).toBe(true);
  });

  it('REQ-55 the pixel SVG merges runs of one colour into one rect', () => {
    const svg = pixelGridSvg(4, 1, (x) => (x < 3 ? 'red' : null));
    expect(svg.match(/<rect /g)).toHaveLength(1);
    expect(svg).toContain('width="3"');
  });

  it('REQ-56 Blocks has square corners, a pixel display font and stepped stickers', () => {
    for (const token of ['--radius', '--radius-btn', '--radius-pill', '--radius-small', '--radius-knob']) expect(blocks.tokens[token]).toBe('0px');
    expect(blocks.tokens['--font-display']).toMatch(/^"Jersey 10"/);
    expect(blocks.tokens['--font-read']).toBe(notebook.tokens['--font-read']);
    expect(blocks.sticker.face).toMatch(/^<path d="M[\d,HVZ]+"\/>$/);
  });

  it('REQ-57 Platformer art: hills, bricks, star blocks, round coin stickers that sparkle', () => {
    expect(art.hills()).toContain('<path d="M20 204Q');
    expect(art.ground()).toContain('<rect');
    expect(art.starBlock()).toContain('<polygon');
    expect(platformer.tokens['--frame-bg']).toContain('linear-gradient(');
    expect(platformer.sticker.face).toContain('<circle');
    expect(platformer.tokens['--sparkle-display']).toBe('block');
    expect(notebook.tokens['--sparkle-display']).toBe('none');
    expect(blocks.tokens['--sparkle-display']).toBe('none');
  });
});

describe('theme sounds', () => {
  it('REQ-58 a sound pack replaces effects; missing ones fall back to the defaults', () => {
    expect(notesFor('tap', sounds)).toBe(sounds.tap);
    expect(notesFor('tap', null)).toBe(SFX.tap);
    expect(notesFor('tap', { correct: [] })).toBe(SFX.tap);
    expect(notebook.sounds).toBeUndefined();
    expect(blocks.sounds).toBeUndefined();
  });

  it('REQ-58 Platformer bleeps are square-wave oscillator notes, quieter than the defaults', () => {
    for (const name of Object.keys(SFX)) expect(sounds[name], name).toBeTruthy();
    for (const name of ['tap', 'correct', 'wrong', 'rank']) {
      for (const [freq, start, length, type, level] of sounds[name]) {
        expect(type).toBe('square');
        expect(level).toBeLessThan(0.8);
        expect(freq).toBeGreaterThan(0);
        expect(start).toBeGreaterThanOrEqual(0);
        expect(length).toBeGreaterThan(0);
      }
    }
  });
});

describe('theme setting', () => {
  it('REQ-60 defaults to Notebook; a game can override; clearing returns to the all-games theme', () => {
    const settings = createSettings(createStore(memoryStorage()));
    const writing = { id: 'writing', settings: [] };
    const rhythm = { id: 'rhythm', settings: [] };
    expect(settings.resolve('theme', null)).toBe('notebook');
    settings.setGlobal('theme', 'blocks');
    settings.setGame('rhythm', 'theme', 'platformer');
    expect(settings.resolve('theme', writing)).toBe('blocks');
    expect(settings.resolve('theme', rhythm)).toBe('platformer');
    settings.clearOverride('rhythm', 'theme');
    expect(settings.resolve('theme', rhythm)).toBe('blocks');
  });
});
