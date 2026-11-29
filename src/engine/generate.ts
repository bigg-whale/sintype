/**
 * Text generation (SPEC §4, §6): assessment set with guaranteed key coverage,
 * adaptive drills, warm-up and general tests. Deterministic given an Rng.
 */
import { type Finger, fingerForCode } from '../data/fingerMap';
import { baseCharOf, keyForChar } from '../data/layout';
import { CONTRACTIONS, CORE_WORDS, HYPHENATED, PANGRAMS, PROPER, SLASHED, WORDS } from '../data/words';
import { type Rng, pick, pickWeighted, shuffle } from './rng';

export const ASSESSMENT_TESTS = 10;
export const ASSESSMENT_MIN_PER_KEY = 25;
export const ASSESSMENT_MIN_CAPITALS = 25;
/** ~60 s at 50-60 WPM. */
export const ASSESSMENT_TEST_CHARS = 290;

const LETTER_CODES = 'abcdefghijklmnopqrstuvwxyz'.split('').map((c) => `Key${c.toUpperCase()}`);
const PUNCT_CODES = ['Comma', 'Period', 'Semicolon', 'Quote', 'Slash', 'Minus'];
const DIGIT_CODES = '0123456789'.split('').map((d) => `Digit${d}`);

export function assessmentKeys(numbers: boolean): string[] {
  return [...LETTER_CODES, ...PUNCT_CODES, 'Space', ...(numbers ? DIGIT_CODES : [])];
}

/** Count of each physical key across texts, plus capitals. */
export function coverage(texts: readonly string[]): { keys: Map<string, number>; capitals: number } {
  const keys = new Map<string, number>();
  let capitals = 0;
  for (const t of texts) {
    for (const ch of t) {
      const k = keyForChar(ch);
      if (!k) continue;
      keys.set(k.code, (keys.get(k.code) ?? 0) + 1);
      if (/[A-Z]/.test(ch)) capitals++;
    }
  }
  return { keys, capitals };
}

const capitalize = (w: string): string => (w ? (w[0] as string).toUpperCase() + w.slice(1) : w);

function randomNumber(rng: Rng): string {
  const forms = [
    () => String(Math.floor(rng() * 90) + 10),
    () => String(1900 + Math.floor(rng() * 130)),
    () => String(Math.floor(rng() * 9000) + 1000),
    () => String(Math.floor(rng() * 10)),
  ];
  return pick(rng, forms)();
}

export interface SentenceOptions {
  /** Probability of a comma after a word. */
  comma: number;
  semicolon: number;
  /** Probability that a word slot becomes a special token. */
  contraction: number;
  hyphen: number;
  slash: number;
  proper: number;
  number: number;
  question: number;
  minWords: number;
  maxWords: number;
}

export const DEFAULT_SENTENCE: SentenceOptions = {
  comma: 0.1,
  semicolon: 0.04,
  contraction: 0.06,
  hyphen: 0.04,
  slash: 0.03,
  proper: 0.06,
  number: 0,
  question: 0.15,
  minWords: 6,
  maxWords: 12,
};

export function makeSentence(rng: Rng, nextWord: () => string, o: SentenceOptions = DEFAULT_SENTENCE): string {
  const n = o.minWords + Math.floor(rng() * (o.maxWords - o.minWords + 1));
  const parts: string[] = [];
  for (let i = 0; i < n; i++) {
    const r = rng();
    let w: string;
    let acc = o.contraction;
    if (r < acc) w = pick(rng, CONTRACTIONS);
    else if (r < (acc += o.hyphen)) w = pick(rng, HYPHENATED);
    else if (r < (acc += o.slash)) w = pick(rng, SLASHED);
    else if (r < (acc += o.proper)) w = pick(rng, PROPER);
    else if (r < (acc += o.number)) w = randomNumber(rng);
    else w = nextWord();
    if (i === 0) w = capitalize(w);
    if (w === 'i' || w.startsWith("i'")) w = capitalize(w);
    if (i < n - 1) {
      const p = rng();
      if (p < o.comma) w += ',';
      else if (p < o.comma + o.semicolon) w += ';';
    }
    parts.push(w);
  }
  return parts.join(' ') + (rng() < o.question ? '?' : '.');
}

/**
 * Assessment set: 10 texts of ~290 chars from pangrams and real words, biased
 * toward under-covered keys, then topped up so every key in
 * assessmentKeys(numbers) appears >= 25 times and there are >= 25 capitals.
 */
export function assessmentTexts(rng: Rng, numbers = false, sentences?: readonly string[]): string[] {
  const targets = assessmentKeys(numbers);
  const counts = new Map<string, number>(targets.map((c) => [c, 0]));
  const totalNeeded = ASSESSMENT_MIN_PER_KEY * 1.6;
  const count = (s: string) => {
    for (const ch of s) {
      const k = keyForChar(ch);
      if (k && counts.has(k.code)) counts.set(k.code, (counts.get(k.code) as number) + 1);
    }
  };
  const deficit = (code: string) => Math.max(0, totalNeeded - (counts.get(code) ?? totalNeeded));
  const wordScore = (w: string) => {
    let s = 0.2;
    for (const ch of w) {
      const k = keyForChar(ch);
      if (k) s += deficit(k.code);
    }
    return s / Math.sqrt(w.length);
  };
  const nextWord = () => {
    const cands = Array.from({ length: 30 }, () => pick(rng, WORDS));
    return pickWeighted(rng, cands, cands.map(wordScore));
  };
  const opts: SentenceOptions = {
    ...DEFAULT_SENTENCE,
    comma: 0.12,
    semicolon: 0.07,
    contraction: 0.07,
    hyphen: 0.05,
    slash: 0.05,
    proper: 0.07,
    number: numbers ? 0.08 : 0,
  };

  const pangrams = shuffle(rng, PANGRAMS);
  const texts: string[] = [];
  for (let t = 0; t < ASSESSMENT_TESTS; t++) {
    const parts = [pangrams[t % pangrams.length] as string];
    if (sentences && sentences.length) parts.push(pick(rng, sentences));
    for (const x of parts) count(x + ' ');
    let len = parts.join(' ').length;
    while (len < ASSESSMENT_TEST_CHARS) {
      const s = makeSentence(rng, nextWord, opts);
      parts.push(s);
      count(s + ' ');
      len += s.length + 1;
    }
    texts.push(parts.join(' '));
  }

  // Top-up: append targeted tokens to the shortest texts until coverage holds.
  const cov = () => coverage(texts);
  let guard = 0;
  for (let c = cov(); guard++ < 200; c = cov()) {
    const missing = targets.filter((code) => (c.keys.get(code) ?? 0) < ASSESSMENT_MIN_PER_KEY);
    const capsShort = c.capitals < ASSESSMENT_MIN_CAPITALS;
    if (missing.length === 0 && !capsShort) break;
    const tokens: string[] = missing.slice(0, 4).map((code) => tokenFor(rng, code));
    if (capsShort || tokens.length === 0) tokens.push(pick(rng, PROPER));
    const shortest = texts.reduce((best, s, i) => (s.length < (texts[best] as string).length ? i : best), 0);
    texts[shortest] = `${texts[shortest]} ${capitalize(tokens.join(' '))}.`;
  }
  return texts;
}

/** A real token that contains the key `code`. */
function tokenFor(rng: Rng, code: string): string {
  switch (code) {
    case 'Comma':
      return `${pick(rng, WORDS)}, ${pick(rng, WORDS)}`;
    case 'Period':
      return `${pick(rng, WORDS)}. ${capitalize(pick(rng, WORDS))}`;
    case 'Semicolon':
      return `${pick(rng, WORDS)}; ${pick(rng, WORDS)}`;
    case 'Quote':
      return pick(rng, CONTRACTIONS);
    case 'Slash':
      return pick(rng, SLASHED);
    case 'Minus':
      return pick(rng, HYPHENATED);
    case 'Space':
      return pick(rng, WORDS);
    default: {
      if (code.startsWith('Digit')) return `${code.slice(5)}${Math.floor(rng() * 10)}`;
      const ch = baseCharOf(code);
      const ws = ch ? WORDS.filter((w) => w.includes(ch)) : [];
      return ws.length ? pick(rng, ws) : (ch ?? '');
    }
  }
}

// ---------------------------------------------------------------------------
// Adaptive drills (SPEC §6)

const HOME: Record<Finger, string> = {
  LP: 'KeyA', LR: 'KeyS', LM: 'KeyD', LI: 'KeyF', RI: 'KeyJ', RM: 'KeyK', RR: 'KeyL', RP: 'Semicolon', TH: 'Space',
};
const INWARD: Record<Finger, Finger> = {
  LP: 'LR', LR: 'LM', LM: 'LI', LI: 'LM', RI: 'RM', RM: 'RI', RR: 'RM', RP: 'RR', TH: 'TH',
};

/** Home-row neighbours used in an isolation drill for `code` (unshifted chars). */
export function isolationNeighbours(code: string): string[] {
  const f = fingerForCode(code);
  if (!f || f === 'TH') return ['f', 'j'];
  const own = HOME[f];
  const adj = HOME[INWARD[f]];
  const chars = [own !== code ? own : HOME[INWARD[INWARD[f]]], adj]
    .map((c) => baseCharOf(c))
    .filter((c): c is string => !!c && c !== ' ');
  return [...new Set(chars)];
}

export function isolationDrill(rng: Rng, code: string, length = 420): string {
  const t = baseCharOf(code);
  if (!t || t === ' ') throw new Error(`no isolation drill for ${code}`);
  const [a, b] = isolationNeighbours(code) as [string, string | undefined];
  const n2 = b ?? a;
  const patterns = [
    [t, a, t], [a, t, a], [t, t, a], [a, t, t], [t, a, t, a], [n2, t, n2], [t, n2, t],
    [a, n2, t], [t, a, n2, t], [a, t, n2, t],
  ];
  const out: string[] = [];
  let len = 0;
  while (len < length) {
    const tok = pick(rng, patterns).join('');
    out.push(tok);
    len += tok.length + 1;
  }
  return out.join(' ');
}

export function wordsContaining(fragment: string, maxLen = 7): string[] {
  return WORDS.filter((w) => w.length <= maxLen && w.includes(fragment));
}

export function bigramDrill(rng: Rng, bigrams: readonly string[], length = 320): string {
  if (bigrams.length === 0) throw new Error('bigramDrill: no bigrams');
  const out: string[] = [];
  let len = 0;
  let i = 0;
  while (len < length) {
    const bg = bigrams[i++ % bigrams.length] as string;
    const ws = wordsContaining(bg);
    const block = [bg, bg, bg];
    for (let j = 0; j < 5; j++) block.push(ws.length ? pick(rng, ws) : bg);
    out.push(...block);
    len += block.join(' ').length + 1;
  }
  return out.join(' ');
}

/** Weak-key weight of a word: sum of weakness over its characters' keys. */
export function wordWeakness(word: string, weak: ReadonlyMap<string, number>): number {
  let s = 0;
  for (const ch of word) {
    const k = keyForChar(ch);
    if (k) s += weak.get(k.code) ?? 0;
  }
  return s;
}

/**
 * Word picker: with probability `weakShare` samples a word containing weak keys
 * (weighted by wordWeakness), otherwise a uniform common word.
 */
export function weightedWordPicker(rng: Rng, weak: ReadonlyMap<string, number>, weakShare = 0.6): () => string {
  const pool = WORDS.filter((w) => wordWeakness(w, weak) > 0);
  const weights = pool.map((w) => wordWeakness(w, weak));
  return () => (pool.length > 0 && rng() < weakShare ? pickWeighted(rng, pool, weights) : pick(rng, WORDS));
}

export function wordDrill(rng: Rng, weak: ReadonlyMap<string, number>, words = 45): string {
  const next = weightedWordPicker(rng, weak);
  return Array.from({ length: words }, next).join(' ');
}

/** Weak-key density of a sentence (sum of key weakness per character). */
export function sentenceWeakness(sentence: string, weak: ReadonlyMap<string, number>): number {
  return sentence.length ? wordWeakness(sentence, weak) / sentence.length : 0;
}

/**
 * Picks real sentences: with probability `weakShare` weighted by weak-key
 * density (squared, to favour sentences dense in weak keys), otherwise uniform.
 * Stops when `count` sentences or `minChars` characters are reached.
 */
export function pickSentences(
  rng: Rng,
  corpus: readonly string[],
  weak: ReadonlyMap<string, number>,
  opts: { count?: number; minChars?: number; weakShare?: number },
): string[] {
  const weakShare = weak.size ? (opts.weakShare ?? 0.6) : 0;
  const weights = weakShare > 0 ? corpus.map((x) => sentenceWeakness(x, weak) ** 2) : [];
  const hasWeight = weights.some((x) => x > 0);
  const out: string[] = [];
  let len = 0;
  let tries = 0;
  while ((opts.count === undefined || out.length < opts.count) && (opts.minChars === undefined || len < opts.minChars)) {
    if (++tries > 20 * corpus.length + 100) break; // corpus smaller than requested
    const x = hasWeight && rng() < weakShare ? pickWeighted(rng, corpus, weights) : pick(rng, corpus);
    if (out.includes(x)) continue;
    out.push(x);
    len += x.length + 1;
    if (opts.count === undefined && opts.minChars === undefined) break;
  }
  return out;
}

/**
 * Sentence test. With a real-sentence corpus: 4 real sentences, ~60% chosen for
 * weak-key density. Without one: generated sentences with capitals and pinky punctuation.
 */
export function sentenceTest(rng: Rng, weak: ReadonlyMap<string, number>, sentences = 4, corpus?: readonly string[]): string {
  if (corpus && corpus.length) return pickSentences(rng, corpus, weak, { count: sentences }).join(' ');
  const next = weightedWordPicker(rng, weak);
  const opts: SentenceOptions = {
    ...DEFAULT_SENTENCE,
    comma: 0.12,
    semicolon: 0.1,
    contraction: 0.1,
    hyphen: 0.07,
    slash: 0.06,
    proper: 0.12,
    question: 0.3,
  };
  return Array.from({ length: sentences }, () => makeSentence(rng, next, opts)).join(' ');
}

/** Mini test: short words that all contain at least one target key. */
export function miniTest(rng: Rng, targetKeys: readonly string[], words = 16): string {
  const weak = new Map(targetKeys.map((c) => [c, 1]));
  const next = weightedWordPicker(rng, weak, 0.9);
  return Array.from({ length: words }, next).join(' ');
}

const COMMON = CORE_WORDS.slice(0, 300);

export function warmupText(rng: Rng, chars = 1400): string {
  const out: string[] = [];
  let len = 0;
  while (len < chars) {
    const w = pick(rng, COMMON);
    out.push(w);
    len += w.length + 1;
  }
  return out.join(' ');
}

export function generalTest(rng: Rng, chars = 520, numbers = false, corpus?: readonly string[]): string {
  if (corpus && corpus.length) return pickSentences(rng, corpus, new Map(), { minChars: chars }).join(' ');
  const parts: string[] = [];
  let len = 0;
  const next = () => pick(rng, WORDS);
  while (len < chars) {
    const s = makeSentence(rng, next, { ...DEFAULT_SENTENCE, number: numbers ? 0.05 : 0 });
    parts.push(s);
    len += s.length + 1;
  }
  return parts.join(' ');
}
