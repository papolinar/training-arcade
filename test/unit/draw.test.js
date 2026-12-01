import { describe, expect, it } from 'vitest';
import { createPenRules } from '../../src/core/draw/pen-rules.js';
import { compareMasks, coverageScore, RASTER_SCALE } from '../../src/core/draw/raster.js';

/** RGBA mask from a string of '#' (on) and '.' (off). */
const mask = (pattern) => {
  const data = new Uint8ClampedArray(pattern.length * 4);
  [...pattern].forEach((ch, i) => { if (ch === '#') data[i * 4 + 3] = 255; });
  return data;
};

describe('pen rules (palm rejection)', () => {
  it('REQ-25 fingers draw until the Pencil is seen, then only the Pencil draws', () => {
    const rules = createPenRules();
    expect(rules.accepts('touch', true)).toBe(true);
    expect(rules.accepts('pen', true)).toBe(true);
    expect(rules.penSeen).toBe(true);
    expect(rules.accepts('touch', true)).toBe(false);
    expect(rules.accepts('pen', true)).toBe(true);
  });

  it('REQ-25 "Fingers can draw" off ignores touches; mouse always draws', () => {
    const rules = createPenRules();
    expect(rules.accepts('touch', false)).toBe(false);
    expect(rules.accepts('mouse', false)).toBe(true);
  });

  it('REQ-25 a touch stroke in progress when the Pencil lands is dropped', () => {
    const rules = createPenRules();
    expect(rules.dropsActiveStroke('touch', 'pen')).toBe(true);
    expect(rules.dropsActiveStroke('pen', 'pen')).toBe(false);
    expect(rules.dropsActiveStroke('touch', 'touch')).toBe(false);
  });
});

describe('raster scoring', () => {
  it('REQ-26 perfect tracing covers the whole letter with no ink outside', () => {
    const result = compareMasks({
      target: mask('.####.'),
      targetBand: mask('######'),
      ink: mask('.####.'),
      inkBand: mask('######'),
    });
    expect(result.coverage).toBe(1);
    expect(result.precision).toBe(1);
    expect([...result.missed]).toEqual([0, 0, 0, 0, 0, 0]);
    expect([...result.outside]).toEqual([0, 0, 0, 0, 0, 0]);
    expect(coverageScore(result)).toBe(100);
  });

  it('REQ-26 marks missed letter pixels and ink outside the band', () => {
    const result = compareMasks({
      target: mask('####....'),
      targetBand: mask('#####...'),
      ink: mask('##.....#'),
      inkBand: mask('###...##'),
    });
    expect(result.coverage).toBe(3 / 4);
    expect(result.precision).toBe(2 / 3);
    expect([...result.missed]).toEqual([0, 0, 0, 1, 0, 0, 0, 0]);
    expect([...result.outside]).toEqual([0, 0, 0, 0, 0, 0, 0, 1]);
  });

  it('REQ-26 score = 100 × min(1, cov/0.95)^1.2 × min(1, prec/0.93)', () => {
    expect(coverageScore({ coverage: 0.95, precision: 0.93 })).toBe(100);
    expect(coverageScore({ coverage: 0.5, precision: 1 })).toBe(Math.round(100 * (0.5 / 0.95) ** 1.2));
    expect(coverageScore({ coverage: 1, precision: 0.465 })).toBe(50);
    expect(coverageScore({ coverage: 0, precision: 0 })).toBe(0);
  });

  it('REQ-26 empty ink scores 0 and mismatched masks are rejected', () => {
    const empty = compareMasks({ target: mask('##'), targetBand: mask('##'), ink: mask('..'), inkBand: mask('..') });
    expect(empty).toMatchObject({ coverage: 0, precision: 0 });
    expect(() => compareMasks({ target: mask('##'), targetBand: mask('#'), ink: mask('##'), inkBand: mask('##') })).toThrow(/same size/);
  });

  it('REQ-27 scoring runs at 0.35 scale', () => {
    expect(RASTER_SCALE).toBe(0.35);
  });
});
