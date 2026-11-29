import { describe, expect, it } from 'vitest';
import { WORDS } from '../src/data/words';
import {
  ASSESSMENT_MIN_CAPITALS,
  ASSESSMENT_MIN_PER_KEY,
  assessmentKeys,
  assessmentTexts,
  bigramDrill,
  coverage,
  isolationDrill,
  isolationNeighbours,
  miniTest,
  sentenceTest,
  wordDrill,
  wordWeakness,
} from '../src/engine/generate';
import { buildLesson, dailySession, effectiveWeakness } from '../src/engine/lessons';
import { createRng } from '../src/engine/rng';
import { analyze } from '../src/engine/stats';
import { isTypeable, keyForChar } from '../src/data/layout';
import { simulate } from './helpers';

describe('assessment', () => {
  for (const numbers of [false, true]) {
    for (const seed of [1, 2, 3, 42, 999]) {
      it(`covers every key >= 25 times (numbers=${numbers}, seed=${seed})`, () => {
        const texts = assessmentTexts(createRng(seed), numbers);
        expect(texts).toHaveLength(10);
        const cov = coverage(texts);
        for (const code of assessmentKeys(numbers)) {
          expect(cov.keys.get(code) ?? 0, code).toBeGreaterThanOrEqual(ASSESSMENT_MIN_PER_KEY);
        }
        expect(cov.capitals).toBeGreaterThanOrEqual(ASSESSMENT_MIN_CAPITALS);
        for (const t of texts) {
          expect(t.length).toBeGreaterThan(200);
          expect(t.length).toBeLessThan(600);
          expect([...t].every(isTypeable)).toBe(true);
          expect(t).not.toMatch(/ {2}/);
        }
      });
    }
  }
  it('is deterministic for a seed', () => {
    expect(assessmentTexts(createRng(7))).toEqual(assessmentTexts(createRng(7)));
  });
});

describe('drills', () => {
  it('isolation drill for p uses ; and l (home-row neighbours)', () => {
    expect(isolationNeighbours('KeyP')).toEqual([';', 'l']);
    const d = isolationDrill(createRng(1), 'KeyP');
    expect(d).toMatch(/^[;pl ]+$/);
    expect(d).toContain('p');
    expect(d.length).toBeGreaterThan(300);
  });
  it('isolation drill for a home key uses other home keys', () => {
    expect(isolationNeighbours('KeyA')).toEqual(['d', 's']);
  });
  it('bigram drill repeats bigrams inside real words', () => {
    const d = bigramDrill(createRng(1), ['pl', 'qu']);
    const tokens = d.split(' ');
    expect(tokens.filter((t) => t === 'pl').length).toBeGreaterThan(0);
    expect(tokens.every((t) => t === 'pl' || t === 'qu' || WORDS.includes(t))).toBe(true);
    expect(tokens.filter((t) => t !== 'pl' && t !== 'qu').every((t) => t.includes('pl') || t.includes('qu'))).toBe(true);
  });
  it('word drill: roughly 60% of words contain weak keys', () => {
    const weak = new Map([['KeyP', 1]]);
    const words = wordDrill(createRng(3), weak, 2000).split(' ');
    const withP = words.filter((w) => w.includes('p')).length / words.length;
    const base = WORDS.filter((w) => w.includes('p')).length / WORDS.length;
    expect(withP).toBeGreaterThan(0.6 + 0.4 * base - 0.05);
    expect(withP).toBeLessThan(0.6 + 0.4 * base + 0.05);
  });
  it('wordWeakness sums weakness per character', () => {
    expect(wordWeakness('pop', new Map([['KeyP', 0.5]]))).toBe(1);
  });
  it('sentence test includes capitals and pinky punctuation', () => {
    const t = sentenceTest(createRng(5), new Map([['KeyP', 1]]), 12);
    expect(t).toMatch(/[A-Z]/);
    expect(t).toMatch(/[;'/\-?]/);
  });
  it('mini test words nearly all contain the targets', () => {
    const words = miniTest(createRng(2), ['KeyQ'], 100).split(' ');
    expect(words.filter((w) => w.includes('q')).length).toBeGreaterThan(80);
  });
});

describe('lessons', () => {
  const text = Array.from({ length: 30 }, () => 'pla').join(' ');
  const typed: Record<number, string> = {};
  for (let i = 0; i < text.length; i += 8) if (text[i] === 'p') typed[i] = ';';
  const a = analyze([simulate(text, { typed, lat: (c) => (c === 'p' ? 500 : 150) })]);

  it('isolation lesson targets the weakest key, then a mini test', () => {
    const l = buildLesson('isolation', createRng(1), a, []);
    expect(l?.map((s) => s.kind)).toEqual(['isolation', 'mini']);
    expect(l?.[0]?.targetKeys).toEqual(['KeyP']);
    expect(l?.[0]?.timeLimitMs).toBe(30_000);
    expect(l?.[0]?.stopOnError).toBe(true);
  });
  it('improving keys get a reduced share', () => {
    const w1 = effectiveWeakness(a, []).get('KeyP') ?? 0;
    const w2 = effectiveWeakness(a, [{ code: 'KeyP', improving: true, updatedAt: 0 }]).get('KeyP') ?? 0;
    expect(w2).toBeCloseTo(w1 / 2);
  });
  it('daily session: warm-up, 3 lessons with mini tests, general test', () => {
    const d = dailySession(createRng(1), a, []);
    expect(d[0]?.kind).toBe('warmup');
    expect(d[0]?.timeLimitMs).toBe(120_000);
    expect(d.filter((s) => s.kind === 'mini')).toHaveLength(3);
    expect(d[d.length - 1]).toMatchObject({ kind: 'test', timeLimitMs: 60_000 });
    for (const s of d) expect([...s.text].every((c) => keyForChar(c) !== undefined)).toBe(true);
  });
  it('returns null without scored keys', () => {
    expect(buildLesson('word', createRng(1), analyze([]), [])).toBeNull();
  });
});

describe('focusKeys', () => {
  it('keeps only keys at least 40% as weak as the weakest (max 5)', async () => {
    const { focusKeys } = await import('../src/engine/lessons');
    const m = new Map([['KeyP', 0.7], ['Semicolon', 0.6], ['KeyE', 0.08], ['KeyQ', 0.3], ['KeyI', 0.05]]);
    expect([...focusKeys(m).keys()]).toEqual(['KeyP', 'Semicolon', 'KeyQ']);
    expect(focusKeys(new Map()).size).toBe(0);
  });
  it('word drill words then mostly contain the focus keys', async () => {
    const { focusKeys } = await import('../src/engine/lessons');
    const weak = focusKeys(new Map([['KeyP', 0.7], ['KeyE', 0.08], ['KeyA', 0.08], ['KeyN', 0.08]]));
    const words = wordDrill(createRng(9), weak, 1000).split(' ');
    expect(words.filter((w) => w.includes('p')).length / words.length).toBeGreaterThan(0.6);
  });
});
