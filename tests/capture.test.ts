import { describe, expect, it } from 'vitest';
import { Capture, PAUSE_MS } from '../src/engine/capture';
import { computeMetrics, median, weightedMedian } from '../src/engine/metrics';

const ev = (key: string, t: number, code = `Key${key.toUpperCase()}`) => ({ key, code, t, shift: null, capsLock: false });

describe('Capture', () => {
  it('records expected/typed/code/prevChar and ignores first-keystroke latency', () => {
    const c = new Capture('ab');
    c.handle(ev('a', 100));
    c.handle(ev('b', 350));
    expect(c.keystrokes).toHaveLength(2);
    expect(c.keystrokes[0]).toMatchObject({ expected: 'a', typed: 'a', code: 'KeyA', latency: null, prevChar: null, correct: true, first: true });
    expect(c.keystrokes[1]).toMatchObject({ expected: 'b', latency: 250, prevChar: 'a' });
    expect(c.done).toBe(true);
  });

  it('discards latencies over 2000 ms as pauses', () => {
    const c = new Capture('abc');
    c.handle(ev('a', 0));
    c.handle(ev('b', PAUSE_MS + 1));
    c.handle(ev('c', PAUSE_MS + 1 + PAUSE_MS));
    expect(c.keystrokes[1]?.latency).toBeNull();
    expect(c.keystrokes[2]?.latency).toBe(PAUSE_MS);
  });

  it('a Backspace fix still counts as an error (first attempt only)', () => {
    const c = new Capture('abc');
    c.handle(ev('a', 0));
    c.handle(ev('x', 100));
    c.handle({ key: 'Backspace', code: 'Backspace', t: 200, shift: null, capsLock: false });
    c.handle(ev('b', 300));
    const forB = c.keystrokes.filter((k) => k.pos === 1);
    expect(forB.map((k) => [k.typed, k.first, k.correct])).toEqual([
      ['x', true, false],
      ['b', false, false],
    ]);
    expect(c.firstErrors.has(1)).toBe(true);
    expect(c.backspaces).toBe(1);
    c.handle(ev('c', 400));
    expect(computeMetrics(c.keystrokes, 60000).accuracy).toBeCloseTo(2 / 3);
  });

  it('stop-on-error blocks the cursor until the right key', () => {
    const c = new Capture('ab', true);
    c.handle(ev('a', 0));
    expect(c.handle(ev('x', 100))).toBe('error-blocked');
    expect(c.pos).toBe(1);
    expect(c.handle(ev('b', 200))).toBe('done');
    expect(c.keystrokes.filter((k) => k.pos === 1)).toHaveLength(2);
  });

  it('a wrong final character does not end the test (non-stop mode)', () => {
    const c = new Capture('ab');
    c.handle(ev('a', 0));
    expect(c.handle(ev('x', 100))).toBe('error-blocked');
    expect(c.done).toBe(false);
    expect(c.marks[1]).toBe(false);
    c.handle({ key: 'Backspace', code: 'Backspace', t: 150, shift: null, capsLock: false });
    expect(c.pos).toBe(1);
    expect(c.marks[1]).toBeUndefined();
    expect(c.handle(ev('b', 200))).toBe('done');
    expect(computeMetrics(c.keystrokes, 60000).accuracy).toBe(0.5);
  });

  it('Ctrl+Backspace deletes back to the start of the word', () => {
    const c = new Capture('ab cd ef');
    for (const [i, ch] of [...'ab cd'].entries()) c.handle(ev(ch, i * 100, ch === ' ' ? 'Space' : undefined));
    expect(c.pos).toBe(5);
    expect(c.deleteWord(600)).toBe(true);
    expect(c.pos).toBe(3);
    expect(c.marks.slice(3, 5)).toEqual([undefined, undefined]);
    c.deleteWord(700);
    expect(c.pos).toBe(0);
    expect(c.backspaces).toBe(2);
  });

  it('records which Shift was used', () => {
    const c = new Capture('P');
    c.handle({ key: 'P', code: 'KeyP', t: 0, shift: 'ShiftLeft', capsLock: false });
    expect(c.keystrokes[0]?.shift).toBe('ShiftLeft');
  });

  it('ignores non-character keys and backspace before start', () => {
    const c = new Capture('a');
    expect(c.handle({ key: 'Shift', code: 'ShiftLeft', t: 0, shift: null, capsLock: false })).toBe('ignored');
    expect(c.handle({ key: 'Backspace', code: 'Backspace', t: 0, shift: null, capsLock: false })).toBe('ignored');
    expect(c.keystrokes).toHaveLength(0);
  });
});

describe('metrics', () => {
  it('net WPM counts first-attempt-correct chars / 5 per minute', () => {
    const c = new Capture('aaaaaaaaaa');
    for (let i = 0; i < 10; i++) c.handle(ev('a', i * 100));
    expect(computeMetrics(c.keystrokes, 60000).wpm).toBe(2);
  });
  it('median and weighted median', () => {
    expect(median([3, 1, 2])).toBe(2);
    expect(median([1, 2, 3, 4])).toBe(2.5);
    expect(median([])).toBeNull();
    expect(weightedMedian([{ v: 1, w: 1 }, { v: 10, w: 5 }])).toBe(10);
  });
});
