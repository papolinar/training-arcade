import { h, clear } from '../dom.js';
import { button } from '../ui/button.js';
import { progressBar } from '../ui/progress.js';
import { resultCard } from '../ui/result-card.js';
import { nextOpenRound, progress } from '../world.js';
import { normalizeScore, rankOf } from '../ranks.js';

/**
 * Plays rounds of one game. Mounts the game into the stage, shows the shared
 * results card on finish(), saves after every round.
 * @param {import('../app.js').AppServices} app
 * @param {any} game loaded game module
 */
export function roundScreen(app, game) {
  let world = app.worlds.load(game.id);
  let index = nextOpenRound(world);
  let mounted = false;

  const stage = h('div', { class: 'stage', 'data-testid': 'stage' });
  const title = h('h1', null, game.title);
  const count = h('p', { class: 'count', 'data-testid': 'round-count' });
  const bar = h('div');
  const el = h('main', { class: 'screen round', 'data-testid': `round-${game.id}` },
    h('header', { class: 'topbar' },
      button({ label: 'Back', icon: 'back', variant: 'secondary', optionalLabel: true, testid: 'round-back', onClick: quit }),
      h('div', { class: 'grow' }, title, count, bar),
      button({ label: 'Skip', icon: 'skip', variant: 'secondary', optionalLabel: true, testid: 'round-skip', onClick: skip })),
    stage);

  start(index);
  return { el, destroy: unmount };

  function start(i) {
    unmount();
    index = i;
    const { done, total } = progress(world);
    count.textContent = `Round ${i + 1} of ${total}`;
    bar.replaceChildren(progressBar(done, total, { label: '' }));
    clear(stage);
    const host = h('div', { class: 'game-host', style: { position: 'absolute', inset: '0' } });
    stage.append(host);
    game.mount(host, makeContext(i));
    mounted = true;
  }

  function unmount() {
    if (!mounted) return;
    mounted = false;
    try {
      game.unmount();
    } catch (err) {
      console.error(`${game.id}.unmount failed`, err);
    }
  }

  function makeContext(i) {
    let reported = false;
    return {
      round: structuredClone(world.rounds[i]),
      index: i,
      total: world.rounds.length,
      cfg: app.settings.cfgForWorld(game, world),
      theme: app.themes.current,
      audio: app.audio,
      memory: app.worlds.memory(game.id),
      calibration: app.calibration,
      finish(score, detail = null) {
        if (reported) return;
        reported = true;
        onFinish(i, normalizeScore(score), detail);
      },
      skip,
      quit,
    };
  }

  function onFinish(i, score, detail) {
    world = app.worlds.record(game.id, i, score, detail);
    const rank = rankOf(score);
    app.audio.play(rank.rank === 'S' ? 'rankS' : 'rank');
    const next = nextOpenRound(world, i);
    bar.replaceChildren(progressBar(progress(world).done, world.rounds.length, { label: '' }));
    const card = resultCard({
      score,
      rank,
      feedback: typeof detail?.feedback === 'string' ? detail.feedback : '',
      nextLabel: next === -1 ? 'Finish' : 'Next',
      onAgain: () => start(i),
      onNext: () => (next === -1 ? quit() : start(next)),
    });
    stage.append(card);
  }

  function skip() {
    const next = nextOpenRound(world, index);
    if (next === -1 || next === index) return;
    start(next);
  }

  function quit() {
    app.go(`#/g/${game.id}`);
  }
}
