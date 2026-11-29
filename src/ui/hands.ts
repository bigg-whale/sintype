/**
 * Illustrated hands panel shown under the on-screen keyboard (never over it,
 * so key letters stay visible). The finger for the next key lights up in its
 * finger colour, tilts/stretches toward the key's direction from that
 * finger's home key, and taps. For capitals the opposite pinky reaches for
 * Shift. Geometry is drawn for a right hand and mirrored for the left.
 */
import { type Finger, correctShiftFor, fingerForCode } from '../data/fingerMap';
import { ROWS, keyForChar } from '../data/layout';

const NS = 'http://www.w3.org/2000/svg';
type Digit = Exclude<Finger, 'TH'> | 'LT' | 'RT';
type Kind = 'T' | 'I' | 'M' | 'R' | 'P';

const HOME: Record<Exclude<Digit, 'LT' | 'RT'>, string> = {
  LP: 'KeyA', LR: 'KeyS', LM: 'KeyD', LI: 'KeyF', RI: 'KeyJ', RM: 'KeyK', RR: 'KeyL', RP: 'Semicolon',
};
const LEFT: Record<Kind, Digit> = { T: 'LT', I: 'LI', M: 'LM', R: 'LR', P: 'LP' };
const RIGHT: Record<Kind, Digit> = { T: 'RT', I: 'RI', M: 'RM', R: 'RR', P: 'RP' };

/** Right-hand finger geometry in a 200×230 box: knuckle position, resting angle, length, width. */
const GEOM: Record<Kind, { x: number; y: number; a: number; len: number; w: number }> = {
  T: { x: 50, y: 152, a: -50, len: 60, w: 30 },
  I: { x: 72, y: 104, a: -7, len: 86, w: 27 },
  M: { x: 102, y: 97, a: 0, len: 97, w: 28 },
  R: { x: 132, y: 103, a: 6, len: 88, w: 26 },
  P: { x: 159, y: 117, a: 13, len: 68, w: 23 },
};
const PALM =
  'M60 96 Q64 84 80 86 L150 98 Q172 104 172 124 L170 172 Q166 214 136 228 L86 228 Q58 222 46 192 L32 162 Q28 146 44 138 Z';

const SKIN = '#e9bf9a';
const SKIN_EDGE = '#a8714e';

/** Key centres in key units (x) and row index, from the layout table. */
const KEY_POS: ReadonlyMap<string, { x: number; row: number }> = (() => {
  const m = new Map<string, { x: number; row: number }>();
  ROWS.forEach((row, r) => {
    let x = 0;
    for (const k of row) {
      m.set(k.code, { x: x + k.width / 2, row: r });
      x += k.width;
    }
  });
  return m;
})();

const el = <K extends keyof SVGElementTagNameMap>(tag: K, attrs: Record<string, string | number> = {}): SVGElementTagNameMap[K] => {
  const e = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, String(v));
  return e;
};

interface FingerEls {
  move: SVGGElement;
  tap: SVGGElement;
  body: SVGRectElement;
  nail: SVGRectElement;
  left: boolean;
}

/** Tilt (deg) and length scale for reaching from `home` to `target`. */
export function reach(home: string, target: string, mirrored: boolean): { rot: number; scale: number } {
  const h = KEY_POS.get(home);
  const t = KEY_POS.get(target);
  if (!h || !t) return { rot: 0, scale: 1 };
  const dx = (t.x - h.x) * (mirrored ? -1 : 1);
  const dy = t.row - h.row;
  const rot = Math.max(-38, Math.min(38, dx * 15 - (dy > 0 ? dx * 4 : 0)));
  const scale = dy < 0 ? 1 + 0.16 * -dy : dy > 0 ? 1 - 0.12 * dy : 1;
  return { rot, scale };
}

export class Hands {
  readonly el: HTMLElement;
  private readonly fingers = new Map<Digit, FingerEls>();
  private readonly colors: Record<Finger, string>;

  constructor(colors: Record<Finger, string>) {
    this.colors = colors;
    this.el = document.createElement('div');
    this.el.className = 'hands-panel';
    this.el.setAttribute('aria-hidden', 'true');
    this.el.append(this.hand(true), this.hand(false));
  }

  private hand(left: boolean): SVGSVGElement {
    const svg = el('svg', { viewBox: '0 0 200 232', class: 'hand' });
    const root = el('g', left ? { transform: 'translate(200 0) scale(-1 1)' } : {});
    root.append(el('path', { d: PALM, fill: SKIN, stroke: SKIN_EDGE, 'stroke-width': 2, 'stroke-linejoin': 'round' }));
    // Knuckle hints on the back of the hand.
    for (const k of ['I', 'M', 'R', 'P'] as const) {
      const g = GEOM[k];
      root.append(el('path', { d: `M${g.x - 7} ${g.y + 16} q7 4 14 0`, stroke: SKIN_EDGE, 'stroke-width': 1.3, fill: 'none', opacity: 0.45 }));
    }
    const names = left ? LEFT : RIGHT;
    for (const kind of ['T', 'P', 'R', 'M', 'I'] as const) {
      const g = GEOM[kind];
      const base = el('g', { transform: `translate(${g.x} ${g.y}) rotate(${g.a})` });
      const move = el('g', { class: 'finger-move' });
      const tap = el('g', { class: 'finger-tap' });
      const body = el('rect', { x: -g.w / 2, y: -g.len, width: g.w, height: g.len + 14, rx: g.w / 2, fill: SKIN, stroke: SKIN_EDGE, 'stroke-width': 2 });
      const nail = el('rect', { x: -g.w * 0.3, y: -g.len + 5, width: g.w * 0.6, height: g.w * 0.62, rx: g.w * 0.26, fill: '#f6dccb', stroke: SKIN_EDGE, 'stroke-width': 1, opacity: 0.9 });
      tap.append(body, nail);
      for (const f of kind === 'T' ? [0.45] : [0.38, 0.66]) {
        tap.append(el('path', { d: `M${-g.w * 0.28} ${-g.len * f} q${g.w * 0.28} 3 ${g.w * 0.56} 0`, stroke: SKIN_EDGE, 'stroke-width': 1.2, fill: 'none', opacity: 0.5 }));
      }
      move.append(tap);
      base.append(move);
      root.append(base);
      this.fingers.set(names[kind], { move, tap, body, nail, left });
    }
    svg.append(root);
    return svg;
  }

  /** Shows which finger(s) type `ch`; undefined = all fingers rest. */
  point(ch: string | undefined): void {
    const moves = new Map<Digit, { rot: number; scale: number }>();
    const k = ch === undefined ? undefined : keyForChar(ch);
    if (k) {
      const f = fingerForCode(k.code);
      if (f === 'TH') moves.set('RT', { rot: 0, scale: 1 });
      else if (f) {
        moves.set(f, reach(HOME[f], k.code, f[0] === 'L'));
        if (k.shift) {
          const sh = correctShiftFor(f);
          if (sh) {
            const pd = sh === 'ShiftLeft' ? 'LP' : 'RP';
            moves.set(pd, reach(HOME[pd], sh, pd === 'LP'));
          }
        }
      }
    }
    for (const [d, fe] of this.fingers) {
      const m = moves.get(d);
      const color = this.colors[d === 'LT' || d === 'RT' ? 'TH' : d];
      fe.move.style.transform = m ? `rotate(${m.rot}deg) scaleY(${m.scale})` : '';
      fe.body.setAttribute('fill', m ? color : SKIN);
      fe.body.setAttribute('stroke', m ? '#ffffff' : SKIN_EDGE);
      fe.body.setAttribute('stroke-width', m ? '2.5' : '2');
      fe.tap.classList.remove('tapping');
      if (m) {
        void fe.tap.getBoundingClientRect(); // restart the tap animation
        fe.tap.classList.add('tapping');
      }
    }
  }
}
