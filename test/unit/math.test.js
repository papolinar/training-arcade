import { describe, expect, it } from 'vitest';
import math from '../../src/games/math/index.js';
import { PROBLEMS_PER_SET, SETS_BY_LENGTH } from '../../src/games/math/content.js';
import {
  answerOf, bridgesTen, buildRounds, enabledOperations, keyOf, poolsFor, regroups, sentenceOf, slotsForSet, specialCount,
} from '../../src/games/math/problems.js';
import { createTries, feedbackLine, setScore, summarize } from '../../src/games/math/scoring.js';
import { createCountdown } from '../../src/games/math/countdown.js';
import {
  arrayPicture, baseTenPicture, groupsPicture, hintKind, hintPicture, problemPicture, sharePicture, tenFrameCells,
} from '../../src/games/math/pictures.js';
import { createRng } from '../../src/core/rng.js';
import { createStore } from '../../src/core/store.js';
import { buildWorld } from '../../src/core/world.js';
import { validateGame } from '../../src/core/registry.js';
import { createSettings } from '../../src/core/settings.js';

const ALL_OPS = { op_add: true, op_sub: true, op_mul: true, op_div: true };
const problemsOf = (rounds) => rounds.flatMap((r) => r.problems);
const plusMinus = (p) => p.op === 'add' || p.op === 'sub';
const check = (p) => ({ add: p.a + p.b, sub: p.a - p.b, mul: p.a * p.b, div: p.a / p.b }[p.op]);

/** Many Worlds per level, for range checks. */
function manyProblems(level, cfg = ALL_OPS, seeds = 40) {
  return Array.from({ length: seeds }, (_, s) => problemsOf(buildRounds({ level, length: 'long', ...cfg }, createRng(s + 1)))).flat();
}

describe('Math settings and World', () => {
  it('REQ-65 Level (default 2) and operation toggles (+ and − on) are content settings; Beat the clock is off and applies at once', () => {
    validateGame(math, 'math');
    const settings = createSettings(createStore(null));
    const cfg = settings.resolveAll(math);
    expect(cfg.level).toBe(2);
    expect([cfg.op_add, cfg.op_sub, cfg.op_mul, cfg.op_div]).toEqual([true, true, false, false]);
    expect(cfg.clock).toBe(false);
    expect(settings.contentKeys(math)).toEqual(['length', 'level', 'op_add', 'op_sub', 'op_mul', 'op_div']);
  });

  it('REQ-65 all operations off falls back to Add only', () => {
    expect(enabledOperations({ op_add: false, op_sub: false, op_mul: false, op_div: false })).toEqual(['add']);
    expect(enabledOperations({})).toEqual(['add', 'sub']);
    const rounds = buildRounds({ level: 2, length: 'quick', op_add: false, op_sub: false }, createRng(3));
    expect(problemsOf(rounds).every((p) => p.op === 'add')).toBe(true);
  });

  it('REQ-66 Quick 3 / Standard 5 / Long 8 sets of 5; same seed gives the same World, and it survives JSON', () => {
    for (const [length, sets] of Object.entries(SETS_BY_LENGTH)) {
      const rounds = buildRounds({ level: 2, length }, createRng(9));
      expect(rounds).toHaveLength(sets);
      for (const r of rounds) expect(r.problems).toHaveLength(PROBLEMS_PER_SET);
    }
    expect(SETS_BY_LENGTH).toEqual({ quick: 3, standard: 5, long: 8 });
    const cfg = { level: 4, length: 'long', ...ALL_OPS };
    const a = buildWorld(math, cfg, { seed: 42, now: 0 });
    const b = buildWorld(math, cfg, { seed: 42, now: 0 });
    expect(a.rounds).toEqual(b.rounds);
    expect(JSON.parse(JSON.stringify(a.rounds))).toEqual(a.rounds);
    expect(buildWorld(math, cfg, { seed: 43, now: 0 }).rounds).not.toEqual(a.rounds);
  });

  it('REQ-66 every problem is consistent: a op b = c, and the answer is the hidden number', () => {
    for (const level of [1, 2, 3, 4]) {
      for (const p of manyProblems(level, ALL_OPS, 10)) {
        expect(check(p)).toBe(p.c);
        expect(answerOf(p)).toBe(p[p.hide]);
        expect(sentenceOf(p).filter((x) => x === null)).toHaveLength(1);
      }
    }
  });
});

describe('Math problem ranges per level', () => {
  it('REQ-67 level 1: facts to 10, no zero operands', () => {
    for (const p of manyProblems(1, { op_add: true, op_sub: true })) {
      expect(Math.max(p.a, p.b, p.c)).toBeLessThanOrEqual(10);
      expect(Math.min(p.a, p.b)).toBeGreaterThanOrEqual(1);
    }
  });

  it('REQ-67 level 2: facts to 20; at least 2 of every 5 ± problems bridge 10', () => {
    const rounds = Array.from({ length: 30 }, (_, s) => buildRounds({ level: 2, length: 'long' }, createRng(s))).flat();
    for (const { problems } of rounds) {
      for (const p of problems) {
        expect(Math.max(p.a, p.b, p.c)).toBeLessThanOrEqual(20);
        expect(Math.min(p.a, p.b)).toBeGreaterThanOrEqual(1);
      }
      expect(problems.filter(bridgesTen).length).toBeGreaterThanOrEqual(2);
    }
    expect(bridgesTen({ op: 'add', a: 8, b: 5, c: 13 })).toBe(true);
    expect(bridgesTen({ op: 'sub', a: 13, b: 5, c: 8 })).toBe(true);
    expect(bridgesTen({ op: 'add', a: 12, b: 5, c: 17 })).toBe(false);
  });

  it('REQ-67 level 3: 2-digit ± 1-digit or ± tens, results to 100, no regrouping', () => {
    for (const p of manyProblems(3, { op_add: true, op_sub: true })) {
      expect(p.a).toBeGreaterThanOrEqual(10);
      expect(p.a).toBeLessThanOrEqual(99);
      expect(p.b < 10 || p.b % 10 === 0).toBe(true);
      expect(p.c).toBeLessThanOrEqual(100);
      expect(regroups(p)).toBe(false);
      if (p.op === 'add') expect(Math.floor(p.a / 10) + Math.floor(p.b / 10)).toBeLessThanOrEqual(9);
    }
  });

  it('REQ-67 level 4: 2-digit ± 2-digit to 100, every plain one regroups', () => {
    const plain = manyProblems(4, { op_add: true, op_sub: true }).filter((p) => p.hide === 'c');
    expect(plain.length).toBeGreaterThan(100);
    for (const p of plain) {
      expect(Math.min(p.a, p.b)).toBeGreaterThanOrEqual(10);
      expect(Math.max(p.a, p.b, p.c)).toBeLessThanOrEqual(100);
      expect(regroups(p)).toBe(true);
    }
  });

  it('REQ-68 level 4: 2 of every 5 ± problems are missing-number (a + ? = c, ? + b = c, c − ? = b), totals 11–20', () => {
    const rounds = Array.from({ length: 30 }, (_, s) => buildRounds({ level: 4, length: 'long' }, createRng(s))).flat();
    const forms = new Set();
    for (const { problems } of rounds) {
      const missing = problems.filter((p) => p.hide !== 'c');
      expect(missing).toHaveLength(2);
      for (const p of missing) {
        forms.add(`${p.op}-${p.hide}`);
        expect(p.op === 'add' ? p.c : p.a).toBeGreaterThan(10);
        expect(Math.max(p.a, p.b, p.c)).toBeLessThanOrEqual(20);
        expect(answerOf(p)).toBeGreaterThanOrEqual(1);
      }
    }
    expect([...forms].sort()).toEqual(['add-a', 'add-b', 'sub-b']);
    expect(sentenceOf({ op: 'add', a: 8, b: 7, c: 15, hide: 'b' })).toEqual([8, '+', null, '=', 15]);
    expect(sentenceOf({ op: 'sub', a: 15, b: 7, c: 8, hide: 'b' })).toEqual([15, '−', null, '=', 8]);
    expect(specialCount(5)).toBe(2);
    expect(specialCount(1)).toBe(1);
  });

  it('REQ-69 × sizes: level 1 2–3 groups of 1–5; levels 2–4 2–5 groups of 1–5; layout is groups or array', () => {
    const mulOnly = { op_add: false, op_sub: false, op_mul: true };
    const layouts = new Set();
    for (const level of [1, 2, 3, 4]) {
      const maxGroups = level === 1 ? 3 : 5;
      for (const p of manyProblems(level, mulOnly, 5)) {
        expect(p.op).toBe('mul');
        expect(p.a).toBeGreaterThanOrEqual(2);
        expect(p.a).toBeLessThanOrEqual(maxGroups);
        expect(p.b).toBeGreaterThanOrEqual(1);
        expect(p.b).toBeLessThanOrEqual(5);
        layouts.add(p.layout);
      }
    }
    expect([...layouts].sort()).toEqual(['array', 'groups']);
  });

  it('REQ-69 ÷ sizes, no remainders: level 1 ≤ 10 between 2; levels 2–3 ≤ 20 between 2–5; level 4 ≤ 25', () => {
    const divOnly = { op_add: false, op_sub: false, op_div: true };
    const limits = { 1: [10, 2, 2], 2: [20, 2, 5], 3: [20, 2, 5], 4: [25, 2, 5] };
    for (const [level, [maxTotal, minPlates, maxPlates]] of Object.entries(limits)) {
      const seen = manyProblems(Number(level), divOnly, 5);
      for (const p of seen) {
        expect(p.a % p.b).toBe(0);
        expect(p.a).toBeLessThanOrEqual(maxTotal);
        expect(p.b).toBeGreaterThanOrEqual(minPlates);
        expect(p.b).toBeLessThanOrEqual(maxPlates);
        expect(p.c).toBeGreaterThanOrEqual(1);
      }
      expect(Math.max(...seen.map((p) => p.a))).toBe(maxTotal === 25 ? 25 : maxTotal);
    }
  });

  it('REQ-70 no negative numbers at any level, with every operation on', () => {
    for (const level of [1, 2, 3, 4]) {
      for (const p of manyProblems(level)) expect(Math.min(p.a, p.b, p.c)).toBeGreaterThanOrEqual(0);
    }
  });

  it('REQ-70 no repeats within a World while the pool lasts; small pools repeat only after all are used', () => {
    for (const level of [1, 2, 3, 4]) {
      for (let seed = 1; seed <= 20; seed++) {
        const keys = problemsOf(buildRounds({ level, length: 'long', ...ALL_OPS }, createRng(seed))).map(keyOf);
        // Level 1 ÷ has only 5 facts; 10 ÷ slots in a Long World with all four on.
        const unique = level === 1 ? keys.filter((k) => !k.startsWith('div')) : keys;
        expect(new Set(unique).size).toBe(unique.length);
      }
    }
    const mulPool = poolsFor(1).main.mul.length;
    expect(mulPool).toBe(10);
    const keys = problemsOf(buildRounds({ level: 1, length: 'long', op_add: false, op_sub: false, op_mul: true }, createRng(5))).map(keyOf);
    expect(keys).toHaveLength(40);
    for (let start = 0; start + mulPool <= keys.length; start += mulPool) {
      expect(new Set(keys.slice(start, start + mulPool)).size).toBe(mulPool);
    }
  });

  it('REQ-71 each set spreads its 5 problems over the enabled operations, extra slots rotating', () => {
    expect(slotsForSet(['add', 'sub'], 0).sort()).toEqual(['add', 'add', 'add', 'sub', 'sub']);
    expect(slotsForSet(['add', 'sub'], 1).sort()).toEqual(['add', 'add', 'sub', 'sub', 'sub']);
    const four = slotsForSet(['add', 'sub', 'mul', 'div'], 2);
    expect(four).toHaveLength(5);
    expect(new Set(four).size).toBe(4);
    const rounds = buildRounds({ level: 2, length: 'long', ...ALL_OPS }, createRng(11));
    for (const { problems } of rounds) {
      const counts = ['add', 'sub', 'mul', 'div'].map((op) => problems.filter((p) => p.op === op).length);
      expect(Math.min(...counts)).toBeGreaterThanOrEqual(1);
      expect(Math.max(...counts)).toBeLessThanOrEqual(2);
    }
  });
});

describe('Math pictures and hints', () => {
  it('REQ-72 × and ÷ always have a picture; ± has none until a hint', () => {
    expect(problemPicture({ op: 'mul', a: 3, b: 4, c: 12, hide: 'c', layout: 'groups' })).toContain('3 groups of 4');
    expect(problemPicture({ op: 'mul', a: 3, b: 4, c: 12, hide: 'c', layout: 'array' })).toContain('3 rows of 4');
    expect(problemPicture({ op: 'div', a: 12, b: 3, c: 4, hide: 'c' })).toContain('12 cookies and 3 plates');
    expect(problemPicture({ op: 'add', a: 3, b: 4, c: 7, hide: 'c' })).toBeNull();
    expect((groupsPicture(3, 4).match(/class="m-dot"/g) ?? []).length).toBe(12);
    expect((arrayPicture(4, 5).match(/class="m-dot"/g) ?? []).length).toBe(20);
    expect((sharePicture(12, 3).match(/class="m-cookie"/g) ?? []).length).toBe(12);
    expect((sharePicture(12, 3, { dealt: true }).match(/class="m-cookie"/g) ?? []).length).toBe(12);
    expect((sharePicture(12, 3).match(/class="m-plate"/g) ?? []).length).toBe(3);
  });

  it('REQ-72 pictures carry no colours of their own (classes only)', () => {
    const svgs = [groupsPicture(5, 5, { count: true }), arrayPicture(5, 5, { count: true }), sharePicture(25, 5, { dealt: true }),
      baseTenPicture({ op: 'add', a: 47, b: 38, c: 85, hide: 'c' })];
    for (const s of svgs) expect(s).not.toMatch(/fill="|stroke="|#[0-9a-f]{3,6}|rgb/i);
  });

  it('REQ-75 hint: ten-frame to 20, base-ten blocks past 20, skip-count for ×, dealing for ÷', () => {
    expect(hintKind({ op: 'add', a: 8, b: 5, c: 13, hide: 'c' })).toBe('ten-frame');
    expect(hintKind({ op: 'add', a: 47, b: 8, c: 55, hide: 'c' })).toBe('base-ten');
    expect(hintKind({ op: 'mul', a: 3, b: 4, c: 12, hide: 'c' })).toBe('count');
    expect(hintKind({ op: 'div', a: 12, b: 3, c: 4, hide: 'c' })).toBe('deal');
    expect(tenFrameCells({ op: 'add', a: 8, b: 5, c: 13, hide: 'c' })).toEqual([...Array(8).fill('a'), ...Array(5).fill('b')]);
    expect(tenFrameCells({ op: 'sub', a: 13, b: 5, c: 8, hide: 'c' })).toEqual([...Array(8).fill('a'), ...Array(5).fill('cross')]);
    expect(tenFrameCells({ op: 'add', a: 8, b: 7, c: 15, hide: 'b' })).toEqual([...Array(8).fill('a'), ...Array(7).fill('gap')]);
    expect(tenFrameCells({ op: 'sub', a: 15, b: 7, c: 8, hide: 'b' })).toEqual([...Array(8).fill('a'), ...Array(7).fill('gap')]);
    const frames = hintPicture({ op: 'add', a: 8, b: 5, c: 13, hide: 'c' });
    expect((frames.match(/class="m-frame"/g) ?? []).length).toBe(2);
    const blocks = hintPicture({ op: 'add', a: 47, b: 38, c: 85, hide: 'c' });
    expect((blocks.match(/class="m-rod/g) ?? []).length).toBe(7);
    expect((blocks.match(/class="m-cube/g) ?? []).length).toBe(15);
    expect(hintPicture({ op: 'mul', a: 3, b: 4, c: 12, hide: 'c', layout: 'groups' })).toMatch(/>4<.*>8<.*>12</s);
  });
});

describe('Math tries and scoring', () => {
  it('REQ-74 tries: right first, right second, or shown after two wrong; a time-out counts as a wrong try', () => {
    const first = createTries(7);
    expect(first.submit(7)).toBe('right');
    expect(first.outcome).toBe('first');
    const second = createTries(7);
    expect(second.submit(6)).toBe('retry');
    expect(second.outcome).toBeNull();
    expect(second.submit(7)).toBe('right');
    expect(second.outcome).toBe('second');
    const shown = createTries(7);
    expect(shown.submit(null)).toBe('retry');
    expect(shown.submit(1)).toBe('shown');
    expect(shown.outcome).toBe('shown');
    expect(shown.submit(7)).toBe('shown');
  });

  it('REQ-76 set score = round(100 × sum / 5) with 1 / 0.5 / 0', () => {
    expect(setScore(['first', 'first', 'first', 'first', 'first'])).toBe(100);
    expect(setScore(['first', 'first', 'first', 'first', 'second'])).toBe(90);
    expect(setScore(['first', 'second', 'shown', 'first', 'second'])).toBe(60);
    expect(setScore(['shown', 'shown', 'shown', 'shown', 'shown'])).toBe(0);
  });

  it('REQ-76 feedback line names first tries, second tries and shown answers', () => {
    expect(feedbackLine(['first', 'first', 'first', 'first', 'first'])).toBe('All 5 right on the first try!');
    expect(feedbackLine(['first', 'first', 'first', 'first', 'second'])).toBe('4 right first try, 1 on the second try');
    expect(feedbackLine(['first', 'shown', 'second', 'shown', 'first'])).toBe('2 right first try, 1 on the second try, 2 answers shown');
  });

  it('REQ-77 countdown runs down, pauses, restarts, and expires', () => {
    let t = 0;
    const c = createCountdown(20, () => t);
    c.restart();
    t = 5000;
    expect(c.fraction()).toBeCloseTo(0.75);
    c.pause();
    t = 15000;
    expect(c.fraction()).toBeCloseTo(0.75);
    expect(c.running).toBe(false);
    c.restart();
    t = 35000;
    expect(c.expired()).toBe(true);
    expect(c.fraction()).toBe(0);
  });

  it('REQ-78 home card: "Right first try: N of M" from played sets', () => {
    expect(summarize([])).toBe('Sets of 5 problems. Hints are free!');
    const details = [
      { outcomes: ['first', 'first', 'second', 'first', 'shown'] },
      null,
      { outcomes: ['first', 'first', 'first', 'first', 'first'] },
    ];
    expect(summarize(details)).toBe('Right first try: 8 of 10');
    expect(math.summarize({ detail: details })).toBe('Right first try: 8 of 10');
  });
});
