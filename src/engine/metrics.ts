/**
 * Session-level metrics. WPM definitions (PLAN open question 3):
 *  net WPM = characters whose first attempt was correct / 5 / minutes
 *  raw WPM = all printable keystrokes / 5 / minutes
 *  accuracy = first-attempt-correct / first attempts
 */
import type { Keystroke } from './types';

export interface Metrics {
  wpm: number;
  rawWpm: number;
  accuracy: number;
}

export function computeMetrics(keystrokes: readonly Keystroke[], elapsedMs: number): Metrics {
  const minutes = elapsedMs / 60000;
  let firsts = 0;
  let correct = 0;
  for (const k of keystrokes) {
    if (!k.first) continue;
    firsts++;
    if (k.correct) correct++;
  }
  const accuracy = firsts === 0 ? 1 : correct / firsts;
  if (minutes <= 0) return { wpm: 0, rawWpm: 0, accuracy };
  return {
    wpm: correct / 5 / minutes,
    rawWpm: keystrokes.length / 5 / minutes,
    accuracy,
  };
}

export function median(values: readonly number[]): number | null {
  if (values.length === 0) return null;
  const s = [...values].sort((a, b) => a - b);
  const mid = s.length >> 1;
  return s.length % 2 ? (s[mid] as number) : ((s[mid - 1] as number) + (s[mid] as number)) / 2;
}

/** Weighted median: smallest value whose cumulative weight reaches half the total. */
export function weightedMedian(samples: readonly { v: number; w: number }[]): number | null {
  if (samples.length === 0) return null;
  const s = [...samples].sort((a, b) => a.v - b.v);
  const total = s.reduce((acc, x) => acc + x.w, 0);
  if (total <= 0) return null;
  let cum = 0;
  for (const x of s) {
    cum += x.w;
    if (cum >= total / 2) return x.v;
  }
  return (s[s.length - 1] as { v: number }).v;
}
