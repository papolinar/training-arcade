/**
 * Per-game World lifecycle: create, record a round, save, resume, start over.
 * Stored as `arc_world_<gameId>` =
 *   { v, seed, createdAt, rounds:[spec], best:[score|null], detail:[any|null], cfgSnapshot, live?:[any] }
 *
 * Live rounds: a round spec with `live: '<settingKey>'` shows that setting's
 * current value (Writing's name rounds trace the Name setting). The value is
 * kept in `live[i]` when the round is scored; if the setting changes later,
 * that round's score is cleared on the next load so it gets played again.
 */
import { createRng, newSeed } from './rng.js';
import { normalizeScore, rankOf } from './ranks.js';

const WORLD_VERSION = 1;
const worldKey = (gameId) => `world_${gameId}`;
const memoryKey = (gameId) => `mem_${gameId}`;

/** @returns {boolean} true when the value has the shape of a saved World */
export function isWorld(value) {
  return Boolean(
    value &&
      Array.isArray(value.rounds) &&
      value.rounds.length > 0 &&
      Array.isArray(value.best) &&
      value.best.length === value.rounds.length &&
      Number.isInteger(value.seed),
  );
}

/**
 * Builds a fresh World. Content settings are snapshotted so later changes wait for New World.
 * @param {{id:string, newWorld:Function}} game
 * @param {Record<string, any>} cfg resolved settings
 * @param {{seed?:number, now?:number, memory?:any}} [opts]
 */
export function buildWorld(game, cfg, { seed = newSeed(), now = Date.now(), memory = null } = {}) {
  const built = game.newWorld(cfg, createRng(seed), memory);
  const rounds = built?.rounds;
  if (!Array.isArray(rounds) || rounds.length === 0) {
    throw new Error(`${game.id}.newWorld() must return { rounds: [...] } with at least one round`);
  }
  // Round specs must survive JSON so a saved World resumes identically.
  const plainRounds = JSON.parse(JSON.stringify(rounds));
  return {
    v: WORLD_VERSION,
    seed,
    createdAt: now,
    rounds: plainRounds,
    best: plainRounds.map(() => null),
    detail: plainRounds.map(() => null),
    cfgSnapshot: { ...cfg },
  };
}

/** Records a round result, keeping the best score. Returns a new World. */
export function recordRound(world, index, score, detail = null) {
  if (!Number.isInteger(index) || index < 0 || index >= world.rounds.length) {
    throw new RangeError(`Round ${index} is outside this World`);
  }
  const value = normalizeScore(score);
  const best = world.best.slice();
  const details = (world.detail ?? world.best.map(() => null)).slice();
  if (best[index] == null || value >= best[index]) {
    best[index] = value;
    details[index] = detail ?? null;
  }
  return { ...world, best, detail: details };
}

/** Remembers the setting value a live round was played with. Returns a new World. */
export function noteLiveValue(world, index, value) {
  const live = (world.live ?? world.rounds.map(() => null)).slice();
  live[index] = value ?? null;
  return { ...world, live };
}

/**
 * Clears scores of live rounds whose setting changed since they were played.
 * @param {any} world
 * @param {(key:string) => any} currentValue
 * @returns {{world:any, changed:boolean}}
 */
export function clearStaleLiveRounds(world, currentValue) {
  const stale = world.rounds
    .map((round, i) => (round.live && world.best[i] != null && (world.live?.[i] ?? null) !== (currentValue(round.live) ?? null) ? i : -1))
    .filter((i) => i >= 0);
  if (!stale.length) return { world, changed: false };
  const best = world.best.slice();
  const detail = (world.detail ?? world.best.map(() => null)).slice();
  for (const i of stale) {
    best[i] = null;
    detail[i] = null;
  }
  return { world: { ...world, best, detail }, changed: true };
}

export function progress(world) {
  const total = world?.rounds.length ?? 0;
  const done = world ? world.best.filter((s) => s != null).length : 0;
  return { done, total, finished: total > 0 && done === total };
}

/** Mean of the best score over played rounds, or null if none played. */
export function worldScore(world) {
  return meanOf(world?.best ?? []);
}

/** Mean score per round `group` (e.g. Writing categories). */
export function groupScores(world) {
  const groups = new Map();
  world.rounds.forEach((round, i) => {
    const group = round.group ?? '';
    if (!groups.has(group)) groups.set(group, []);
    groups.get(group).push(world.best[i]);
  });
  return Object.fromEntries([...groups].map(([g, scores]) => [g, meanOf(scores)]));
}

export function worldRank(world) {
  const score = worldScore(world);
  return score == null ? null : rankOf(score);
}

/**
 * Next round without a score, searching forward from `after` and wrapping around,
 * so skipped rounds come back after the others.
 * @returns {number} index, or -1 when every round has a score
 */
export function nextOpenRound(world, after = -1) {
  const n = world.rounds.length;
  for (let step = 1; step <= n; step++) {
    const i = (((after + step) % n) + n) % n;
    if (world.best[i] == null) return i;
  }
  return -1;
}

function meanOf(scores) {
  const played = scores.filter((s) => s != null);
  if (!played.length) return null;
  return Math.round(played.reduce((a, b) => a + b, 0) / played.length);
}

/**
 * Store-backed World access for every game.
 * @param {ReturnType<import('./store.js').createStore>} store
 * @param {{settingValue?: (key:string, gameId:string) => any}} [opts] current setting values for live rounds
 */
export function createWorlds(store, { settingValue = () => undefined } = {}) {
  return {
    load(gameId) {
      const saved = store.get(worldKey(gameId), null);
      if (!isWorld(saved)) return null;
      const { world, changed } = clearStaleLiveRounds(saved, (key) => settingValue(key, gameId));
      if (changed) store.set(worldKey(gameId), world);
      return world;
    },
    save(gameId, world) {
      store.set(worldKey(gameId), world);
      return world;
    },
    /** Replaces only this game's World. */
    startNew(game, cfg, opts = {}) {
      const memory = store.get(memoryKey(game.id), null);
      const world = buildWorld(game, cfg, { ...opts, memory });
      store.set(worldKey(game.id), world);
      return world;
    },
    record(gameId, index, score, detail) {
      const current = this.load(gameId);
      if (!current) throw new Error(`No World for ${gameId}`);
      let next = recordRound(current, index, score, detail);
      const liveKey = next.rounds[index].live;
      if (liveKey) next = noteLiveValue(next, index, settingValue(liveKey, gameId));
      return this.save(gameId, next);
    },
    /** Game-scoped data that outlives Worlds (ctx.memory). */
    memory(gameId) {
      return {
        get: () => store.get(memoryKey(gameId), null),
        set: (value) => store.set(memoryKey(gameId), value),
      };
    },
  };
}
