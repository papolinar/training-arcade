import { h } from '../dom.js';
import { button } from '../ui/button.js';
import { rankSticker } from '../ui/sticker.js';
import { progressBar } from '../ui/progress.js';
import { progress, worldRank } from '../world.js';

/**
 * App home: one card per game with its World rank and progress.
 * @param {import('../app.js').AppServices} app
 */
export function homeScreen(app) {
  const name = app.settings.resolve('name', null);
  const games = app.registry.listGames({ includeHidden: app.showHidden });

  const cards = games.map((meta) => gameCard(app, meta));
  const screen = h('main', { class: 'screen home', 'data-testid': 'home' },
    h('header', { class: 'topbar' },
      h('div', { class: 'grow' },
        h('h1', { class: 'title-xl' }, name ? `${name}'s Training Arcade` : 'Training Arcade'),
        h('p', { class: 'greet', 'data-testid': 'greet' }, name ? `Hi ${name}! Pick a game.` : 'Hi! Pick a game.')),
      button({ icon: 'gear', variant: 'secondary square', ariaLabel: 'Settings', testid: 'open-settings', onClick: () => app.openSettings(null) })),
    cards.length
      ? h('section', { class: 'cards', 'aria-label': 'Games' }, cards.map((c) => c.el))
      : h('p', { class: 'empty-note' }, 'Games are on the way!'));

  // Custom subtitles need the game's code; load it after the first paint.
  const idle = globalThis.requestIdleCallback ?? ((fn) => setTimeout(fn, 200));
  let cancelled = false;
  idle(() => {
    for (const card of cards) {
      app.registry.loadGame(card.id)
        .then((game) => { if (!cancelled) card.refine(game); })
        .catch((err) => console.error(err));
    }
  });

  return { el: screen, destroy: () => { cancelled = true; } };
}

function gameCard(app, meta) {
  const world = app.worlds.load(meta.id);
  const { done, total } = progress(world);
  const rank = worldRank(world);
  const sub = h('p', { class: 'sub', 'data-testid': 'card-sub' }, world ? subtitle(done, total) : 'Not started yet');
  const el = h('button', {
    type: 'button',
    class: 'card',
    'data-testid': `card-${meta.id}`,
    'data-rank': rank?.rank ?? '',
    onclick: () => app.go(`#/g/${meta.id}`),
  },
  h('span', { class: 'icon', svg: meta.icon.startsWith('<svg') ? meta.icon : null }, meta.icon.startsWith('<svg') ? null : meta.icon),
  h('h2', null, meta.title),
  sub,
  world ? progressBar(done, total, { label: '' }) : null,
  rank ? rankSticker(rank, { size: 60, label: `${meta.title} world rank ${rank.rank}` }) : null);

  return {
    id: meta.id,
    el,
    refine(game) {
      if (world && game.summarize) sub.textContent = `${subtitle(done, total)} · ${game.summarize(world)}`;
    },
  };
}

function subtitle(done, total) {
  return done === total ? 'All done!' : `${done} of ${total} done`;
}
