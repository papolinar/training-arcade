/**
 * Setting definitions and resolution: per-game value → global value → default.
 * Stored as `arc_settings` = { global: {key: value}, games: {gameId: {key: value}} }.
 *
 * Definition fields:
 *  key, type ('select'|'toggle'|'range'|'text'|'action'), label, default,
 *  action: buttonLabel + run(services) (a button, no stored value),
 *  options [{value,label}] (select), min/max/step (range),
 *  scope: 'global' (shared, overridable per game if `overridable`) | 'game',
 *  content: true when changing it changes a World's rounds (waits for New World).
 */

export const GLOBAL_SETTINGS = [
  {
    key: 'theme', type: 'select', label: 'Theme', scope: 'global', overridable: true, default: 'notebook',
    options: [{ value: 'notebook', label: 'Notebook' }],
  },
  {
    key: 'length', type: 'select', label: 'Session length', scope: 'global', overridable: true, content: true,
    default: 'standard',
    options: [
      { value: 'quick', label: 'Quick (~3 min)' },
      { value: 'standard', label: 'Standard (~6 min)' },
      { value: 'long', label: 'Long (~10 min)' },
    ],
  },
  { key: 'sound', type: 'toggle', label: 'Sound', scope: 'global', default: true },
  { key: 'volume', type: 'range', label: 'Volume', scope: 'global', default: 70, min: 0, max: 100, step: 10 },
  {
    key: 'finger', type: 'toggle', label: 'Fingers can draw', scope: 'global', default: true,
    hint: 'Once the Apple Pencil touches the screen, fingers and palms are ignored.',
  },
  { key: 'name', type: 'text', label: 'Name', scope: 'global', default: '', maxLength: 20 },
];

const SETTINGS_KEY = 'settings';

/**
 * @param {ReturnType<import('./store.js').createStore>} store
 * @param {typeof GLOBAL_SETTINGS} [globalDefs]
 */
export function createSettings(store, globalDefs = GLOBAL_SETTINGS) {
  const load = () => {
    const raw = store.get(SETTINGS_KEY, null);
    return {
      global: raw?.global && typeof raw.global === 'object' ? raw.global : {},
      games: raw?.games && typeof raw.games === 'object' ? raw.games : {},
    };
  };
  let state = load();
  const listeners = new Set();
  const globalDef = (key) => globalDefs.find((d) => d.key === key);

  function save(change) {
    store.set(SETTINGS_KEY, state);
    for (const fn of listeners) fn(change);
  }

  /** Settings a game's "This game" tab shows: its own plus overridable globals. */
  function gameDefs(game) {
    const own = (game?.settings ?? []).filter((d) => d.scope !== 'global');
    const shared = globalDefs.filter((d) => d.overridable);
    const sharedKeys = new Set(shared.map((d) => d.key));
    // A game may restate a shared key (to give it its own default); keep the global definition.
    return [...shared, ...own.filter((d) => !sharedKeys.has(d.key))];
  }

  function defaultFor(key, game) {
    const fromGame = game?.settings?.find((d) => d.key === key);
    if (fromGame && fromGame.default !== undefined) return fromGame.default;
    return globalDef(key)?.default;
  }

  function resolve(key, game) {
    const id = game?.id;
    const perGame = id ? state.games[id] : undefined;
    if (perGame && key in perGame) return perGame[key];
    if (key in state.global) return state.global[key];
    return defaultFor(key, game);
  }

  /** Every global key plus the game's own keys, resolved. */
  function resolveAll(game) {
    const cfg = {};
    for (const def of globalDefs) cfg[def.key] = resolve(def.key, game);
    for (const def of game?.settings ?? []) cfg[def.key] = resolve(def.key, game);
    return cfg;
  }

  function setGlobal(key, value) {
    state.global[key] = value;
    save({ scope: 'global', key, value });
  }

  function setGame(gameId, key, value) {
    state.games[gameId] = { ...(state.games[gameId] ?? {}), [key]: value };
    save({ scope: 'game', gameId, key, value });
  }

  function isOverridden(gameId, key) {
    return Boolean(state.games[gameId] && key in state.games[gameId]);
  }

  function clearOverride(gameId, key) {
    if (!isOverridden(gameId, key)) return;
    delete state.games[gameId][key];
    save({ scope: 'game', gameId, key, value: undefined });
  }

  function contentKeys(game) {
    return [...globalDefs, ...(game?.settings ?? [])].filter((d) => d.content).map((d) => d.key);
  }

  /** Content settings whose current value differs from the World's snapshot. */
  function pendingForNextWorld(game, world) {
    if (!world?.cfgSnapshot) return [];
    return contentKeys(game).filter((key) => world.cfgSnapshot[key] !== resolve(key, game));
  }

  /** Config a running round sees: current values, but content keys frozen to the World. */
  function cfgForWorld(game, world) {
    const cfg = resolveAll(game);
    for (const key of contentKeys(game)) {
      if (world?.cfgSnapshot && key in world.cfgSnapshot) cfg[key] = world.cfgSnapshot[key];
    }
    return cfg;
  }

  return {
    globalDefs,
    gameDefs,
    resolve,
    resolveAll,
    setGlobal,
    setGame,
    isOverridden,
    clearOverride,
    contentKeys,
    pendingForNextWorld,
    cfgForWorld,
    reload() { state = load(); },
    onChange(fn) { listeners.add(fn); return () => listeners.delete(fn); },
  };
}
