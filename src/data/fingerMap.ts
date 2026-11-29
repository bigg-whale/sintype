/**
 * Standard touch-typing finger assignment for a US ANSI QWERTY keyboard,
 * keyed by `KeyboardEvent.code` (physical key). SPEC §2.
 */

export type Finger = 'LP' | 'LR' | 'LM' | 'LI' | 'RI' | 'RM' | 'RR' | 'RP' | 'TH';
export type Hand = 'L' | 'R' | 'T';

export const FINGERS: readonly Finger[] = ['LP', 'LR', 'LM', 'LI', 'RI', 'RM', 'RR', 'RP', 'TH'];

export const FINGER_LABEL: Record<Finger, string> = {
  LP: 'L pinky',
  LR: 'L ring',
  LM: 'L middle',
  LI: 'L index',
  RI: 'R index',
  RM: 'R middle',
  RR: 'R ring',
  RP: 'R pinky',
  TH: 'Thumb',
};

const ASSIGNMENT: Record<Finger, readonly string[]> = {
  LP: ['Backquote', 'Digit1', 'KeyQ', 'KeyA', 'KeyZ', 'Tab', 'CapsLock', 'ShiftLeft'],
  LR: ['Digit2', 'KeyW', 'KeyS', 'KeyX'],
  LM: ['Digit3', 'KeyE', 'KeyD', 'KeyC'],
  LI: ['Digit4', 'Digit5', 'KeyR', 'KeyT', 'KeyF', 'KeyG', 'KeyV', 'KeyB'],
  RI: ['Digit6', 'Digit7', 'KeyY', 'KeyU', 'KeyH', 'KeyJ', 'KeyN', 'KeyM'],
  RM: ['Digit8', 'KeyI', 'KeyK', 'Comma'],
  RR: ['Digit9', 'KeyO', 'KeyL', 'Period'],
  RP: [
    'Digit0', 'Minus', 'Equal', 'KeyP', 'BracketLeft', 'BracketRight', 'Backslash',
    'Semicolon', 'Quote', 'Slash', 'Enter', 'Backspace', 'ShiftRight',
  ],
  TH: ['Space'],
};

const CODE_TO_FINGER: ReadonlyMap<string, Finger> = new Map(
  (Object.entries(ASSIGNMENT) as [Finger, readonly string[]][]).flatMap(([f, codes]) =>
    codes.map((c) => [c, f] as const),
  ),
);

/** Finger responsible for a physical key, or undefined for unmapped keys. */
export function fingerForCode(code: string): Finger | undefined {
  return CODE_TO_FINGER.get(code);
}

export function handOf(finger: Finger): Hand {
  return finger === 'TH' ? 'T' : (finger[0] as 'L' | 'R');
}

export type ShiftCode = 'ShiftLeft' | 'ShiftRight';

/**
 * Correct Shift key for a shifted character typed with `finger`: the
 * opposite hand's Shift. Thumb keys have no rule (returns undefined).
 */
export function correctShiftFor(finger: Finger): ShiftCode | undefined {
  const hand = handOf(finger);
  if (hand === 'L') return 'ShiftRight';
  if (hand === 'R') return 'ShiftLeft';
  return undefined;
}

/** True when the Shift used is on the same hand as the finger pressing the key (technique error). */
export function isSameHandShift(finger: Finger, shift: ShiftCode): boolean {
  const hand = handOf(finger);
  return (hand === 'L' && shift === 'ShiftLeft') || (hand === 'R' && shift === 'ShiftRight');
}

export function allMappedCodes(): string[] {
  return [...CODE_TO_FINGER.keys()];
}
