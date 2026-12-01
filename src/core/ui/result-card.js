import { h } from '../dom.js';
import { button } from './button.js';
import { rankSticker } from './sticker.js';

/**
 * The results card every game shows after a round: sticker, message,
 * "Score N out of 100", one feedback line, Again and Next.
 * @param {{score:number, rank:{rank:string,msg:string,color:string}, feedback?:string,
 *          onAgain:Function, onNext:Function, nextLabel?:string}} opts
 */
export function resultCard({ score, rank, feedback = '', onAgain, onNext, nextLabel = 'Next' }) {
  const next = button({ label: nextLabel, icon: 'next', variant: 'big', testid: 'result-next', onClick: onNext });
  const card = h('section', { class: 'result', role: 'status', 'aria-live': 'polite', 'data-testid': 'result-card' },
    rankSticker(rank, { size: 76, pop: true }),
    h('div', { class: 'text' },
      h('p', { class: 'msg', 'data-testid': 'result-msg' }, rank.msg),
      h('p', { class: 'score', 'data-testid': 'result-score' }, `Score ${score} out of 100`),
      feedback ? h('p', { class: 'feedback', 'data-testid': 'result-feedback' }, feedback) : null),
    h('div', { class: 'actions' },
      button({ label: 'Again', icon: 'again', variant: 'secondary', testid: 'result-again', onClick: onAgain }),
      next));
  queueMicrotask(() => next.focus({ preventScroll: true }));
  return card;
}
