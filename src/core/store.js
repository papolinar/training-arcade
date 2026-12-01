/**
 * Namespaced key-value store over localStorage. Every key gets the `arc_` prefix.
 * Falls back to memory when storage is missing or throws (private mode, quota).
 * Games never use this directly; they get `ctx.memory`.
 */

export const PREFIX = 'arc_';
export const SCHEMA_VERSION = 1;
export const APP_ID = 'training-arcade';

/** Migrations keyed by the version they upgrade *to*. */
const MIGRATIONS = {
  // 2: (store) => { ... }
};

function defaultBackend() {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

/**
 * @param {Storage|null} [backend]
 */
export function createStore(backend = defaultBackend()) {
  const memory = new Map();
  let persistent = Boolean(backend);

  const fullKey = (key) => PREFIX + key;

  function get(key, fallback = null) {
    const k = fullKey(key);
    // Memory holds every value written this session, so it wins even if a disk write failed.
    if (memory.has(k)) return structuredClone(memory.get(k));
    if (!persistent) return fallback;
    try {
      const raw = backend.getItem(k);
      if (raw == null) return fallback;
      const value = JSON.parse(raw);
      memory.set(k, value);
      return structuredClone(value);
    } catch {
      return fallback;
    }
  }

  function set(key, value) {
    const k = fullKey(key);
    memory.set(k, structuredClone(value));
    if (!persistent) return false;
    try {
      backend.setItem(k, JSON.stringify(value));
      return true;
    } catch {
      return false;
    }
  }

  function remove(key) {
    const k = fullKey(key);
    memory.delete(k);
    if (!persistent) return;
    try {
      backend.removeItem(k);
    } catch {
      // Memory copy is already gone; nothing else to do.
    }
  }

  /** @returns {string[]} keys without the prefix */
  function keys() {
    const found = new Set();
    for (const k of memory.keys()) found.add(k);
    if (persistent) {
      try {
        for (let i = 0; i < backend.length; i++) {
          const k = backend.key(i);
          if (k?.startsWith(PREFIX)) found.add(k);
        }
      } catch {
        persistent = false;
      }
    }
    return [...found].map((k) => k.slice(PREFIX.length)).sort();
  }

  return { get, set, remove, keys, get persistent() { return persistent; } };
}

/**
 * Runs pending migrations and records the schema version.
 * @param {ReturnType<typeof createStore>} store
 * @param {Record<number, (store:any)=>void>} [migrations]
 * @param {number} [target]
 */
export function migrate(store, migrations = MIGRATIONS, target = SCHEMA_VERSION) {
  const from = store.get('schema', 0);
  if (from > target) {
    throw new Error(`Saved data is from a newer app version (${from} > ${target})`);
  }
  for (let v = from + 1; v <= target; v++) migrations[v]?.(store);
  store.set('schema', target);
  return { from, to: target };
}

/** Bundles every arc_ key into one JSON-ready object (Backup → Export). */
export function exportAll(store, now = new Date()) {
  const data = {};
  for (const key of store.keys()) data[key] = store.get(key);
  return { app: APP_ID, schema: SCHEMA_VERSION, exportedAt: now.toISOString(), data };
}

/**
 * Validates a backup and writes it over current data (Backup → Import).
 * @returns {number} number of keys restored
 */
export function importAll(store, backup) {
  if (!backup || typeof backup !== 'object' || backup.app !== APP_ID) {
    throw new Error('This file is not a Training Arcade backup.');
  }
  if (!Number.isInteger(backup.schema) || backup.schema > SCHEMA_VERSION) {
    throw new Error('This backup is from a newer version of the app.');
  }
  if (!backup.data || typeof backup.data !== 'object' || Array.isArray(backup.data)) {
    throw new Error('This backup has no data.');
  }
  const entries = Object.entries(backup.data);
  for (const [key] of entries) {
    if (!/^[a-z0-9_]+$/i.test(key)) throw new Error(`Bad key in backup: ${key}`);
  }
  for (const key of store.keys()) store.remove(key);
  for (const [key, value] of entries) store.set(key, value);
  store.set('schema', backup.schema);
  migrate(store);
  return entries.length;
}
