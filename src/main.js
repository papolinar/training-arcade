/**
 * Boot: services, themes, games, router. To add a game, add its folder and one
 * registerGame line below.
 */
import './styles/app.css';
import { createStore, migrate } from './core/store.js';
import { createSettings } from './core/settings.js';
import { createWorlds } from './core/world.js';
import { createRegistry } from './core/registry.js';
import { createThemes } from './core/themes.js';
import { createAudio } from './core/audio.js';
import { createCalibration } from './core/calibration.js';
import { createApp } from './core/app.js';
import { registerServiceWorker } from './core/sw-client.js';
import notebook from './themes/notebook.js';
import blocks from './themes/blocks.js';
import platformer from './themes/platformer.js';
import { WRITING_ICON } from './games/writing/icon.js';
import { RHYTHM_ICON } from './games/rhythm/icon.js';
import { MATH_ICON } from './games/math/icon.js';
import { COLORING_ICON } from './games/coloring/icon.js';

const DEMO_ICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.5l2.9 6 6.6.9-4.8 4.6 1.2 6.5L12 17.4l-5.9 3.1 1.2-6.5L2.5 9.4l6.6-.9z"/></svg>';

const registry = createRegistry();
const { registerGame } = registry;

registerGame({ id: 'writing', title: 'Writing', icon: WRITING_ICON, load: () => import('./games/writing/index.js') });
registerGame({ id: 'rhythm', title: 'Rhythm', icon: RHYTHM_ICON, load: () => import('./games/rhythm/index.js') });
registerGame({ id: 'math', title: 'Math', icon: MATH_ICON, load: () => import('./games/math/index.js') });
registerGame({ id: 'coloring', title: 'Coloring', icon: COLORING_ICON, load: () => import('./games/coloring/index.js') });
// The Demo game only shows with ?demo in the URL (tests and development).
registerGame({ id: 'demo', title: 'Demo', icon: DEMO_ICON, hidden: true, load: () => import('./games/demo/index.js') });

const store = createStore();
try {
  migrate(store);
} catch (err) {
  console.error(err);
}
const settings = createSettings(store);
const themes = createThemes();
for (const theme of [notebook, blocks, platformer]) themes.registerTheme(theme);
themes.applyTheme(settings.resolve('theme', null), document.documentElement);

const audio = createAudio(() => ({ sound: settings.resolve('sound', null), volume: settings.resolve('volume', null) }));

const app = createApp(document.getElementById('app'), {
  registry,
  settings,
  worlds: createWorlds(store, { settingValue: (key, gameId) => settings.resolve(key, { id: gameId }) }),
  themes,
  audio,
  store,
  calibration: createCalibration(store),
  showHidden: new URLSearchParams(location.search).has('demo'),
});

app.render().then(() => {
  performance.mark('arc-ready');
  document.documentElement.dataset.ready = 'true';
});
registerServiceWorker();
