/**
 * Animated hands overlay for the on-screen keyboard. Fingertips rest on the
 * home row; the finger for the next key glides to that key and lights up in
 * its finger colour; for shifted chars the opposite pinky glides to Shift.
 */
import { type Finger, correctShiftFor, fingerForCode } from '../data/fingerMap';
import { keyForChar } from '../data/layout';

const SVG = 'http://www.w3.org/2000/svg';
const HOME: Record<Exclude<Finger, 'TH'>, string> = {
  LP: 'KeyA', LR: 'KeyS', LM: 'KeyD', LI: 'KeyF', RI: 'KeyJ', RM: 'KeyK', RR: 'KeyL', RP: 'Semicolon',
};
/** Digits of the two hands; TH is split into a left and right thumb. */
type Digit = Exclude<Finger, 'TH'> | 'LT' | 'RT';
const LEFT: Digit[] = ['LP', 'LR', 'LM', 'LI', 'LT'];
const RIGHT: Digit[] = ['RI', 'RM', 'RR', 'RP', 'RT'];
const SKIN = '#c9b49b';
const TRAVEL_MS = 140;

interface Pt { x: number; y: number }
interface DigitEls { line: SVGLineElement; tip: SVGCircleElement; knuckle: Pt; home: Pt; cur: Pt; from: Pt; to: Pt }

const svg = <K extends keyof SVGElementTagNameMap>(tag: K, attrs: Record<string, string | number>): SVGElementTagNameMap[K] => {
  const el = document.createElementNS(SVG, tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v));
  return el;
};

export class Hands {
  readonly el: SVGSVGElement;
  private readonly board: HTMLElement;
  private readonly keys: ReadonlyMap<string, HTMLElement>;
  private readonly colors: Record<Finger, string>;
  private digits = new Map<Digit, DigitEls>();
  private active = new Set<Digit>();
  private anim = 0;
  private animStart = 0;
  private lastChar: string | undefined;
  private readonly ro: ResizeObserver;

  constructor(board: HTMLElement, keys: ReadonlyMap<string, HTMLElement>, colors: Record<Finger, string>) {
    this.board = board;
    this.keys = keys;
    this.colors = colors;
    this.el = svg('svg', { class: 'hands', 'aria-hidden': 'true' });
    this.ro = new ResizeObserver(() => this.layout());
    this.ro.observe(board);
  }

  destroy(): void {
    this.ro.disconnect();
    cancelAnimationFrame(this.anim);
  }

  private center(code: string): Pt | null {
    const k = this.keys.get(code);
    if (!k || k.offsetWidth === 0) return null;
    return { x: k.offsetLeft + k.offsetWidth / 2, y: k.offsetTop + k.offsetHeight / 2 };
  }

  /** (Re)builds geometry from current key positions. */
  private layout(): void {
    const space = this.keys.get('Space');
    if (!space || space.offsetWidth === 0) return;
    const W = this.board.clientWidth;
    const H = this.board.clientHeight;
    this.el.setAttribute('viewBox', `0 0 ${W} ${H}`);
    this.el.replaceChildren();
    this.digits.clear();
    const palmTop = space.offsetTop + space.offsetHeight + 18;

    for (const hand of [LEFT, RIGHT]) {
      const isLeft = hand === LEFT;
      const homes = hand.filter((d) => d !== 'LT' && d !== 'RT').map((d) => this.center(HOME[d as keyof typeof HOME]));
      if (homes.some((p) => !p)) return;
      const hp = homes as Pt[];
      const cx = hp.reduce((a, p) => a + p.x, 0) / hp.length;
      const spread = Math.abs((hp[3] as Pt).x - (hp[0] as Pt).x);
      const pw = spread * 0.95;
      const ph = Math.max(60, H - palmTop - 6);
      this.el.append(svg('rect', { x: cx - pw / 2, y: palmTop, width: pw, height: ph, rx: pw * 0.28, fill: SKIN, opacity: 0.28 }));

      const spaceW = space.offsetWidth;
      const spaceX = space.offsetLeft + spaceW / 2;
      const thumbHome: Pt = { x: spaceX + (isLeft ? -spaceW * 0.22 : spaceW * 0.22), y: space.offsetTop + space.offsetHeight / 2 };

      hand.forEach((d, i) => {
        let home: Pt;
        let knuckle: Pt;
        if (d === 'LT' || d === 'RT') {
          home = thumbHome;
          knuckle = { x: cx + (isLeft ? pw * 0.42 : -pw * 0.42), y: palmTop + 22 };
        } else {
          home = hp[i] as Pt;
          const pinky = d === 'LP' || d === 'RP';
          knuckle = { x: cx + (home.x - cx) * 0.78, y: palmTop + (pinky ? 16 : 4) };
        }
        const line = svg('line', { 'stroke-linecap': 'round', 'stroke-width': 13, stroke: SKIN, opacity: 0.4 });
        const tip = svg('circle', { r: 9, fill: SKIN, opacity: 0.55, class: 'hand-tip' });
        this.el.append(line, tip);
        const prev = this.digits.get(d);
        const cur = prev ? { ...home } : { ...home };
        this.digits.set(d, { line, tip, knuckle, home, cur, from: { ...cur }, to: { ...home } });
      });
    }
    this.point(this.lastChar, false);
  }

  /** Points at the key for `ch` (undefined = all fingers rest). */
  point(ch: string | undefined, animate = true): void {
    this.lastChar = ch;
    if (this.digits.size === 0) return;
    const targets = new Map<Digit, Pt>();
    this.active.clear();
    const k = ch === undefined ? undefined : keyForChar(ch);
    if (k) {
      const f = fingerForCode(k.code);
      const c = this.center(k.code);
      if (f && c) {
        const d: Digit = f === 'TH' ? 'RT' : f;
        targets.set(d, c);
        this.active.add(d);
        if (k.shift && f !== 'TH') {
          const sh = correctShiftFor(f);
          const sc = sh ? this.center(sh) : null;
          if (sh && sc) {
            const pd: Digit = sh === 'ShiftLeft' ? 'LP' : 'RP';
            targets.set(pd, sc);
            this.active.add(pd);
          }
        }
      }
    }
    for (const [d, g] of this.digits) {
      g.from = { ...g.cur };
      g.to = targets.get(d) ?? g.home;
      const on = this.active.has(d);
      const color = on ? this.colors[d === 'LT' || d === 'RT' ? 'TH' : d] : SKIN;
      g.line.setAttribute('stroke', color);
      g.line.setAttribute('opacity', on ? '0.9' : '0.4');
      g.tip.setAttribute('fill', color);
      g.tip.setAttribute('opacity', on ? '1' : '0.55');
      g.tip.setAttribute('r', on ? '11' : '9');
      g.tip.classList.toggle('active', on);
    }
    cancelAnimationFrame(this.anim);
    if (!animate) {
      for (const g of this.digits.values()) g.cur = { ...g.to };
      this.draw();
      return;
    }
    this.animStart = performance.now();
    const step = (now: number) => {
      const t = Math.min(1, (now - this.animStart) / TRAVEL_MS);
      const e = 1 - (1 - t) * (1 - t);
      for (const g of this.digits.values()) {
        g.cur = { x: g.from.x + (g.to.x - g.from.x) * e, y: g.from.y + (g.to.y - g.from.y) * e };
      }
      this.draw();
      if (t < 1) this.anim = requestAnimationFrame(step);
    };
    this.anim = requestAnimationFrame(step);
  }

  private draw(): void {
    for (const g of this.digits.values()) {
      g.line.setAttribute('x1', String(g.knuckle.x));
      g.line.setAttribute('y1', String(g.knuckle.y));
      g.line.setAttribute('x2', String(g.cur.x));
      g.line.setAttribute('y2', String(g.cur.y));
      g.tip.setAttribute('cx', String(g.cur.x));
      g.tip.setAttribute('cy', String(g.cur.y));
    }
  }
}
