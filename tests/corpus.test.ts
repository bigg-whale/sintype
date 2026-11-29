import { describe, expect, it } from 'vitest';
import SENTENCES from '../src/data/sentences.json';
import { WORDS, CORE_WORDS } from '../src/data/words';
import { isTypeable } from '../src/data/layout';
import { generalTest, pickSentences, sentenceTest, sentenceWeakness, assessmentTexts, coverage, assessmentKeys, ASSESSMENT_MIN_PER_KEY } from '../src/engine/generate';
import { createRng } from '../src/engine/rng';

const corpus = SENTENCES as string[];

describe('corpus', () => {
  it('has thousands of unique, fully typeable sentences', () => {
    expect(corpus.length).toBeGreaterThan(8000);
    expect(new Set(corpus).size).toBe(corpus.length);
    for (const s of corpus) {
      expect([...s].every(isTypeable), s).toBe(true);
      expect(s.length).toBeGreaterThanOrEqual(45);
      expect(s.length).toBeLessThanOrEqual(170);
      expect(s).toMatch(/^["']?[A-Z]/);
      expect(s).not.toMatch(/ {2}/);
    }
  });
  it('word list is ~10k unique lowercase words with the core list first', () => {
    expect(WORDS.length).toBeGreaterThan(9000);
    expect(new Set(WORDS).size).toBe(WORDS.length);
    expect(WORDS.every((w) => /^[a-z]+$/.test(w))).toBe(true);
    expect(WORDS.slice(0, CORE_WORDS.length)).toEqual(CORE_WORDS);
  });
});

describe('real-sentence generation', () => {
  it('pickSentences favours weak-key-dense sentences', () => {
    const weak = new Map([['KeyP', 1], ['Semicolon', 1]]);
    const picked = pickSentences(createRng(1), corpus, weak, { count: 300, weakShare: 1 });
    const avg = (xs: string[]) => xs.reduce((a, s) => a + sentenceWeakness(s, weak), 0) / xs.length;
    expect(avg(picked)).toBeGreaterThan(avg(corpus) * 1.5);
    expect(new Set(picked).size).toBe(picked.length);
  });
  it('terminates when the corpus is smaller than requested', () => {
    expect(pickSentences(createRng(1), ['A b c.', 'D e f.'], new Map(), { count: 5 })).toHaveLength(2);
  });
  it('general test uses real sentences and reaches the length', () => {
    const t = generalTest(createRng(2), 600, false, corpus);
    expect(t.length).toBeGreaterThanOrEqual(600);
    expect(corpus.some((s) => t.startsWith(s))).toBe(true);
  });
  it('sentence test returns 4 corpus sentences', () => {
    const t = sentenceTest(createRng(3), new Map([['KeyQ', 1]]), 4, corpus);
    expect(corpus.filter((s) => t.includes(s)).length).toBeGreaterThanOrEqual(4);
  });
  it('assessment with real sentences still covers every key', () => {
    const texts = assessmentTexts(createRng(5), false, corpus);
    const cov = coverage(texts);
    for (const code of assessmentKeys(false)) expect(cov.keys.get(code) ?? 0, code).toBeGreaterThanOrEqual(ASSESSMENT_MIN_PER_KEY);
    expect(texts.every((t) => [...t].every(isTypeable))).toBe(true);
  });
});
