/**
 * US ANSI QWERTY physical layout: rendering rows and the character → key map.
 */

export interface KeyDef {
  code: string;
  /** Character produced without Shift (or a label for non-character keys). */
  base: string;
  /** Character produced with Shift; undefined for non-character keys. */
  shifted?: string;
  /** Width in key units (1 = standard key). */
  width: number;
  /** True when the key produces a character. */
  printable: boolean;
}

function k(code: string, base: string, shifted: string | undefined, width = 1, printable = true): KeyDef {
  return shifted === undefined ? { code, base, width, printable } : { code, base, shifted, width, printable };
}
function mod(code: string, label: string, width: number): KeyDef {
  return { code, base: label, width, printable: false };
}

const letter = (ch: string): KeyDef => k(`Key${ch.toUpperCase()}`, ch, ch.toUpperCase());

export const ROWS: readonly (readonly KeyDef[])[] = [
  [
    k('Backquote', '`', '~'), k('Digit1', '1', '!'), k('Digit2', '2', '@'), k('Digit3', '3', '#'),
    k('Digit4', '4', '$'), k('Digit5', '5', '%'), k('Digit6', '6', '^'), k('Digit7', '7', '&'),
    k('Digit8', '8', '*'), k('Digit9', '9', '('), k('Digit0', '0', ')'), k('Minus', '-', '_'),
    k('Equal', '=', '+'), mod('Backspace', 'Bksp', 2),
  ],
  [
    mod('Tab', 'Tab', 1.5), ...'qwertyuiop'.split('').map(letter),
    k('BracketLeft', '[', '{'), k('BracketRight', ']', '}'), k('Backslash', '\\', '|', 1.5),
  ],
  [
    mod('CapsLock', 'Caps', 1.75), ...'asdfghjkl'.split('').map(letter),
    k('Semicolon', ';', ':'), k('Quote', "'", '"'), mod('Enter', 'Enter', 2.25),
  ],
  [
    mod('ShiftLeft', 'Shift', 2.25), ...'zxcvbnm'.split('').map(letter),
    k('Comma', ',', '<'), k('Period', '.', '>'), k('Slash', '/', '?'), mod('ShiftRight', 'Shift', 2.75),
  ],
  [{ code: 'Space', base: ' ', width: 6.25, printable: true }],
];

export interface CharKey {
  code: string;
  shift: boolean;
}

const CHAR_TO_KEY: ReadonlyMap<string, CharKey> = (() => {
  const m = new Map<string, CharKey>();
  for (const row of ROWS) {
    for (const key of row) {
      if (!key.printable) continue;
      m.set(key.base, { code: key.code, shift: false });
      if (key.shifted !== undefined) m.set(key.shifted, { code: key.code, shift: true });
    }
  }
  return m;
})();

/** Physical key (and whether Shift is needed) that produces `ch`, or undefined if not typeable. */
export function keyForChar(ch: string): CharKey | undefined {
  return CHAR_TO_KEY.get(ch);
}

export function isTypeable(ch: string): boolean {
  return CHAR_TO_KEY.has(ch);
}

const CODE_TO_BASE: ReadonlyMap<string, string> = new Map(
  ROWS.flat().filter((key) => key.printable).map((key) => [key.code, key.base] as const),
);

/** Unshifted character produced by a physical key, or undefined for non-character keys. */
export function baseCharOf(code: string): string | undefined {
  return CODE_TO_BASE.get(code);
}

/** Human-readable label for a key code ("space" for Space). */
export function keyLabel(code: string): string {
  if (code === 'Space') return 'space';
  return CODE_TO_BASE.get(code) ?? code;
}
