import { h } from '../dom.js';
import { button } from '../ui/button.js';
import { rankSticker } from '../ui/sticker.js';
import { progressBar } from '../ui/progress.js';
import { confirmDialog } from '../ui/modal.js';
import { progress, worldRank } from '../world.js';

/**
 * A game's home: World summary, Start / Keep going, New World.
 * @param {import('../app.js').AppServices} app
 * @param {any} game loaded game module
 */
export function gameHomeScreen(app, game) {
  const world = app.worlds.load(game.id);
  const { done, total, finished } = progress(world);
  const rank = worldRank(world);

  const createWorld = () => app.worlds.startNew(game, app.settings.resolveAll(game));
  const startNewWorld = () => {
    createWorld();
    app.render();
  };
  const askNewWorld = async () => {
    const yes = await confirmDialog({
      title: 'Start a new world?',
      text: 'Your scores here will reset.',
      yes: 'New world',
    });
    if (yes) startNewWorld();
  };
  const newWorldButton = (variant) => button({
    label: 'New World', icon: 'plus', variant, testid: 'new-world',
    onClick: world ? askNewWorld : startNewWorld,
    onLongPress: startNewWorld,
  });

  let headline;
  let actions;
  if (!world) {
    headline = 'Ready for a new world?';
    actions = [button({
      label: 'Start', icon: 'play', variant: 'big', testid: 'start',
      onClick: () => { createWorld(); app.play(game.id); },
    })];
  } else if (finished) {
    headline = `All done! You got ${rank.rank} rank`;
    actions = [newWorldButton('big')];
  } else {
    headline = done ? 'Keep going!' : 'Your world is ready';
    actions = [
      button({ label: done ? 'Keep going' : 'Start', icon: 'play', variant: 'big', testid: 'start', onClick: () => app.play(game.id) }),
      newWorldButton('secondary'),
    ];
  }

  const pending = world ? app.settings.pendingForNextWorld(game, world) : [];
  const el = h('main', { class: 'screen game-home', 'data-testid': `game-home-${game.id}` },
    h('header', { class: 'topbar' },
      button({ label: 'Home', icon: 'home', variant: 'secondary', optionalLabel: true, testid: 'go-home', onClick: () => app.go('#/') }),
      h('div', { class: 'grow' }, h('h1', null, game.title)),
      button({ icon: 'gear', variant: 'secondary square', ariaLabel: 'Settings', testid: 'open-settings', onClick: () => app.openSettings(game) })),
    h('section', { class: 'panel' },
      rankSticker(rank, { size: 112 }),
      h('p', { class: 'headline', 'data-testid': 'world-headline' }, headline),
      world ? progressBar(done, total) : null,
      world && game.summarize ? h('p', { class: 'note' }, game.summarize(world)) : null,
      pending.length ? h('p', { class: 'note', 'data-testid': 'pending-note' }, 'New settings apply to your next world.') : null,
      h('div', { class: 'actions' }, actions)));

  return { el, destroy() {} };
}
