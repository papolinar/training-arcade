/**
 * Router (home ↔ game home ↔ round) and wiring of the shared services.
 * Routes live in the URL hash so a reload returns to the same game:
 *   #/            app home
 *   #/g/<id>      game home
 *   #/g/<id>/play rounds (after a reload this falls back to the game home)
 *
 * @typedef {{
 *   registry: ReturnType<import('./registry.js').createRegistry>,
 *   settings: ReturnType<import('./settings.js').createSettings>,
 *   worlds: ReturnType<import('./world.js').createWorlds>,
 *   themes: ReturnType<import('./themes.js').createThemes>,
 *   audio: ReturnType<import('./audio.js').createAudio>,
 *   store: ReturnType<import('./store.js').createStore>,
 *   calibration: ReturnType<import('./calibration.js').createCalibration>,
 *   showHidden: boolean,
 *   go(hash:string):void, play(gameId:string):void, render():void, openSettings(game:any):void,
 * }} AppServices
 */
import { clear, h } from './dom.js';
import { exportAll, importAll } from './store.js';
import { progress } from './world.js';
import { openSettingsSheet } from './ui/sheet.js';
import { showToast } from './ui/toast.js';
import { mountOverscroll, showStage } from './ui/overscroll.js';
import { homeScreen } from './screens/home.js';
import { gameHomeScreen } from './screens/game-home.js';
import { roundScreen } from './screens/round.js';

/**
 * @param {HTMLElement} root
 * @param {Omit<AppServices, 'go'|'play'|'render'|'openSettings'>} services
 */
export function createApp(root, services) {
  let screen = null;
  let renderToken = 0;
  let playing = false;
  let decor = {};

  /** @type {AppServices} */
  const app = {
    ...services,
    go(hash) {
      if (location.hash === hash) render();
      else location.hash = hash;
    },
    play(gameId) {
      playing = true;
      app.go(`#/g/${gameId}/play`);
    },
    render,
    openSettings,
  };

  function parseRoute() {
    const match = /^#\/g\/([a-z][a-z0-9-]*)(\/play)?$/.exec(location.hash);
    if (!match || !app.registry.has(match[1])) return { name: 'home' };
    return { name: match[2] ? 'play' : 'game', gameId: match[1] };
  }

  async function render() {
    const token = ++renderToken;
    const route = parseRoute();
    if (route.name === 'home' && location.hash && location.hash !== '#/') history.replaceState(null, '', '#/');

    let game = null;
    if (route.gameId) {
      try {
        game = await app.registry.loadGame(route.gameId);
      } catch (err) {
        console.error(err);
        showToast("Sorry, that game couldn't open.");
        history.replaceState(null, '', '#/');
        return render();
      }
      if (token !== renderToken) return;
    }

    let next;
    if (route.name === 'home') {
      next = homeScreen(app);
    } else if (route.name === 'play' && playing && canPlay(game)) {
      next = roundScreen(app, game);
    } else {
      if (route.name === 'play') history.replaceState(null, '', `#/g/${game.id}`);
      next = gameHomeScreen(app, game);
    }
    playing = false;
    show(next, route);
    applyThemeFor(game);
  }

  function canPlay(game) {
    const world = app.worlds.load(game.id);
    return Boolean(world) && !progress(world).finished;
  }

  function show(next, route) {
    screen?.destroy();
    screen = next;
    clear(root);
    root.append(next.el);
    document.body.classList.toggle('playing', route.name === 'play');
    showStage();
  }

  function currentGameId() {
    return parseRoute().gameId ?? null;
  }

  function applyThemeFor(game) {
    const theme = app.themes.applyTheme(app.settings.resolve('theme', game), document.documentElement);
    app.audio.setPack(theme.sounds);
    mountDecor(theme);
  }

  /** A theme's optional decoration: tappable things behind every screen, and scenes past the page ends. */
  function mountDecor(theme) {
    if (decor.themeId === theme.id) return;
    decor.unmount?.();
    decor.unmountOverscroll?.();
    decor.layer?.remove();
    decor = { themeId: theme.id };
    if (theme.overscroll) decor.unmountOverscroll = mountOverscroll(theme.overscroll);
    if (!theme.decor) return;
    decor.layer = h('div', { class: 'theme-decor', 'aria-hidden': 'true', 'data-testid': 'theme-decor' });
    document.getElementById('stage').append(decor.layer);
    decor.unmount = theme.decor(decor.layer, { play: (name) => app.audio.play(name) });
  }

  function openSettings(game) {
    const world = game ? app.worlds.load(game.id) : null;
    const before = JSON.stringify(app.settings.resolveAll(game));
    let imported = false;
    openSettingsSheet({
      settings: app.settings,
      themeOptions: app.themes.list(),
      game,
      world,
      onExport: () => exportBackup(),
      onAction: (def) => def.run?.({ audio: app.audio, calibration: app.calibration }),
      onImport: async (file) => {
        const message = await importBackup(file);
        imported = true;
        return message;
      },
      onClose: () => {
        if (imported) {
          if (parseRoute().name === 'play') history.replaceState(null, '', `#/g/${game.id}`);
          render();
          return;
        }
        // Rounds keep running under the sheet; only redraw screens that show settings.
        if (parseRoute().name !== 'play' && JSON.stringify(app.settings.resolveAll(game)) !== before) render();
      },
    });
  }

  async function exportBackup() {
    const json = JSON.stringify(exportAll(app.store), null, 2);
    const name = `training-arcade-backup-${new Date().toISOString().slice(0, 10)}.json`;
    const file = new File([json], name, { type: 'application/json' });
    // iOS home-screen apps handle the share sheet better than downloads.
    if (navigator.canShare?.({ files: [file] })) {
      try {
        await navigator.share({ files: [file] });
        return 'Backup shared.';
      } catch (err) {
        if (err?.name === 'AbortError') return 'Backup cancelled.';
      }
    }
    const url = URL.createObjectURL(file);
    const link = h('a', { href: url, download: name });
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
    return `Saved ${name}.`;
  }

  async function importBackup(file) {
    let backup;
    try {
      backup = JSON.parse(await file.text());
    } catch {
      throw new Error('That file is not a backup (not JSON).');
    }
    const count = importAll(app.store, backup);
    app.settings.reload();
    applyThemeFor(currentGameId() ? app.registry.loadedGame(currentGameId()) : null);
    return `Restored ${count} items.`;
  }

  // Settings like theme take effect at once, even mid-round.
  app.settings.onChange(() => {
    const id = currentGameId();
    applyThemeFor(id ? app.registry.loadedGame(id) : null);
  });

  window.addEventListener('hashchange', () => render());
  document.addEventListener('pointerdown', () => app.audio.unlock(), { capture: true });
  document.addEventListener('click', (e) => {
    if (e.target instanceof Element && e.target.closest('.btn, .card, .seg button, .switch')) app.audio.play('tap');
  }, { capture: true });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'hidden') return;
    // Worlds are saved after every round; this re-flushes the current one in case a write failed.
    const id = currentGameId();
    const world = id ? app.worlds.load(id) : null;
    if (world) app.worlds.save(id, world);
  });

  return app;
}
