import { describe, expect, it } from 'vitest';
import writing from '../../src/games/writing/index.js';
import { buildRounds, traceText, feedbackFor, summarizeScores } from '../../src/games/writing/rounds.js';
import { CATEGORIES, TOLERANCE, SENTENCES, PUNCTUATION, ITEMS_BY_LENGTH } from '../../src/games/writing/content.js';
import { STROKES } from '../../src/games/writing/strokes.js';
import { createRng } from '../../src/core/rng.js';
import { createStore } from '../../src/core/store.js';
import { buildWorld, createWorlds, groupScores } from '../../src/core/world.js';
import { validateGame } from '../../src/core/registry.js';
import { createThemes } from '../../src/core/themes.js';
import notebook from '../../src/themes/notebook.js';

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

const countBy = (rounds) => rounds.reduce((acc, r) => ({ ...acc, [r.group]: (acc[r.group] ?? 0) + 1 }), {});
const world = (length, seed = 7) => buildWorld(writing, { length, name: 'Sam' }, { seed, now: 1 });

describe('Writing World', () => {
  it('REQ-21 rounds go category by category and every round has a group', () => {
    const { rounds } = world('standard');
    const order = [...new Set(rounds.map((r) => r.group))];
    expect(order).toEqual(CATEGORIES.map((c) => c.id));
    const firstIndex = (g) => rounds.findIndex((r) => r.group === g);
    const lastIndex = (g) => rounds.findLastIndex((r) => r.group === g);
    for (let i = 1; i < order.length; i++) expect(firstIndex(order[i])).toBe(lastIndex(order[i - 1]) + 1);
  });

  it.each([
    ['quick', 16, { caps: 4, lower: 4, nums: 3, punct: 2, name: 1, sent: 2 }],
    ['standard', 31, { caps: 8, lower: 8, nums: 5, punct: 4, name: 2, sent: 4 }],
    ['long', 82, { caps: 26, lower: 26, nums: 10, punct: 11, name: 3, sent: 6 }],
  ])('REQ-22 %s has %i rounds', (length, total, perCategory) => {
    const { rounds } = world(length);
    expect(rounds).toHaveLength(total);
    expect(countBy(rounds)).toEqual(perCategory);
    expect(ITEMS_BY_LENGTH[length]).toEqual(perCategory);
  });

  it('REQ-22 the same seed builds the same World; another seed shuffles differently', () => {
    expect(world('quick', 3)).toEqual(world('quick', 3));
    expect(world('long', 3).rounds).not.toEqual(world('long', 4).rounds);
  });

  it('REQ-23 letters and numbers are three copies; no item repeats in a category', () => {
    const { rounds } = world('long');
    for (const r of rounds.filter((x) => ['caps', 'lower', 'nums'].includes(x.group))) {
      expect(r.text).toMatch(/^(\S) {2}\1 {2}\1$/);
    }
    for (const group of ['caps', 'lower', 'nums', 'punct', 'sent']) {
      const texts = rounds.filter((r) => r.group === group).map((r) => r.text);
      expect(new Set(texts).size).toBe(texts.length);
    }
  });

  it('REQ-23 punctuation items name the mark; sentences come from the bank', () => {
    const { rounds } = world('long');
    const punct = rounds.filter((r) => r.group === 'punct');
    expect(punct.map((r) => r.text).sort()).toEqual(PUNCTUATION.map(([t]) => t).sort());
    for (const r of punct) expect(r.hint).toMatch(/^Find the /);
    for (const r of rounds.filter((x) => x.group === 'sent')) expect(SENTENCES).toContain(r.text);
  });

  it('REQ-30 every capital, lowercase letter and digit has a stroke-order demo', () => {
    for (const ch of 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789') expect(STROKES[ch], ch).toBeTruthy();
  });
});

describe('Writing name rounds', () => {
  it('REQ-24 name rounds store no text and trace the current Name setting', () => {
    const names = world('standard').rounds.filter((r) => r.group === 'name');
    expect(names).toEqual([{ group: 'name', live: 'name' }, { group: 'name', live: 'name' }]);
    expect(traceText(names[0], { name: ' Sam ' })).toBe('Sam');
    expect(traceText(names[0], { name: '' })).toBe('');
    expect(traceText({ group: 'caps', text: 'A  A  A' }, { name: 'Sam' })).toBe('A  A  A');
  });

  it('REQ-24 changing Name clears only the name rounds that were scored', () => {
    let name = 'Sam';
    const store = createStore(memoryStorage());
    const worlds = createWorlds(store, { settingValue: (key) => (key === 'name' ? name : undefined) });
    const built = worlds.startNew(writing, { length: 'quick', name });
    const nameIndex = built.rounds.findIndex((r) => r.group === 'name');
    worlds.record('writing', 0, 80);
    worlds.record('writing', nameIndex, 90);
    expect(worlds.load('writing').best[nameIndex]).toBe(90);

    name = 'Samantha';
    const after = worlds.load('writing');
    expect(after.best[nameIndex]).toBeNull();
    expect(after.best[0]).toBe(80);
    expect(store.get('world_writing').best[nameIndex]).toBeNull();

    worlds.record('writing', nameIndex, 70);
    expect(worlds.load('writing').best[nameIndex]).toBe(70);
  });
});

describe('Writing scoring and module', () => {
  it('REQ-27 Picky tolerances are Easy .17 / Normal .12 / Hard .08 and Picky is not a content setting', () => {
    expect(TOLERANCE).toEqual({ easy: 0.17, normal: 0.12, hard: 0.08 });
    const picky = writing.settings.find((s) => s.key === 'picky');
    expect(picky.default).toBe('normal');
    expect(picky.content).toBeFalsy();
  });

  it('REQ-29 the module follows the contract and defines no ranks', () => {
    expect(() => validateGame(writing, 'writing')).not.toThrow();
    expect('ranks' in writing).toBe(false);
  });

  it('REQ-29 feedback names the weaker side', () => {
    expect(feedbackFor({ coverage: 0.5, precision: 1 }, 40)).toMatch(/missed/);
    expect(feedbackFor({ coverage: 1, precision: 0.5 }, 50)).toMatch(/outside/);
    expect(feedbackFor({ coverage: 1, precision: 1 }, 100)).toMatch(/Super/);
  });

  it('REQ-30 "Show me first" is a Writing setting, on by default', () => {
    expect(writing.settings.find((s) => s.key === 'showMe')).toMatchObject({ type: 'toggle', default: true });
  });

  it('REQ-31 the Notebook theme defines the sheet tokens', () => {
    expect(() => createThemes().registerTheme(notebook)).not.toThrow();
    for (const token of ['--rule-top', '--rule-mid', '--guide-fill', '--guide-dash', '--demo', '--demo-halo', '--demo-dot', '--demo-edge']) {
      expect(notebook.tokens[token], token).toBeTruthy();
    }
  });

  it('REQ-33 the home card summary lists per-category scores', () => {
    const w = world('quick');
    w.best = w.rounds.map((r) => (r.group === 'caps' ? 90 : r.group === 'lower' ? 70 : null));
    expect(summarizeScores(groupScores(w))).toBe('ABC 90 · abc 70');
    expect(writing.summarize(w)).toBe('ABC 90 · abc 70');
    expect(summarizeScores({})).toMatch(/Trace/);
  });

  it('REQ-21 buildRounds falls back to Standard for an unknown length', () => {
    expect(buildRounds({ length: 'odd' }, createRng(1))).toHaveLength(31);
  });
});
