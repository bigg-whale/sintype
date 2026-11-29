/**
 * Statistics engine (SPEC §4, §5). Pure functions over stored sessions.
 * Only first-attempt keystrokes are counted (a Backspace fix stays an error).
 * See docs/adr/0003-weakness-normalisation.md for the scoring constants.
 */
import { FINGERS, type Finger, fingerForCode, isSameHandShift } from '../data/fingerMap';
import { keyForChar, keyLabel } from '../data/layout';
import { weightedMedian } from './metrics';
import type { SessionRecord } from './types';

export const HALF_LIFE_SESSIONS = 5;
export const MIN_KEY_SAMPLES = 20;
export const MIN_BIGRAM_SAMPLES = 15;
/** Error rate mapped to normalized 1.0 (anything above is clamped). */
export const ERR_CAP = 0.1;
/** Slowness ratio mapped to normalized 0 and 1. */
export const SLOW_FLOOR = 0.8;
export const SLOW_CAP = 1.8;

export type Confidence = 'none' | 'low' | 'medium' | 'high';

export function confidenceFor(n: number): Confidence {
  if (n < MIN_KEY_SAMPLES) return 'none';
  if (n < 50) return 'low';
  if (n < 120) return 'medium';
  return 'high';
}

const clamp01 = (x: number): number => (x < 0 ? 0 : x > 1 ? 1 : x);

export function normalizeError(errorRate: number): number {
  return clamp01(errorRate / ERR_CAP);
}

export function normalizeSlowness(slowness: number): number {
  return clamp01((slowness - SLOW_FLOOR) / (SLOW_CAP - SLOW_FLOOR));
}

export function weaknessScore(errorRate: number, slowness: number): number {
  return 0.6 * normalizeError(errorRate) + 0.4 * normalizeSlowness(slowness);
}

export interface ItemScore {
  id: string;
  label: string;
  /** Raw (unweighted) first-attempt count. */
  attempts: number;
  errors: number;
  /** Exponentially weighted error rate. */
  errorRate: number;
  medianLatency: number | null;
  slowness: number | null;
  /** null when attempts below the minimum ("not enough data"). */
  weakness: number | null;
  confidence: Confidence;
}

export interface KeyScore extends ItemScore {
  finger: Finger | undefined;
}

export interface FingerStat {
  finger: Finger;
  attempts: number;
  accuracy: number | null;
  medianLatency: number | null;
}

export interface Confusion {
  expected: string;
  typed: string;
  count: number;
}

export interface Analysis {
  sessionsUsed: number;
  overallMedian: number | null;
  keys: KeyScore[];
  bigrams: ItemScore[];
  confusions: Confusion[];
  fingers: FingerStat[];
  sameHandShift: number;
  shiftedChars: number;
  capsLockCapitals: number;
}

/** Weight for each session, oldest first: 0.5^(age / half-life), newest = 1. */
export function sessionWeights(count: number, halfLife = HALF_LIFE_SESSIONS): number[] {
  return Array.from({ length: count }, (_, i) => Math.pow(0.5, (count - 1 - i) / halfLife));
}

interface Acc {
  n: number;
  errs: number;
  w: number;
  wErr: number;
  lat: { v: number; w: number }[];
}
const newAcc = (): Acc => ({ n: 0, errs: 0, w: 0, wErr: 0, lat: [] });

function add(acc: Acc, ok: boolean, latency: number | null, w: number): void {
  acc.n++;
  acc.w += w;
  if (!ok) {
    acc.errs++;
    acc.wErr += w;
  } else if (latency !== null) {
    acc.lat.push({ v: latency, w });
  }
}

function score(id: string, label: string, acc: Acc, overall: number | null, min: number): ItemScore {
  const errorRate = acc.w > 0 ? acc.wErr / acc.w : 0;
  const med = weightedMedian(acc.lat);
  const slowness = med !== null && overall ? med / overall : null;
  const enough = acc.n >= min;
  return {
    id,
    label,
    attempts: acc.n,
    errors: acc.errs,
    errorRate,
    medianLatency: med,
    slowness,
    weakness: enough ? weaknessScore(errorRate, slowness ?? 1) : null,
    confidence: confidenceFor(acc.n),
  };
}

const sortByWeakness = <T extends ItemScore>(a: T, b: T): number =>
  (b.weakness ?? -1) - (a.weakness ?? -1) || b.attempts - a.attempts;

export function analyze(sessionsIn: readonly SessionRecord[]): Analysis {
  const sessions = [...sessionsIn].sort((a, b) => a.startedAt - b.startedAt);
  const weights = sessionWeights(sessions.length);
  const keyAcc = new Map<string, Acc>();
  const bigramAcc = new Map<string, Acc>();
  const fingerAcc = new Map<Finger, Acc>();
  const allLat: { v: number; w: number }[] = [];
  const conf = new Map<string, Confusion>();
  let sameHandShift = 0;
  let shiftedChars = 0;
  let capsLockCapitals = 0;

  sessions.forEach((s, si) => {
    const w = weights[si] as number;
    for (const k of s.keystrokes) {
      if (!k.first) continue;
      const ck = keyForChar(k.expected);
      if (!ck) continue;
      const ok = k.correct;
      let a = keyAcc.get(ck.code);
      if (!a) keyAcc.set(ck.code, (a = newAcc()));
      add(a, ok, k.latency, w);
      if (ok && k.latency !== null) allLat.push({ v: k.latency, w });

      const finger = fingerForCode(ck.code);
      if (finger) {
        let fa = fingerAcc.get(finger);
        if (!fa) fingerAcc.set(finger, (fa = newAcc()));
        add(fa, ok, k.latency, w);
        if (ck.shift) {
          if (k.shift) {
            shiftedChars++;
            if (isSameHandShift(finger, k.shift)) sameHandShift++;
          } else if (k.capsLock && /[A-Z]/.test(k.expected)) {
            shiftedChars++;
            capsLockCapitals++;
          }
        }
      }

      if (!ok) {
        const id = `${k.expected}\u0000${k.typed}`;
        const c = conf.get(id);
        if (c) c.count++;
        else conf.set(id, { expected: k.expected, typed: k.typed, count: 1 });
      }

      if (k.prevChar !== null && k.prevChar !== ' ' && k.expected !== ' ') {
        const bg = (k.prevChar + k.expected).toLowerCase();
        let ba = bigramAcc.get(bg);
        if (!ba) bigramAcc.set(bg, (ba = newAcc()));
        add(ba, ok, k.latency, w);
      }
    }
  });

  const overallMedian = weightedMedian(allLat);
  const keys: KeyScore[] = [...keyAcc].map(([code, acc]) => ({
    ...score(code, keyLabel(code), acc, overallMedian, MIN_KEY_SAMPLES),
    finger: fingerForCode(code),
  }));
  keys.sort(sortByWeakness);
  const bigrams = [...bigramAcc]
    .map(([bg, acc]) => score(bg, bg, acc, overallMedian, MIN_BIGRAM_SAMPLES))
    .filter((b) => b.weakness !== null)
    .sort(sortByWeakness);
  const fingers: FingerStat[] = FINGERS.map((f) => {
    const a = fingerAcc.get(f);
    return {
      finger: f,
      attempts: a?.n ?? 0,
      accuracy: a && a.n > 0 ? 1 - a.errs / a.n : null,
      medianLatency: a ? weightedMedian(a.lat) : null,
    };
  });
  const confusions = [...conf.values()].sort((a, b) => b.count - a.count);
  return {
    sessionsUsed: sessions.length,
    overallMedian,
    keys,
    bigrams,
    confusions,
    fingers,
    sameHandShift,
    shiftedChars,
    capsLockCapitals,
  };
}

/** Scored keys only, weakest first. */
export function weakestKeys(a: Analysis, n: number, exclude: readonly string[] = []): KeyScore[] {
  return a.keys.filter((k) => k.weakness !== null && !exclude.includes(k.id)).slice(0, n);
}

/** Confusions where the expected character maps to `code`. */
export function confusionsForKey(a: Analysis, code: string): Confusion[] {
  return a.confusions.filter((c) => keyForChar(c.expected)?.code === code);
}

/**
 * Weakness of `codes` after each session (cumulative, EW-weighted), for
 * progress charts. Samples at most `maxPoints` evenly spaced session indices.
 */
export function weaknessTimeline(
  sessionsIn: readonly SessionRecord[],
  codes: readonly string[],
  maxPoints = 40,
): { t: number; values: Record<string, number | null> }[] {
  const sessions = [...sessionsIn].sort((a, b) => a.startedAt - b.startedAt);
  const n = sessions.length;
  if (n === 0) return [];
  const step = Math.max(1, Math.ceil(n / maxPoints));
  const out: { t: number; values: Record<string, number | null> }[] = [];
  for (let i = step - 1; i < n; i += step) out.push(point(i));
  if ((n - 1) % step !== step - 1) out.push(point(n - 1));
  return out;

  function point(i: number) {
    const a = analyze(sessions.slice(0, i + 1));
    const values: Record<string, number | null> = {};
    for (const c of codes) values[c] = a.keys.find((k) => k.id === c)?.weakness ?? null;
    return { t: (sessions[i] as SessionRecord).startedAt, values };
  }
}

/**
 * Mini-test rule (SPEC §6): a target key is "improving" when its accuracy is
 * >= 96% and its median latency is no slower than the overall median.
 * Keys with fewer than 3 first attempts return undefined (no decision).
 */
export function evaluateMini(
  session: SessionRecord,
  targetKeys: readonly string[],
  overallMedian: number | null,
): Map<string, boolean | undefined> {
  const res = new Map<string, boolean | undefined>();
  for (const code of targetKeys) {
    const acc = newAcc();
    for (const k of session.keystrokes) {
      if (!k.first || keyForChar(k.expected)?.code !== code) continue;
      add(acc, k.correct, k.latency, 1);
    }
    if (acc.n < 3) {
      res.set(code, undefined);
      continue;
    }
    const accuracy = 1 - acc.errs / acc.n;
    const med = weightedMedian(acc.lat);
    const fastEnough = overallMedian === null || med === null || med <= overallMedian;
    res.set(code, accuracy >= 0.96 && fastEnough);
  }
  return res;
}
