/**
 * Lesson planning (SPEC §6): turns an Analysis plus key states into concrete
 * drills, each followed by a mini test; and the Daily session sequence.
 */
import { keyLabel } from '../data/layout';
import {
  bigramDrill,
  generalTest,
  isolationDrill,
  miniTest,
  sentenceTest,
  warmupText,
  wordDrill,
} from './generate';
import type { Rng } from './rng';
import type { Analysis } from './stats';
import type { KeyState, SessionKind } from './types';

/** Share multiplier for keys marked "improving". */
export const IMPROVING_FACTOR = 0.5;

export interface Step {
  kind: SessionKind;
  label: string;
  text: string;
  /** Ends the step after this many ms even if text remains. */
  timeLimitMs?: number;
  targetKeys?: string[];
  stopOnError: boolean;
}

/** Effective weakness per key code (scored keys only, Space excluded, improving keys damped). */
export function effectiveWeakness(a: Analysis, states: readonly KeyState[]): Map<string, number> {
  const improving = new Set(states.filter((s) => s.improving).map((s) => s.code));
  const m = new Map<string, number>();
  for (const k of a.keys) {
    if (k.weakness === null || k.id === 'Space') continue;
    m.set(k.id, k.weakness * (improving.has(k.id) ? IMPROVING_FACTOR : 1));
  }
  return m;
}

export function topWeak(weak: ReadonlyMap<string, number>, n: number): string[] {
  return [...weak].sort((a, b) => b[1] - a[1]).slice(0, n).map(([c]) => c);
}

/** A key is a drill focus when its weakness is at least this share of the weakest key's. */
export const FOCUS_SHARE = 0.4;
export const MAX_FOCUS = 5;

/**
 * Keys actually worth drilling: the weakest keys whose weakness is at least
 * FOCUS_SHARE of the maximum (max MAX_FOCUS). Without this, every scored key
 * (even barely weak ones like "e") adds weight and drowns out the real weak keys.
 */
export function focusKeys(weak: ReadonlyMap<string, number>): Map<string, number> {
  const sorted = [...weak].filter(([, w]) => w > 0).sort((a, b) => b[1] - a[1]);
  const max = sorted[0]?.[1] ?? 0;
  return new Map(sorted.filter(([, w]) => w >= max * FOCUS_SHARE).slice(0, MAX_FOCUS));
}

export type LessonType = 'isolation' | 'bigram' | 'word' | 'sentence';

/** A lesson = drill + mini test on the same target keys. Returns null if not enough data. */
export function buildLesson(
  type: LessonType,
  rng: Rng,
  a: Analysis,
  states: readonly KeyState[],
  corpus?: readonly string[],
): Step[] | null {
  const weak = focusKeys(effectiveWeakness(a, states));
  const top = topWeak(weak, 3);
  if (top.length === 0) return null;
  let drill: Step;
  let targets = top;
  switch (type) {
    case 'isolation': {
      const code = top[0] as string;
      targets = [code];
      drill = {
        kind: 'isolation',
        label: `Isolation: ${keyLabel(code)}`,
        text: isolationDrill(rng, code),
        timeLimitMs: 30_000,
        targetKeys: targets,
        stopOnError: true,
      };
      break;
    }
    case 'bigram': {
      const bgs = a.bigrams.filter((b) => /^[a-z]{2}$/.test(b.id)).slice(0, 3).map((b) => b.id);
      if (bgs.length === 0) return buildLesson('word', rng, a, states, corpus);
      drill = {
        kind: 'bigram',
        label: `Bigrams: ${bgs.join(' ')}`,
        text: bigramDrill(rng, bgs),
        targetKeys: targets,
        stopOnError: true,
      };
      break;
    }
    case 'word':
      drill = {
        kind: 'word',
        label: `Words: ${top.map(keyLabel).join(' ')}`,
        text: wordDrill(rng, weak),
        targetKeys: targets,
        stopOnError: true,
      };
      break;
    case 'sentence':
      drill = {
        kind: 'sentence',
        label: corpus?.length ? `Real sentences: ${top.map(keyLabel).join(' ')}` : 'Sentences: capitals + pinky punctuation',
        text: sentenceTest(rng, weak, 4, corpus),
        targetKeys: targets,
        stopOnError: false,
      };
      break;
  }
  const mini: Step = {
    kind: 'mini',
    label: `Mini test: ${targets.map(keyLabel).join(' ')}`,
    text: miniTest(rng, targets),
    targetKeys: targets,
    stopOnError: false,
  };
  return [drill, mini];
}

/** Daily session: 2 min warm-up, 3 adaptive lessons, 1 general 60 s test (SPEC §6). */
export function dailySession(rng: Rng, a: Analysis, states: readonly KeyState[], numbers = false, corpus?: readonly string[]): Step[] {
  const steps: Step[] = [
    { kind: 'warmup', label: 'Warm-up (2 min)', text: warmupText(rng), timeLimitMs: 120_000, stopOnError: false },
  ];
  for (const type of ['isolation', 'bigram', 'sentence'] as const) {
    const l = buildLesson(type, rng, a, states, corpus);
    if (l) steps.push(...l);
  }
  steps.push({
    kind: 'test',
    label: 'General test (60 s)',
    text: generalTest(rng, 600, numbers, corpus),
    timeLimitMs: 60_000,
    stopOnError: false,
  });
  return steps;
}

/**
 * "Practice my weak keys": word drill + real-sentence drill on the current
 * weakest keys, then one mini test. Null without scored keys.
 */
export function weakKeyPractice(rng: Rng, a: Analysis, states: readonly KeyState[], corpus?: readonly string[]): Step[] | null {
  const word = buildLesson('word', rng, a, states, corpus);
  const sentence = buildLesson('sentence', rng, a, states, corpus);
  if (!word || !sentence) return null;
  return [word[0] as Step, sentence[0] as Step, sentence[1] as Step];
}
