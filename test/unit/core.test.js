import { describe, expect, it, vi } from 'vitest';
import { RANKS, rankOf, normalizeScore } from '../../src/core/ranks.js';
import { createRng } from '../../src/core/rng.js';
import { createStore, migrate, exportAll, importAll, SCHEMA_VERSION } from '../../src/core/store.js';
import { createSettings } from '../../src/core/settings.js';
import {
  buildWorld, recordRound, progress, worldScore, worldRank, nextOpenRound, groupScores, createWorlds, isWorld,
} from '../../src/core/world.js';
import { createRegistry, validateGame } from '../../src/core/registry.js';
import { createThemes, REQUIRED_TOKENS } from '../../src/core/themes.js';
import { gainFor } from '../../src/core/audio.js';
import notebook from '../../src/themes/notebook.js';
import demo from '../../src/games/demo/index.js';

/** In-memory stand-in for localStorage. */
function fakeStorage({ failWrites = false } = {}) {
  const map = new Map();
  return {
    get length() { return map.size; },
    key: (i) => [...map.keys()][i] ?? null,
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => { if (failWrites) throw new Error('QuotaExceeded'); map.set(k, String(v)); },
    removeItem: (k) => map.delete(k),
    raw: map,
  };
}

const fakeGame = (overrides = {}) => ({
  id: 'fake',
  title: 'Fake',
  settings: [{ key: 'level', type: 'select', label: 'Level', default: 1, scope: 'game', content: true }],
  newWorld: (cfg, rng) => ({ rounds: Array.from({ length: cfg.length === 'quick' ? 3 : 5 }, (_, i) => ({ i, r: rng.int(1000) })) }),
  mount() {},
  unmount() {},
  ...overrides,
});

describe('ranks', () => {
  it('REQ-01 rankOf uses the S/A/B/C/D thresholds at each boundary', () => {
    const cases = [[100, 'S'], [95, 'S'], [94, 'A'], [85, 'A'], [84, 'B'], [75, 'B'], [74, 'C'], [65, 'C'], [64, 'D'], [0, 'D']];
    for (const [score, rank] of cases) expect(rankOf(score).rank, `score ${score}`).toBe(rank);
  });

  it('REQ-01 RANKS is the single table, sorted high to low and ending at 0', () => {
    expect(RANKS.map((r) => r.min)).toEqual([95, 85, 75, 65, 0]);
  });

  it('REQ-01 scores are clamped and rounded to whole numbers; NaN is rejected', () => {
    expect(normalizeScore(94.6)).toBe(95);
    expect(normalizeScore(-3)).toBe(0);
    expect(normalizeScore(140)).toBe(100);
    expect(() => normalizeScore(Number.NaN)).toThrow();
    expect(() => normalizeScore('90')).toThrow();
  });
});

describe('seeded rng', () => {
  it('REQ-06 the same seed gives the same sequence', () => {
    const a = createRng(42);
    const b = createRng(42);
    const seqA = Array.from({ length: 20 }, () => a.next());
    expect(Array.from({ length: 20 }, () => b.next())).toEqual(seqA);
    expect(seqA.every((x) => x >= 0 && x < 1)).toBe(true);
  });

  it('REQ-06 different seeds differ, and helpers stay in range', () => {
    expect(createRng(1).next()).not.toBe(createRng(2).next());
    const rng = createRng(7);
    for (let i = 0; i < 200; i++) {
      const v = rng.range(3, 6);
      expect(v).toBeGreaterThanOrEqual(3);
      expect(v).toBeLessThanOrEqual(6);
    }
    expect(rng.shuffle([1, 2, 3, 4, 5]).sort()).toEqual([1, 2, 3, 4, 5]);
  });
});

describe('store', () => {
  it('REQ-03 prefixes every key with arc_ and round-trips JSON', () => {
    const backend = fakeStorage();
    const store = createStore(backend);
    store.set('settings', { a: 1 });
    expect([...backend.raw.keys()]).toEqual(['arc_settings']);
    expect(createStore(backend).get('settings')).toEqual({ a: 1 });
  });

  it('REQ-03 falls back to memory when storage throws or is missing', () => {
    const failing = createStore(fakeStorage({ failWrites: true }));
    expect(failing.set('x', 5)).toBe(false);
    expect(failing.get('x')).toBe(5);
    const none = createStore(null);
    none.set('y', [1]);
    expect(none.get('y')).toEqual([1]);
    expect(none.get('missing', 'dflt')).toBe('dflt');
  });

  it('REQ-03 corrupt JSON returns the fallback instead of throwing', () => {
    const backend = fakeStorage();
    backend.setItem('arc_bad', '{nope');
    expect(createStore(backend).get('bad', 'ok')).toBe('ok');
  });

  it('REQ-03 returned values are copies, so callers cannot mutate stored state', () => {
    const store = createStore(fakeStorage());
    store.set('w', { list: [1] });
    store.get('w').list.push(2);
    expect(store.get('w')).toEqual({ list: [1] });
  });

  it('REQ-03 migrate records the schema version and runs pending steps once', () => {
    const store = createStore(fakeStorage());
    const step = vi.fn();
    expect(migrate(store, { 1: step }, 1)).toEqual({ from: 0, to: 1 });
    migrate(store, { 1: step }, 1);
    expect(step).toHaveBeenCalledTimes(1);
    expect(store.get('schema')).toBe(1);
    store.set('schema', 99);
    expect(() => migrate(store)).toThrow(/newer/);
  });
});

describe('backup', () => {
  it('REQ-12 export then import restores settings and Worlds exactly', () => {
    const source = createStore(fakeStorage());
    source.set('settings', { global: { name: 'Kid' }, games: {} });
    source.set('world_demo', { seed: 1 });
    const backup = JSON.parse(JSON.stringify(exportAll(source)));
    expect(backup.schema).toBe(SCHEMA_VERSION);

    const target = createStore(fakeStorage());
    target.set('world_other', { stale: true });
    importAll(target, backup);
    expect(target.get('settings')).toEqual({ global: { name: 'Kid' }, games: {} });
    expect(target.get('world_demo')).toEqual({ seed: 1 });
    expect(target.get('world_other')).toBeNull();
  });

  it('REQ-12 import rejects files that are not our backups', () => {
    const store = createStore(fakeStorage());
    expect(() => importAll(store, { hello: 1 })).toThrow(/not a Training Arcade backup/);
    expect(() => importAll(store, { app: 'training-arcade', schema: 999, data: {} })).toThrow(/newer/);
    expect(() => importAll(store, { app: 'training-arcade', schema: 1, data: { 'bad key!': 1 } })).toThrow(/Bad key/);
  });
});

describe('settings', () => {
  it('REQ-04 resolves per-game, then global, then the game default, then the global default', () => {
    const settings = createSettings(createStore(fakeStorage()));
    const game = fakeGame({ settings: [{ key: 'length', type: 'select', default: 'quick', scope: 'global' }] });
    expect(settings.resolve('length', game)).toBe('quick');
    expect(settings.resolve('length', null)).toBe('standard');
    settings.setGlobal('length', 'long');
    expect(settings.resolve('length', game)).toBe('long');
    settings.setGame('fake', 'length', 'standard');
    expect(settings.resolve('length', game)).toBe('standard');
    expect(settings.isOverridden('fake', 'length')).toBe(true);
  });

  it('REQ-04 clearing an override falls back to the all-games value', () => {
    const settings = createSettings(createStore(fakeStorage()));
    const game = fakeGame();
    settings.setGlobal('theme', 'notebook');
    settings.setGame('fake', 'theme', 'other');
    settings.clearOverride('fake', 'theme');
    expect(settings.isOverridden('fake', 'theme')).toBe(false);
    expect(settings.resolve('theme', game)).toBe('notebook');
  });

  it('REQ-04 settings persist through the store', () => {
    const backend = fakeStorage();
    createSettings(createStore(backend)).setGlobal('name', 'Sam');
    expect(createSettings(createStore(backend)).resolve('name', null)).toBe('Sam');
  });

  it('REQ-05 content changes mid-World are reported as pending and do not reach the round', () => {
    const store = createStore(fakeStorage());
    const settings = createSettings(store);
    const game = fakeGame();
    const world = buildWorld(game, settings.resolveAll(game), { seed: 3 });
    expect(settings.pendingForNextWorld(game, world)).toEqual([]);
    settings.setGame('fake', 'level', 3);
    settings.setGlobal('sound', false);
    expect(settings.pendingForNextWorld(game, world)).toEqual(['level']);
    const cfg = settings.cfgForWorld(game, world);
    expect(cfg.level).toBe(1);
    expect(cfg.sound).toBe(false);
  });

  it('REQ-04 "This game" tab lists overridable globals plus the game\'s own settings', () => {
    const settings = createSettings(createStore(fakeStorage()));
    expect(settings.gameDefs(fakeGame()).map((d) => d.key)).toEqual(['theme', 'length', 'level']);
  });
});

describe('world lifecycle', () => {
  it('REQ-06 REQ-07 a World is rebuilt identically from its seed and survives JSON', () => {
    const game = fakeGame();
    const a = buildWorld(game, { length: 'standard' }, { seed: 99, now: 1 });
    const b = buildWorld(game, { length: 'standard' }, { seed: 99, now: 1 });
    expect(a).toEqual(b);
    expect(JSON.parse(JSON.stringify(a))).toEqual(a);
    expect(a.rounds).toHaveLength(5);
    expect(a.best).toEqual([null, null, null, null, null]);
    expect(a.cfgSnapshot).toEqual({ length: 'standard' });
  });

  it('REQ-07 keeps the best score per round and the detail that went with it', () => {
    let world = buildWorld(fakeGame(), {}, { seed: 1 });
    world = recordRound(world, 0, 70, { tip: 'first' });
    world = recordRound(world, 0, 60, { tip: 'worse' });
    expect(world.best[0]).toBe(70);
    expect(world.detail[0]).toEqual({ tip: 'first' });
    world = recordRound(world, 0, 88.4, { tip: 'better' });
    expect(world.best[0]).toBe(88);
    expect(world.detail[0]).toEqual({ tip: 'better' });
    expect(() => recordRound(world, 9, 50)).toThrow(RangeError);
  });

  it('REQ-07 World score is the mean of best scores over played rounds', () => {
    let world = buildWorld(fakeGame(), {}, { seed: 1 });
    expect(worldScore(world)).toBeNull();
    expect(worldRank(world)).toBeNull();
    world = recordRound(world, 0, 100);
    world = recordRound(world, 2, 80);
    expect(worldScore(world)).toBe(90);
    expect(worldRank(world).rank).toBe('A');
    expect(progress(world)).toEqual({ done: 2, total: 5, finished: false });
  });

  it('REQ-07 group scores average the rounds in each group', () => {
    const game = fakeGame({ newWorld: () => ({ rounds: [{ group: 'a' }, { group: 'a' }, { group: 'b' }] }) });
    let world = buildWorld(game, {}, { seed: 1 });
    world = recordRound(world, 0, 90);
    world = recordRound(world, 1, 70);
    expect(groupScores(world)).toEqual({ a: 80, b: null });
  });

  it('REQ-07 skipped rounds come back after the others', () => {
    let world = buildWorld(fakeGame(), {}, { seed: 1 });
    expect(nextOpenRound(world)).toBe(0);
    world = recordRound(world, 0, 50);
    // Round 1 skipped: from round 1 the next open one is 2, and after 4 it wraps back to 1.
    expect(nextOpenRound(world, 1)).toBe(2);
    for (const i of [2, 3, 4]) world = recordRound(world, i, 50);
    expect(nextOpenRound(world, 4)).toBe(1);
    world = recordRound(world, 1, 50);
    expect(nextOpenRound(world, 1)).toBe(-1);
    expect(progress(world).finished).toBe(true);
  });

  it('REQ-07 save and resume through the store; corrupt saves are ignored', () => {
    const backend = fakeStorage();
    const worlds = createWorlds(createStore(backend));
    const game = fakeGame();
    const created = worlds.startNew(game, { length: 'quick' }, { seed: 5 });
    worlds.record('fake', 1, 77, { note: 'x' });
    const resumed = createWorlds(createStore(backend)).load('fake');
    expect(resumed.rounds).toEqual(created.rounds);
    expect(resumed.best).toEqual([null, 77, null]);
    backend.setItem('arc_world_fake', JSON.stringify({ rounds: 'nope' }));
    expect(createWorlds(createStore(backend)).load('fake')).toBeNull();
    expect(isWorld(null)).toBe(false);
  });

  it('REQ-08 New World replaces only that game\'s World', () => {
    const worlds = createWorlds(createStore(fakeStorage()));
    const a = fakeGame({ id: 'aaa' });
    const b = fakeGame({ id: 'bbb' });
    worlds.startNew(a, {}, { seed: 1 });
    worlds.startNew(b, {}, { seed: 2 });
    worlds.record('aaa', 0, 90);
    worlds.record('bbb', 0, 80);
    worlds.startNew(a, {}, { seed: 3 });
    expect(worlds.load('aaa').best.every((s) => s == null)).toBe(true);
    expect(worlds.load('bbb').best[0]).toBe(80);
  });

  it('REQ-07 newWorld receives game memory that outlives Worlds', () => {
    const worlds = createWorlds(createStore(fakeStorage()));
    const seen = [];
    const game = fakeGame({ newWorld: (cfg, rng, memory) => { seen.push(memory); return { rounds: [{}] }; } });
    worlds.startNew(game, {});
    worlds.memory('fake').set({ weak: ['jump'] });
    worlds.startNew(game, {});
    expect(seen).toEqual([null, { weak: ['jump'] }]);
  });

  it('REQ-07 rejects a newWorld that returns no rounds', () => {
    expect(() => buildWorld(fakeGame({ newWorld: () => ({ rounds: [] }) }), {})).toThrow(/at least one round/);
  });
});

describe('registry', () => {
  it('REQ-02 registers games in order and loads each module once', async () => {
    const registry = createRegistry();
    const load = vi.fn(async () => ({ default: fakeGame({ id: 'one' }) }));
    registry.registerGame({ id: 'one', title: 'One', load });
    registry.registerGame({ id: 'two', title: 'Two', hidden: true, load: async () => ({ default: fakeGame({ id: 'two' }) }) });
    expect(registry.listGames().map((g) => g.id)).toEqual(['one']);
    expect(registry.listGames({ includeHidden: true }).map((g) => g.id)).toEqual(['one', 'two']);
    expect(load).not.toHaveBeenCalled();
    await Promise.all([registry.loadGame('one'), registry.loadGame('one')]);
    expect(load).toHaveBeenCalledTimes(1);
    expect(registry.loadedGame('one').id).toBe('one');
  });

  it('REQ-02 rejects duplicates and modules that break the contract', async () => {
    const registry = createRegistry();
    registry.registerGame({ id: 'one', title: 'One', load: async () => ({ default: { id: 'one' } }) });
    expect(() => registry.registerGame({ id: 'one', title: 'x', load: () => {} })).toThrow(/already/);
    await expect(registry.loadGame('one')).rejects.toThrow(/newWorld\(\) is required/);
    expect(() => validateGame(fakeGame({ ranks: [] }))).toThrow(/ranks/);
    expect(() => validateGame(fakeGame(), 'other')).toThrow(/does not match/);
  });

  it('REQ-19 the Demo game follows the contract and builds rounds per session length', () => {
    validateGame(demo, 'demo');
    const quick = buildWorld(demo, { length: 'quick', level: 1 }, { seed: 4 });
    const long = buildWorld(demo, { length: 'long', level: 3 }, { seed: 4 });
    expect(quick.rounds).toHaveLength(3);
    expect(long.rounds).toHaveLength(8);
    expect(long.rounds[0].targets).toHaveLength(5);
  });
});

describe('themes and audio', () => {
  it('REQ-13 Notebook defines every required token and applies them to the root', () => {
    const themes = createThemes();
    themes.registerTheme(notebook);
    const props = {};
    const root = { style: { setProperty: (k, v) => { props[k] = v; } }, dataset: {}, ownerDocument: null };
    themes.applyTheme('notebook', root);
    for (const token of REQUIRED_TOKENS) expect(props[token], token).toBeTruthy();
    expect(root.dataset.theme).toBe('notebook');
    expect(() => themes.registerTheme({ id: 'bad', tokens: {} })).toThrow(/missing tokens/);
  });

  it('REQ-20 sound off or volume 0 is silent; volume scales the gain', () => {
    expect(gainFor({ sound: false, volume: 100 })).toBe(0);
    expect(gainFor({ sound: true, volume: 0 })).toBe(0);
    expect(gainFor({ sound: true, volume: 50 })).toBeCloseTo(0.3);
    expect(gainFor({ sound: true, volume: 500 })).toBeCloseTo(0.6);
  });
});
