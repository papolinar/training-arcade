/**
 * Game registry. Adding a game = one folder + one registerGame line in main.js:
 *
 *   registerGame({ id: 'math', title: 'Math', icon: ICON, load: () => import('./games/math/index.js') });
 *
 * The id/title/icon here draw the home card without running the game's code.
 * `load` runs on first open; the loaded module must follow the contract below.
 */

const REQUIRED_FUNCTIONS = ['newWorld', 'mount', 'unmount'];
const ID_PATTERN = /^[a-z][a-z0-9-]*$/;

/**
 * Throws when a game module breaks the contract.
 * @param {any} mod
 * @param {string} [expectedId]
 */
export function validateGame(mod, expectedId) {
  const problems = [];
  if (!mod || typeof mod !== 'object') throw new Error('Game module must export an object');
  if (typeof mod.id !== 'string' || !ID_PATTERN.test(mod.id)) problems.push('id must be a lowercase string');
  if (expectedId && mod.id !== expectedId) problems.push(`id "${mod.id}" does not match registered "${expectedId}"`);
  if (typeof mod.title !== 'string' || !mod.title) problems.push('title is required');
  if (!Array.isArray(mod.settings)) problems.push('settings must be an array');
  for (const fn of REQUIRED_FUNCTIONS) {
    if (typeof mod[fn] !== 'function') problems.push(`${fn}() is required`);
  }
  if (mod.summarize !== undefined && typeof mod.summarize !== 'function') problems.push('summarize must be a function');
  if ('ranks' in mod) problems.push('games may not define ranks; thresholds live in core/ranks.js');
  for (const def of mod.settings ?? []) {
    if (!def?.key || !def.type) problems.push('each setting needs key and type');
  }
  if (problems.length) throw new Error(`Game "${mod?.id ?? expectedId}": ${problems.join('; ')}`);
  return mod;
}

export function createRegistry() {
  const entries = new Map();

  function registerGame({ id, title, icon = '', hidden = false, load }) {
    if (!ID_PATTERN.test(id ?? '')) throw new Error(`Bad game id: ${id}`);
    if (entries.has(id)) throw new Error(`Game "${id}" is already registered`);
    if (typeof load !== 'function') throw new Error(`Game "${id}" needs a load() function`);
    entries.set(id, { id, title, icon, hidden, load, module: null, pending: null });
  }

  /** @param {{includeHidden?: boolean}} [opts] */
  function listGames({ includeHidden = false } = {}) {
    return [...entries.values()]
      .filter((e) => includeHidden || !e.hidden)
      .map(({ id, title, icon, hidden }) => ({ id, title, icon, hidden }));
  }

  /** Loads (once) and validates a game module. */
  async function loadGame(id) {
    const entry = entries.get(id);
    if (!entry) throw new Error(`Unknown game "${id}"`);
    if (entry.module) return entry.module;
    entry.pending ??= entry.load().then((ns) => {
      entry.module = validateGame(ns?.default ?? ns, id);
      return entry.module;
    });
    try {
      return await entry.pending;
    } catch (err) {
      entry.pending = null;
      throw err;
    }
  }

  /** Already-loaded module or null (no loading). */
  const loadedGame = (id) => entries.get(id)?.module ?? null;

  return { registerGame, listGames, loadGame, loadedGame, has: (id) => entries.has(id) };
}
