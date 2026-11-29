import { Capture, type KeyInput } from '../src/engine/capture';
import { keyForChar } from '../src/data/layout';
import type { SessionRecord, ShiftUsed } from '../src/engine/types';

let uidN = 0;

/**
 * Simulates typing `text`. `typed` overrides what is typed at a position
 * (first attempt); `lat` gives the latency for each keystroke (default 200).
 */
export function simulate(
  text: string,
  opts: { typed?: Record<number, string>; lat?: (ch: string, i: number) => number; shift?: ShiftUsed; startedAt?: number; fix?: boolean } = {},
): SessionRecord {
  const cap = new Capture(text, false);
  let t = 1000;
  const press = (key: string, code: string, ch: string, i: number) => {
    t += opts.lat ? opts.lat(ch, i) : 200;
    const ev: KeyInput = { key, code, t, shift: /[A-Z:"?_+]/.test(key) ? (opts.shift ?? 'ShiftLeft') : null, capsLock: false };
    cap.handle(ev);
  };
  for (let i = 0; i < text.length; i++) {
    const ch = text[i] as string;
    const wrong = opts.typed?.[i];
    if (wrong !== undefined) {
      press(wrong, keyForChar(wrong)?.code ?? 'Unknown', ch, i);
      if (opts.fix !== false) {
        press('Backspace', 'Backspace', ch, i);
        press(ch, keyForChar(ch)?.code ?? 'Unknown', ch, i);
      }
    } else {
      press(ch, keyForChar(ch)?.code ?? 'Unknown', ch, i);
    }
  }
  return {
    uid: `u${uidN++}`,
    kind: 'test',
    label: 'sim',
    startedAt: opts.startedAt ?? uidN,
    durationMs: t - 1000,
    text,
    typedLength: cap.pos,
    keystrokes: cap.keystrokes,
    wpm: 0,
    rawWpm: 0,
    accuracy: 0,
    backspaces: cap.backspaces,
  };
}
