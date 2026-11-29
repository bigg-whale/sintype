/**
 * Keystroke capture state machine (SPEC §1). Pure: takes key events, produces
 * Keystroke records and cursor state. The UI feeds it KeyboardEvent fields.
 */
import type { Keystroke, ShiftUsed } from './types';

export const PAUSE_MS = 2000;

export interface KeyInput {
  key: string;
  code: string;
  t: number;
  shift: ShiftUsed;
  capsLock: boolean;
}

export type CaptureResult = 'ignored' | 'typed' | 'error-blocked' | 'backspace' | 'done';

export class Capture {
  readonly text: string;
  stopOnError: boolean;
  pos = 0;
  readonly keystrokes: Keystroke[] = [];
  /** Per-position state: undefined untyped, true correct, false wrong (as currently displayed). */
  readonly marks: (boolean | undefined)[];
  /** Positions that have received at least one keystroke. */
  private readonly attempted = new Set<number>();
  /** Positions whose first attempt was wrong (permanent error). */
  readonly firstErrors = new Set<number>();
  backspaces = 0;
  startT: number | null = null;
  endT: number | null = null;
  private lastT: number | null = null;

  constructor(text: string, stopOnError = false) {
    this.text = text;
    this.stopOnError = stopOnError;
    this.marks = new Array<boolean | undefined>(text.length).fill(undefined);
  }

  get done(): boolean {
    return this.pos >= this.text.length;
  }

  get started(): boolean {
    return this.startT !== null;
  }

  private latency(t: number): number | null {
    const prev = this.lastT;
    this.lastT = t;
    if (prev === null) return null;
    const d = t - prev;
    return d > PAUSE_MS ? null : d;
  }

  handle(ev: KeyInput): CaptureResult {
    if (this.done) return 'ignored';
    if (ev.key === 'Backspace') {
      if (!this.started) return 'ignored';
      this.latency(ev.t);
      this.backspaces++;
      if (!this.stopOnError) {
        if (this.marks[this.pos] === false) {
          // Clear a blocked wrong final character without moving back.
          this.marks[this.pos] = undefined;
        } else if (this.pos > 0) {
          this.pos--;
          this.marks[this.pos] = undefined;
        }
      }
      return 'backspace';
    }
    if (ev.key.length !== 1) return 'ignored';
    if (this.startT === null) this.startT = ev.t;

    const pos = this.pos;
    const expected = this.text[pos] as string;
    const first = !this.attempted.has(pos);
    this.attempted.add(pos);
    const ok = ev.key === expected;
    if (first && !ok) this.firstErrors.add(pos);
    this.keystrokes.push({
      pos,
      expected,
      typed: ev.key,
      code: ev.code,
      t: ev.t,
      correct: first && ok,
      first,
      latency: this.latency(ev.t),
      prevChar: pos > 0 ? (this.text[pos - 1] as string) : null,
      shift: ev.shift,
      capsLock: ev.capsLock,
    });

    // A wrong final character never ends the test: it must be fixed first.
    if (!ok && (this.stopOnError || pos === this.text.length - 1)) {
      this.marks[pos] = false;
      return 'error-blocked';
    }
    this.marks[pos] = ok;
    this.pos++;
    if (this.done) {
      this.endT = ev.t;
      return 'done';
    }
    return 'typed';
  }

  /** Ctrl+Backspace: move back to the start of the current word (non-stop mode only). */
  deleteWord(t: number): boolean {
    if (!this.started || this.done) return false;
    this.latency(t);
    this.backspaces++;
    if (this.stopOnError) return true;
    while (this.pos > 0 && this.text[this.pos - 1] === ' ') {
      this.pos--;
      this.marks[this.pos] = undefined;
    }
    while (this.pos > 0 && this.text[this.pos - 1] !== ' ') {
      this.pos--;
      this.marks[this.pos] = undefined;
    }
    return true;
  }

  /** Force-finish (time limit). */
  finish(t: number): void {
    if (this.endT === null) this.endT = t;
  }

  elapsedMs(now: number): number {
    if (this.startT === null) return 0;
    return (this.endT ?? now) - this.startT;
  }
}
