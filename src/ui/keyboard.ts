/**
 * On-screen QWERTY keyboard (SPEC §3): keys coloured by finger, next-key
 * highlight with finger label, opposite-hand Shift highlight, heatmap mode.
 */
import { type Finger, FINGER_LABEL, correctShiftFor, fingerForCode } from '../data/fingerMap';
import { ROWS, keyForChar } from '../data/layout';
import { h } from './dom';
import { Hands } from './hands';

export const FINGER_COLOR: Record<Finger, string> = {
  LP: '#e06c75',
  LR: '#e5a050',
  LM: '#d7c55a',
  LI: '#7fc06b',
  RI: '#4fb7a8',
  RM: '#5c9ee6',
  RR: '#a27be0',
  RP: '#d36fc0',
  TH: '#8a8f98',
};

/** Weakness 0 → green, 1 → red. */
export function heatColor(w: number): string {
  const x = Math.max(0, Math.min(1, w));
  const hue = 120 - 120 * x;
  return `hsl(${hue}, 65%, 45%)`;
}

export class Keyboard {
  readonly el: HTMLElement;
  private readonly keys = new Map<string, HTMLElement>();
  private readonly label: HTMLElement;
  private heat: Map<string, number | null> | null = null;
  private onKeyClick: ((code: string) => void) | undefined;
  private readonly board: HTMLElement;
  private hands: Hands | null = null;
  private lastChar: string | undefined;

  constructor(onKeyClick?: (code: string) => void, opts: { hands?: boolean } = {}) {
    this.onKeyClick = onKeyClick;
    this.label = h('div', { class: 'kb-label' }, ' ');
    const rows = ROWS.map((row) =>
      h(
        'div',
        { class: 'kb-row' },
        row.map((k) => {
          const el = h(
            'div',
            {
              class: 'kb-key',
              style: `flex:${k.width}`,
              title: k.code,
              onclick: () => this.onKeyClick?.(k.code),
            },
            k.shifted && k.shifted.toLowerCase() !== k.base ? h('span', { class: 'kb-shift' }, k.shifted) : null,
            h('span', { class: 'kb-base' }, k.code === 'Space' ? 'space' : k.printable ? k.base.toUpperCase() : k.base),
          );
          this.keys.set(k.code, el);
          return el;
        }),
      ),
    );
    this.board = h('div', { class: 'kb-board' }, ...rows);
    this.el = h('div', { class: 'keyboard' }, this.label, this.board, this.legend());
    this.paint();
    this.setHands(opts.hands ?? false);
  }

  /** Shows or hides the animated hands overlay. */
  setHands(on: boolean): void {
    if (on && !this.hands) {
      this.hands = new Hands(this.board, this.keys, FINGER_COLOR);
      this.board.classList.add('with-hands');
      this.board.append(this.hands.el);
      this.hands.point(this.lastChar, false);
    } else if (!on && this.hands) {
      this.hands.destroy();
      this.hands.el.remove();
      this.hands = null;
      this.board.classList.remove('with-hands');
    }
  }

  destroy(): void {
    this.hands?.destroy();
  }

  private legend(): HTMLElement {
    return h(
      'div',
      { class: 'kb-legend' },
      (Object.keys(FINGER_COLOR) as Finger[]).map((f) =>
        h('span', { class: 'kb-legend-item' }, h('i', { style: `background:${FINGER_COLOR[f]}` }), FINGER_LABEL[f]),
      ),
    );
  }

  /** Heatmap mode: pass weakness by code (null = not enough data); pass null to return to finger colours. */
  setHeat(heat: Map<string, number | null> | null): void {
    this.heat = heat;
    this.paint();
  }

  private paint(): void {
    for (const [code, el] of this.keys) {
      const f = fingerForCode(code);
      if (this.heat) {
        const w = this.heat.get(code);
        el.style.background = w === undefined || w === null ? '#2c2e33' : heatColor(w);
        el.style.opacity = w === undefined || w === null ? '0.6' : '1';
      } else {
        el.style.background = f ? FINGER_COLOR[f] : '#3a3d42';
        el.style.opacity = '0.55';
      }
    }
  }

  /** Highlights the key (and correct Shift) for the next expected char. */
  highlight(ch: string | undefined): void {
    if (ch !== this.lastChar || ch === undefined) this.hands?.point(ch);
    this.lastChar = ch;
    for (const el of this.keys.values()) el.classList.remove('next', 'next-shift');
    if (ch === undefined) {
      this.label.textContent = ' ';
      return;
    }
    const k = keyForChar(ch);
    if (!k) {
      this.label.textContent = `"${ch}" not on keyboard`;
      return;
    }
    this.keys.get(k.code)?.classList.add('next');
    const f = fingerForCode(k.code);
    let text = f ? FINGER_LABEL[f] : '';
    if (k.shift && f) {
      const sh = correctShiftFor(f);
      if (sh) {
        this.keys.get(sh)?.classList.add('next-shift');
        text += ` + ${sh === 'ShiftLeft' ? 'L' : 'R'} pinky (${sh === 'ShiftLeft' ? 'left' : 'right'} Shift)`;
      }
    }
    this.label.textContent = text;
    if (f) this.label.style.color = FINGER_COLOR[f];
  }
}
