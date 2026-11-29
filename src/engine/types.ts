/** Core record types shared by engine, storage and UI. See docs/DATA.md. */

export type ShiftUsed = 'ShiftLeft' | 'ShiftRight' | null;

export interface Keystroke {
  /** Index in the test text this keystroke was aimed at. */
  pos: number;
  expected: string;
  typed: string;
  /** KeyboardEvent.code of the physical key pressed. */
  code: string;
  /** performance.now() at keydown. */
  t: number;
  /** True only on the first attempt at `pos` and only when typed === expected. */
  correct: boolean;
  /** True when this is the first keystroke aimed at `pos`. Stats use first attempts only. */
  first: boolean;
  /** ms since the previous keystroke; null for the first keystroke of a test or pauses > 2000 ms. */
  latency: number | null;
  /** Expected char at pos-1 (bigram context); null at pos 0. */
  prevChar: string | null;
  shift: ShiftUsed;
  capsLock: boolean;
}

export type SessionKind =
  | 'test'
  | 'assessment'
  | 'warmup'
  | 'isolation'
  | 'bigram'
  | 'word'
  | 'sentence'
  | 'mini';

export interface SessionRecord {
  /** Stable unique id (used for import de-duplication). */
  uid: string;
  kind: SessionKind;
  label: string;
  /** Date.now() at session start. */
  startedAt: number;
  durationMs: number;
  text: string;
  /** Number of characters of `text` reached. */
  typedLength: number;
  keystrokes: Keystroke[];
  wpm: number;
  rawWpm: number;
  accuracy: number;
  backspaces: number;
  /** Key codes a drill targeted (drills and mini tests only). */
  targetKeys?: string[];
  /** Groups the sessions of one assessment / daily run. */
  groupId?: string;
}

export interface KeyState {
  code: string;
  improving: boolean;
  updatedAt: number;
}
