import { describe, expect, it } from 'vitest';
import {
  ERR_CAP,
  MIN_KEY_SAMPLES,
  analyze,
  confidenceFor,
  evaluateMini,
  sessionWeights,
  weaknessScore,
  weaknessTimeline,
  weakestKeys,
} from '../src/engine/stats';
import { simulate } from './helpers';

const repeat = (s: string, n: number) => Array.from({ length: n }, () => s).join(' ');

describe('weakness formula', () => {
  it('is 0.6 * normErr + 0.4 * normSlow with clamping', () => {
    expect(weaknessScore(0, 0.5)).toBe(0);
    expect(weaknessScore(ERR_CAP, 5)).toBeCloseTo(1);
    expect(weaknessScore(ERR_CAP / 2, 0.8)).toBeCloseTo(0.3);
  });
  it('confidence levels', () => {
    expect(confidenceFor(MIN_KEY_SAMPLES - 1)).toBe('none');
    expect(confidenceFor(20)).toBe('low');
    expect(confidenceFor(200)).toBe('high');
  });
  it('session weights halve every 5 sessions, newest = 1', () => {
    const w = sessionWeights(6);
    expect(w[5]).toBe(1);
    expect(w[0]).toBeCloseTo(0.5);
  });
});

describe('analyze', () => {
  it('scores only keys with >= 20 samples and ranks the slow, error-prone key first', () => {
    const text = repeat('pa', 40); // p x40, a x40, space x39
    const typed: Record<number, string> = {};
    for (let i = 0; i < text.length; i += 12) if (text[i] === 'p') typed[i] = ';';
    const s = simulate(text, { typed, lat: (ch) => (ch === 'p' ? 450 : 150) });
    const a = analyze([s, simulate('q z')]);
    const p = a.keys.find((k) => k.id === 'KeyP');
    expect(p?.weakness).not.toBeNull();
    expect(weakestKeys(a, 1)[0]?.id).toBe('KeyP');
    expect(a.keys.find((k) => k.id === 'KeyQ')?.weakness).toBeNull();
    expect(a.confusions[0]).toMatchObject({ expected: 'p', typed: ';' });
  });

  it('counts bigrams only with >= 15 samples', () => {
    const a = analyze([simulate(repeat('lp', 16) + ' ' + repeat('qx', 3))]);
    expect(a.bigrams.map((b) => b.id)).toContain('lp');
    expect(a.bigrams.map((b) => b.id)).not.toContain('qx');
  });

  it('flags same-hand Shift for capitals', () => {
    const a = analyze([simulate('P A', { shift: 'ShiftRight' })]);
    // P is right pinky: ShiftRight is same hand; A is left pinky: ShiftRight is correct.
    expect(a.sameHandShift).toBe(1);
    expect(a.shiftedChars).toBe(2);
  });

  it('per-finger stats aggregate keys of that finger', () => {
    const a = analyze([simulate(repeat('pq', 10), { typed: { 0: 'o' } })]);
    const rp = a.fingers.find((f) => f.finger === 'RP');
    expect(rp?.attempts).toBe(10);
    expect(rp?.accuracy).toBeCloseTo(0.9);
  });

  it('recent sessions weigh more: improvement lowers weakness', () => {
    const text = repeat('pa', 30);
    const bad: Record<number, string> = {};
    for (let i = 0; i < text.length; i += 9) if (text[i] === 'p') bad[i] = ';';
    const old = Array.from({ length: 3 }, (_, i) => simulate(text, { typed: bad, startedAt: i }));
    const good = Array.from({ length: 10 }, (_, i) => simulate(text, { startedAt: 100 + i }));
    const before = analyze(old).keys.find((k) => k.id === 'KeyP')?.weakness ?? 0;
    const after = analyze([...old, ...good]).keys.find((k) => k.id === 'KeyP')?.weakness ?? 0;
    expect(after).toBeLessThan(before);
    const tl = weaknessTimeline([...old, ...good], ['KeyP']);
    expect(tl.length).toBeGreaterThan(1);
    expect(tl[tl.length - 1]?.values.KeyP).toBeCloseTo(after);
  });
});

describe('evaluateMini', () => {
  it('marks a key improving at >= 96% accuracy and <= median speed', () => {
    const s = simulate(repeat('pa', 30), { lat: () => 150 });
    expect(evaluateMini(s, ['KeyP'], 200).get('KeyP')).toBe(true);
    expect(evaluateMini(s, ['KeyP'], 100).get('KeyP')).toBe(false);
  });
  it('fails below 96% accuracy and abstains with < 3 samples', () => {
    const s = simulate(repeat('pa', 10), { typed: { 0: 'o' } });
    expect(evaluateMini(s, ['KeyP'], 1000).get('KeyP')).toBe(false);
    expect(evaluateMini(simulate('pa'), ['KeyP'], 1000).get('KeyP')).toBeUndefined();
  });
});
