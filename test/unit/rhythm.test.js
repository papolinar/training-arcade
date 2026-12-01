import { describe, expect, it, vi } from 'vitest';
import rhythm from '../../src/games/rhythm/index.js';
import { PATTERNS, ROUNDS_BY_LENGTH, NOTES, WINDOWS_MS } from '../../src/games/rhythm/content.js';
import { buildRounds, onsetBeats, parsePattern } from '../../src/games/rhythm/pattern.js';
import {
  calibrationOffset, feedbackFor, gradeOf, judgeRound, leanOf, matchTaps, scoreRound, summarizeTrend, windowsFor,
} from '../../src/games/rhythm/timing.js';
import { buildCalibrationTimeline, buildTimeline, createScheduler, dueEvents, phaseAt } from '../../src/games/rhythm/timeline.js';
import { eventToAudioTime, heardTime } from '../../src/games/rhythm/clock.js';
import { createSounds, voiceFor } from '../../src/games/rhythm/sounds.js';
import { createRng } from '../../src/core/rng.js';
import { createStore } from '../../src/core/store.js';
import { buildWorld } from '../../src/core/world.js';
import { validateGame } from '../../src/core/registry.js';
import { createSettings } from '../../src/core/settings.js';
import { createCalibration, deviceType } from '../../src/core/calibration.js';

const W = windowsFor('normal');
const ms = (n) => n / 1000;

describe('Rhythm content and World', () => {
  it('REQ-36 patterns per level use only that level\'s notes and every bar has 4 beats', () => {
    const allowed = { 1: ['ta', 'shh'], 2: ['ta', 'ti-ti', 'shh'], 3: ['ta', 'ti-ti', 'shh', 'ta-a'], 4: Object.keys(NOTES) };
    for (const level of [1, 2, 3, 4]) {
      const list = PATTERNS[level];
      expect(new Set(list).size).toBe(list.length);
      for (const pattern of list) {
        const bars = parsePattern(pattern);
        expect(bars.length).toBe(level === 4 ? 2 : 1);
        for (const note of bars.flat()) expect(allowed[level]).toContain(note.name);
        expect(onsetBeats(bars).length).toBeGreaterThan(0);
      }
    }
    expect(PATTERNS[1]).toHaveLength(15);
    expect(PATTERNS[2]).toHaveLength(30);
    expect(PATTERNS[3]).toHaveLength(28);
    expect(PATTERNS[4]).toHaveLength(30);
    expect(PATTERNS[2].every((p) => p.includes('ti-ti'))).toBe(true);
    expect(PATTERNS[3].every((p) => p.includes('ta-a'))).toBe(true);
  });

  it('REQ-36 a bar that is not 4 beats is rejected', () => {
    expect(() => parsePattern('ta ta ta')).toThrow(/3 beats/);
    expect(() => parsePattern('ta-a ta-a ta')).toThrow(/5 beats/);
    expect(() => parsePattern('ta boom ta ta')).toThrow(/Unknown note/);
  });

  it('REQ-37 round counts follow session length and the same seed gives the same World', () => {
    for (const [length, n] of Object.entries(ROUNDS_BY_LENGTH)) {
      expect(buildRounds({ length, level: 2 }, createRng(3))).toHaveLength(n);
    }
    expect(ROUNDS_BY_LENGTH).toEqual({ quick: 6, standard: 10, long: 16 });
    const a = buildWorld(rhythm, { length: 'long', level: 2 }, { seed: 9, now: 1 });
    const b = buildWorld(rhythm, { length: 'long', level: 2 }, { seed: 9, now: 1 });
    expect(a.rounds).toEqual(b.rounds);
    expect(a.rounds.every((r) => r.level === 2 && PATTERNS[2].includes(r.pattern))).toBe(true);
  });

  it('REQ-37 no pattern repeats until the level list is used up', () => {
    const rounds = buildRounds({ length: 'long', level: 2 }, createRng(5));
    expect(new Set(rounds.map((r) => r.pattern)).size).toBe(16);
    const level1 = buildRounds({ length: 'long', level: 1 }, createRng(5));
    expect(new Set(level1.slice(0, 15).map((r) => r.pattern)).size).toBe(15);
  });

  it('REQ-38 onsets: ta 1, ti-ti 2, shh 0, ta-a 1 held 2 beats; bar 2 starts at beat 4', () => {
    expect(onsetBeats(parsePattern('ta ti-ti shh ta'))).toEqual([0, 1, 1.5, 3]);
    expect(onsetBeats(parsePattern('ta-a ta ta'))).toEqual([0, 2, 3]);
    expect(onsetBeats(parsePattern('ta shh shh shh | ta-a ti-ti shh'))).toEqual([0, 4, 6, 6.5]);
  });

  it('REQ-38 REQ-39 timeline: count-in, listen, count-in, play; onsets in seconds from tempo', () => {
    const t = buildTimeline({ bars: parsePattern('ta ti-ti shh ta'), bpm: 60, start: 10 });
    expect(t.phases.map((p) => [p.name, p.start, p.end])).toEqual([
      ['count1', 10, 14], ['listen', 14, 18], ['count2', 18, 22], ['play', 22, 26],
    ]);
    expect(t.listenOnsets).toEqual([14, 15, 15.5, 17]);
    expect(t.onsets).toEqual([22, 23, 23.5, 25]);
    expect(t.end).toBe(26);
    const kinds = (from, to) => dueEvents(t.events, from, to).map((e) => e.kind + (e.accent ? '!' : ''));
    expect(kinds(10, 14)).toEqual(['count!', 'count', 'count', 'count']);
    expect(kinds(14, 15)).toEqual(['tick!', 'wood']);
    expect(kinds(22, 26)).toEqual(['tick!', 'tick', 'tick', 'tick']);
    expect(phaseAt(t, 9)).toBe('before');
    expect(phaseAt(t, 23)).toBe('play');
    expect(phaseAt(t, 26)).toBe('after');
  });

  it('REQ-39 two-bar patterns get two-bar listen and play phases', () => {
    const t = buildTimeline({ bars: parsePattern(PATTERNS[4][0]), bpm: 120, start: 0 });
    expect(t.phases.map((p) => p.end - p.start)).toEqual([2, 4, 2, 4]);
  });

  it('REQ-39 the scheduler hands each event over once, inside the look-ahead window', () => {
    let now = 0;
    const played = [];
    const timers = [];
    const events = [0.1, 0.2, 0.5, 1].map((time) => ({ time, kind: 'tick', accent: false }));
    const s = createScheduler({
      events, clock: { now: () => now }, play: (e) => played.push(e.time),
      setTimer: (fn) => timers.push(fn), clearTimer: () => timers.pop(),
    });
    s.start();
    expect(played).toEqual([0.1]);
    now = 0.1;
    s.tick();
    expect(played).toEqual([0.1, 0.2]);
    now = 0.1;
    s.tick();
    expect(played).toEqual([0.1, 0.2]);
    now = 0.9;
    s.tick();
    expect(played).toEqual([0.1, 0.2, 1]);
    s.stop();
    expect(timers).toHaveLength(0);
  });
});

describe('Rhythm timing', () => {
  it('REQ-40 event timeStamp maps onto the audio clock via getOutputTimestamp, else currentTime', () => {
    const withStamp = { currentTime: 5, getOutputTimestamp: () => ({ contextTime: 4.9, performanceTime: 1000 }) };
    expect(eventToAudioTime(1100, withStamp, 1200)).toBeCloseTo(5.0, 9);
    const noStamp = { currentTime: 5 };
    expect(eventToAudioTime(1100, noStamp, 1200)).toBeCloseTo(4.9, 9);
    const zeroStamp = { currentTime: 5, getOutputTimestamp: () => ({ contextTime: 0, performanceTime: 0 }) };
    expect(eventToAudioTime(1150, zeroStamp, 1200)).toBeCloseTo(4.95, 9);
  });

  it('REQ-45 visuals follow the heard time: output timestamp, else currentTime minus reported latency', () => {
    const withStamp = { currentTime: 5, getOutputTimestamp: () => ({ contextTime: 4.9, performanceTime: 1000 }) };
    expect(heardTime(withStamp, 1050)).toBeCloseTo(4.95, 9);
    expect(heardTime({ currentTime: 5, outputLatency: 0.04, baseLatency: 0.01 }, 0)).toBeCloseTo(4.95, 9);
    expect(heardTime({ currentTime: 5 }, 0)).toBe(5);
  });

  it('REQ-41 each tap pairs with at most one note, closest pairs first', () => {
    const { notes, extra } = matchTaps([1, 1.5], [1.02, 1.03, 1.49], W);
    expect(notes.map((n) => n.tap)).toEqual([1.02, 1.49]);
    expect(extra).toEqual([1.03]);
  });

  it('REQ-41 a tap between two close notes goes to the nearer one; the other is a miss', () => {
    const { notes } = matchTaps([1, 1.25], [1.16], W);
    expect(notes.map((n) => n.grade)).toEqual(['miss', 'ok']);
    expect(notes[1].offset * 1000).toBeCloseTo(-90, 6);
  });

  it('REQ-41 taps outside the OK window do not pair; missing taps are Miss', () => {
    const { notes, extra } = matchTaps([1, 2], [1.2], W);
    expect(notes.map((n) => n.grade)).toEqual(['miss', 'miss']);
    expect(extra).toEqual([1.2]);
  });

  it('REQ-42 windows: Perfect ≤ 40, Good ≤ 80, OK ≤ 130 ms; Easy ×1.3, Hard ×0.75', () => {
    expect(WINDOWS_MS).toEqual({ perfect: 40, good: 80, ok: 130 });
    expect(gradeOf(ms(40), W)).toBe('perfect');
    expect(gradeOf(ms(-41), W)).toBe('good');
    expect(gradeOf(ms(80), W)).toBe('good');
    expect(gradeOf(ms(130), W)).toBe('ok');
    expect(gradeOf(ms(131), W)).toBe('miss');
    const easy = windowsFor('easy');
    expect(easy.ok * 1000).toBeCloseTo(169, 6);
    expect(gradeOf(ms(50), easy)).toBe('perfect');
    const hard = windowsFor('hard');
    expect(hard.perfect * 1000).toBeCloseTo(30, 6);
    expect(gradeOf(ms(35), hard)).toBe('good');
    expect(gradeOf(ms(90), hard)).toBe('ok');
    expect(gradeOf(ms(100), hard)).toBe('miss');
  });

  it('REQ-43 score = 100 × mean credit minus 5 per extra tap, clamped', () => {
    const notes = (...grades) => grades.map((grade) => ({ grade }));
    expect(scoreRound({ notes: notes('perfect', 'perfect'), extra: [] })).toBe(100);
    expect(scoreRound({ notes: notes('perfect', 'good', 'ok', 'miss'), extra: [] })).toBe(58);
    expect(scoreRound({ notes: notes('perfect', 'perfect'), extra: [1, 2] })).toBe(90);
    expect(scoreRound({ notes: notes('miss'), extra: [1] })).toBe(0);
    expect(scoreRound({ notes: [], extra: [] })).toBe(0);
  });

  it('REQ-43 the game module follows the contract and has no ranks', () => {
    expect(() => validateGame(rhythm, 'rhythm')).not.toThrow();
    expect('ranks' in rhythm).toBe(false);
  });

  it('REQ-44 rushing: mean < −25 ms with ≥ 60 % early taps', () => {
    const lean = leanOf([-50, -60, -40, 10]);
    expect(lean.lean).toBe('early');
    expect(feedbackFor(lean)).toBe("You're rushing: about 40 ms early. Wait for the beat!");
  });

  it('REQ-44 dragging: mean > 25 ms with ≥ 60 % late taps', () => {
    const lean = leanOf([50, 55, 45]);
    expect(lean.lean).toBe('late');
    expect(feedbackFor(lean)).toBe("You're dragging: about 50 ms late. Get ready sooner!");
  });

  it('REQ-44 right on the beat when the mean is small or the taps are split', () => {
    expect(feedbackFor(leanOf([20, -10, 25]))).toBe('Right on the beat!');
    // Mean +32 ms, but only half the taps are late.
    expect(leanOf([120, 100, -30, -62]).lean).toBe('on');
    expect(leanOf([26]).lean).toBe('late');
    expect(feedbackFor(leanOf([]))).toBe('Tap the big pad on each note.');
  });

  it('REQ-43 REQ-44 judgeRound reports score and a small detail for the World', () => {
    const onsets = [1, 2, 3, 4];
    const { score, detail } = judgeRound(onsets, [0.95, 1.94, 2.96, 3.93, 4.5], W);
    expect(detail.grades).toEqual({ perfect: 1, good: 3, ok: 0, miss: 0 });
    expect(score).toBe(85 - 5);
    expect(detail.lean).toBe('early');
    expect(detail.meanMs).toBe(-55);
    expect(detail.extra).toBe(1);
    expect(detail.feedback).toMatch(/rushing: about 60 ms early/);
  });

  it('REQ-47 calibration takes the median offset of matched taps and needs 5', () => {
    const clicks = [0, 0.75, 1.5, 2.25, 3, 3.75, 4.5, 5.25];
    const taps = [0.05, 0.82, 1.56, 2.31, 3.06, 3.9];
    expect(calibrationOffset(clicks, taps)).toBeCloseTo(60, 6);
    expect(calibrationOffset(clicks, taps.slice(0, 4))).toBeNull();
    // Two taps on one click count once.
    expect(calibrationOffset(clicks, [0.05, 0.06, 0.07, 0.08, 0.09])).toBeNull();
  });

  it('REQ-47 calibration starts with a 4-beat count-in, then 8 woodblock clicks to tap', () => {
    const t = buildCalibrationTimeline({ start: 1, bpm: 60, clicks: 8 });
    expect(t.counts).toEqual([1, 2, 3, 4]);
    expect(t.clicks).toEqual([5, 6, 7, 8, 9, 10, 11, 12]);
    expect(t.events.slice(0, 5).map((e) => e.kind + (e.accent ? '!' : ''))).toEqual(['count!', 'count', 'count', 'count', 'wood']);
    // A tap on the last count-in beat is a full beat from the first click, so it is not matched.
    expect(calibrationOffset(t.clicks, [4, 5.05, 6.05, 7.05, 8.05, 9.05])).toBeCloseTo(50, 6);
  });

  it('REQ-47 calibration is stored in arc_calib per device type and clamped', () => {
    const backend = new Map();
    const storage = { get length() { return backend.size; }, key: (i) => [...backend.keys()][i], getItem: (k) => backend.get(k) ?? null, setItem: (k, v) => backend.set(k, v), removeItem: (k) => backend.delete(k) };
    const store = createStore(storage);
    const ipad = createCalibration(store, 'ipad');
    expect(ipad.get()).toBeNull();
    expect(ipad.set(61.6)).toBe(62);
    createCalibration(store, 'iphone').set(-900);
    expect(JSON.parse(backend.get('arc_calib'))).toEqual({ ipad: 62, iphone: -250 });
    expect(createCalibration(store, 'ipad').get()).toBe(62);
  });

  it('REQ-47 device type: iPad (also iPadOS "Macintosh" with touch), iPhone, other', () => {
    expect(deviceType({ userAgent: 'Mozilla/5.0 (iPad; CPU OS 17_0)' })).toBe('ipad');
    expect(deviceType({ userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X)', maxTouchPoints: 5 })).toBe('ipad');
    expect(deviceType({ userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X)', maxTouchPoints: 0 })).toBe('other');
    expect(deviceType({ userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0)' })).toBe('iphone');
  });

  it('REQ-48 game home trend counts early / on the beat / late rounds', () => {
    expect(summarizeTrend([null, null])).toBe('Listen first, then tap it back.');
    const details = [{ lean: 'early' }, { lean: 'on' }, null, { lean: 'on' }, { lean: 'late' }, { lean: 'none' }];
    expect(summarizeTrend(details)).toBe('Timing so far: 1 early, 2 on the beat, 1 late');
    expect(rhythm.summarize({ detail: details })).toBe('Timing so far: 1 early, 2 on the beat, 1 late');
  });
});

describe('Rhythm settings and sound', () => {
  it('REQ-49 Level is a content setting (default 1); Tempo 50–120 default 72 and Picky apply at once', () => {
    const settings = createSettings(createStore(null));
    const cfg = settings.resolveAll(rhythm);
    expect(cfg.level).toBe(1);
    expect(cfg.tempo).toBe(72);
    expect(cfg.picky).toBe('normal');
    expect(settings.contentKeys(rhythm)).toEqual(['length', 'level']);
    const tempo = rhythm.settings.find((d) => d.key === 'tempo');
    expect([tempo.min, tempo.max]).toEqual([50, 120]);
    expect(rhythm.settings.find((d) => d.key === 'calibrate').type).toBe('action');
  });

  it('REQ-50 sounds are silent when Sound is off, and stopAll stops what is scheduled', () => {
    const made = [];
    const context = {
      state: 'running',
      createOscillator: () => {
        const osc = { frequency: {}, connect: (n) => n, start: vi.fn(), stop: vi.fn() };
        made.push(osc);
        return osc;
      },
      createGain: () => ({ gain: { setValueAtTime() {}, exponentialRampToValueAtTime() {} }, connect: (n) => n, disconnect() {} }),
    };
    const off = createSounds({ context, output: {}, audible: false }, {});
    off.playEvent({ time: 1, kind: 'wood' });
    expect(made).toHaveLength(0);

    const on = createSounds({ context, output: {}, audible: true }, {});
    on.playEvent({ time: 1, kind: 'tick', accent: true });
    expect(made).toHaveLength(1);
    expect(made[0].start).toHaveBeenCalledWith(1);
    on.stopAll();
    expect(made[0].stop).toHaveBeenCalledTimes(2);
    expect(voiceFor({ kind: 'count', accent: true })).toBe('countAccent');
    expect(voiceFor({ kind: 'wood', accent: false })).toBe('wood');
  });

  it('REQ-50 a test clock is silent', () => {
    const made = [];
    const context = { state: 'running', createOscillator: () => made.push(1) };
    createSounds({ context, output: {}, audible: true }, { silent: true }).play('wood', 1);
    expect(made).toHaveLength(0);
  });
});
