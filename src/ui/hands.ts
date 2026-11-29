/**
 * See-through hand outlines drawn over the on-screen keyboard (typing-tutor
 * style). Fingertips rest on the home row, thumbs on Space, wrists fade out
 * below the keyboard. The finger for the next key is tinted in its finger
 * colour and glides onto that key; for capitals the opposite pinky glides to
 * Shift. Outlines and fills are translucent so key letters stay readable.
 */
import { type Finger, correctShiftFor, fingerForCode } from '../data/fingerMap';
import { keyForChar } from '../data/layout';

const NS = 'http://www.w3.org/2000/svg';
type Digit = Exclude<Finger, 'TH'> | 'LT' | 'RT';
const HOME: Record<Exclude<Digit, 'LT' | 'RT'>, string> = {
  LP: 'KeyA', LR: 'KeyS', LM: 'KeyD', LI: 'KeyF', RI: 'KeyJ', RM: 'KeyK', RR: 'KeyL', RP: 'Semicolon',
};
/** Per finger: knuckle depth below the fingertip (key heights) and width (key units). */
const SHAPE: Record<'P' | 'R' | 'M' | 'I', { depth: number; w: number }> = {
  P: { depth: 1.75, w: 0.52 },
  R: { depth: 2.0, w: 0.6 },
  M: { depth: 2.1, w: 0.64 },
  I: { depth: 2.0, w: 0.62 },
};
const IDLE = '#eef0f2';
const SKIN = '#e9bf9a';
const TRAVEL_MS = 150;

interface Pt { x: number; y: number }
interface DigitState {
  knuckle: Pt;
  w: number;
  home: Pt;
  cur: Pt;
  from: Pt;
  to: Pt;
  outline: SVGPathElement;
  fill: SVGPathElement;
}
interface HandState {
  s: 1 | -1; // outward direction: +1 right hand, -1 left hand
  digits: Digit[]; // pinky, ring, middle, index, thumb
  palmFill: SVGPathElement;
  outer: SVGPathElement;
  inner: SVGPathElement;
  bottom: number;
}

let gradId = 0;
const mk = <K extends keyof SVGElementTagNameMap>(tag: K, attrs: Record<string, string | number> = {}): SVGElementTagNameMap[K] => {
  const e = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, String(v));
  return e;
};
const add = (a: Pt, b: Pt): Pt => ({ x: a.x + b.x, y: a.y + b.y });
const mul = (a: Pt, k: number): Pt => ({ x: a.x * k, y: a.y * k });
const f = (p: Pt) => `${p.x.toFixed(1)} ${p.y.toFixed(1)}`;

/** Outline (open at the base) and fill of a finger from knuckle K to tip T. */
function fingerGeom(K: Pt, T: Pt, w: number): { outline: string; fill: string; baseL: Pt; baseR: Pt } {
  const dx = T.x - K.x;
  const dy = T.y - K.y;
  const len = Math.hypot(dx, dy) || 1;
  const dir = { x: dx / len, y: dy / len };
  const n = { x: -dir.y, y: dir.x };
  const wt = w * 0.86;
  const B = add(K, mul(dir, -w * 0.6));
  const baseL = add(B, mul(n, w / 2));
  const baseR = add(B, mul(n, -w / 2));
  const C = add(T, mul(dir, -wt / 2));
  const tipL = add(C, mul(n, wt / 2));
  const tipR = add(C, mul(n, -wt / 2));
  const c1 = add(tipL, mul(dir, wt * 0.68));
  const c2 = add(tipR, mul(dir, wt * 0.68));
  // Slight bulge at the middle joint for a more organic silhouette.
  const midL = add(add(K, mul(dir, len * 0.45)), mul(n, w * 0.52));
  const midR = add(add(K, mul(dir, len * 0.45)), mul(n, -w * 0.52));
  const outline = `M${f(baseL)} Q${f(midL)} ${f(tipL)} C${f(c1)} ${f(c2)} ${f(tipR)} Q${f(midR)} ${f(baseR)}`;
  return { outline, fill: `${outline} Z`, baseL, baseR };
}

export class Hands {
  readonly el: SVGSVGElement;
  private readonly board: HTMLElement;
  private readonly keys: ReadonlyMap<string, HTMLElement>;
  private readonly colors: Record<Finger, string>;
  private readonly digits = new Map<Digit, DigitState>();
  private hands: HandState[] = [];
  private readonly active = new Set<Digit>();
  private lastChar: string | undefined;
  private anim = 0;
  private readonly ro: ResizeObserver;
  private readonly gid = `hand-fade-${gradId++}`;

  constructor(board: HTMLElement, keys: ReadonlyMap<string, HTMLElement>, colors: Record<Finger, string>) {
    this.board = board;
    this.keys = keys;
    this.colors = colors;
    this.el = mk('svg', { class: 'hands', 'aria-hidden': 'true' });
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

  /** Fingertip resting point on a key (slightly below its centre, like a real fingertip). */
  private tipOn(code: string): Pt | null {
    const c = this.center(code);
    const k = this.keys.get(code);
    return c && k ? { x: c.x, y: c.y + k.offsetHeight * 0.12 } : null;
  }

  private layout(): void {
    const keyA = this.keys.get('KeyA');
    const space = this.keys.get('Space');
    if (!keyA || !space || keyA.offsetWidth === 0) return;
    const u = keyA.offsetWidth;
    const kh = keyA.offsetHeight;
    const W = this.board.clientWidth;
    const H = this.board.clientHeight;
    this.el.setAttribute('viewBox', `0 0 ${W} ${H}`);
    this.el.replaceChildren();
    this.digits.clear();
    this.hands = [];

    const fadeTop = space.offsetTop + space.offsetHeight * 0.5;
    const defs = mk('defs');
    const grad = mk('linearGradient', { id: this.gid, gradientUnits: 'userSpaceOnUse', x1: 0, y1: fadeTop, x2: 0, y2: H });
    grad.append(mk('stop', { offset: 0, 'stop-color': IDLE, 'stop-opacity': 0.95 }), mk('stop', { offset: 1, 'stop-color': IDLE, 'stop-opacity': 0 }));
    const gradFill = mk('linearGradient', { id: `${this.gid}-f`, gradientUnits: 'userSpaceOnUse', x1: 0, y1: fadeTop, x2: 0, y2: H });
    gradFill.append(mk('stop', { offset: 0, 'stop-color': SKIN, 'stop-opacity': 0.22 }), mk('stop', { offset: 1, 'stop-color': SKIN, 'stop-opacity': 0 }));
    defs.append(grad, gradFill);
    this.el.append(defs);

    const sides: [1 | -1, Digit[]][] = [
      [-1, ['LP', 'LR', 'LM', 'LI', 'LT']],
      [1, ['RP', 'RR', 'RM', 'RI', 'RT']],
    ];
    for (const [s, ds] of sides) {
      const homes = ds.slice(0, 4).map((d) => this.tipOn(HOME[d as keyof typeof HOME]));
      if (homes.some((p) => !p)) return;
      const hp = homes as Pt[];
      const cx = hp.reduce((a, p) => a + p.x, 0) / 4;
      const palmFill = mk('path', { fill: `url(#${this.gid}-f)`, stroke: 'none' });
      const outer = mk('path', { fill: 'none', stroke: `url(#${this.gid})`, 'stroke-width': 2, 'stroke-linecap': 'round' });
      const inner = mk('path', { fill: 'none', stroke: `url(#${this.gid})`, 'stroke-width': 2, 'stroke-linecap': 'round' });
      this.el.append(palmFill, outer, inner);

      (['P', 'R', 'M', 'I'] as const).forEach((kind, i) => {
        const home = hp[i] as Pt;
        const sh = SHAPE[kind];
        const knuckle = { x: home.x + (cx - home.x) * 0.25, y: home.y + kh * sh.depth };
        this.addDigit(ds[i] as Digit, knuckle, sh.w * u, home);
      });
      const idx = this.digits.get(ds[3] as Digit) as DigitState;
      const thumbKnuckle = { x: idx.knuckle.x - s * 0.55 * u, y: idx.knuckle.y + kh * 1.0 };
      const thumbHome = { x: idx.knuckle.x - s * 1.05 * u, y: space.offsetTop + space.offsetHeight * 0.5 };
      this.addDigit(ds[4] as Digit, thumbKnuckle, 0.72 * u, thumbHome);
      this.hands.push({ s, digits: ds, palmFill, outer, inner, bottom: H });
    }
    this.point(this.lastChar, false);
  }

  private addDigit(d: Digit, knuckle: Pt, w: number, home: Pt): void {
    const fill = mk('path', { stroke: 'none' });
    const outline = mk('path', { fill: 'none', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' });
    this.el.append(fill, outline);
    this.digits.set(d, { knuckle, w, home, cur: { ...home }, from: { ...home }, to: { ...home }, outline, fill });
  }

  /** Points at the key for `ch`; undefined = all fingers rest. */
  point(ch: string | undefined, animate = true): void {
    this.lastChar = ch;
    if (this.digits.size === 0) return;
    const targets = new Map<Digit, Pt>();
    this.active.clear();
    const k = ch === undefined ? undefined : keyForChar(ch);
    if (k) {
      const fg = fingerForCode(k.code);
      if (fg === 'TH') {
        this.active.add('RT');
      } else if (fg) {
        const t = this.tipOn(k.code);
        if (t) targets.set(fg, t);
        this.active.add(fg);
        if (k.shift) {
          const sh = correctShiftFor(fg);
          const st = sh ? this.tipOn(sh) : null;
          if (sh && st) {
            const pd: Digit = sh === 'ShiftLeft' ? 'LP' : 'RP';
            // Reach the near (inner) end of the wide Shift key, as a real pinky does.
            const sk = this.keys.get(sh) as HTMLElement;
            const reachIn = Math.min(sk.offsetWidth / 2, (this.keys.get('KeyA')?.offsetWidth ?? 40) * 0.5);
            const x = sh === 'ShiftLeft' ? sk.offsetLeft + sk.offsetWidth - reachIn : sk.offsetLeft + reachIn;
            targets.set(pd, { x, y: st.y });
            this.active.add(pd);
          }
        }
      }
    }
    for (const [d, g] of this.digits) {
      g.from = { ...g.cur };
      g.to = targets.get(d) ?? g.home;
      const on = this.active.has(d);
      const color = this.colors[d === 'LT' || d === 'RT' ? 'TH' : d];
      g.outline.setAttribute('stroke', on ? color : d.endsWith('T') ? `url(#${this.gid})` : IDLE);
      g.outline.setAttribute('stroke-width', on ? '3' : '2');
      g.outline.setAttribute('opacity', on ? '1' : '0.9');
      g.fill.setAttribute('fill', on ? color : SKIN);
      g.fill.setAttribute('fill-opacity', on ? '0.45' : '0.22');
    }
    cancelAnimationFrame(this.anim);
    if (!animate) {
      for (const g of this.digits.values()) g.cur = { ...g.to };
      this.draw();
      return;
    }
    const start = performance.now();
    const step = (now: number) => {
      const t = Math.min(1, (now - start) / TRAVEL_MS);
      const e = 1 - (1 - t) ** 3;
      for (const g of this.digits.values()) g.cur = add(g.from, mul({ x: g.to.x - g.from.x, y: g.to.y - g.from.y }, e));
      this.draw();
      if (t < 1) this.anim = requestAnimationFrame(step);
    };
    this.anim = requestAnimationFrame(step);
  }

  private draw(): void {
    for (const hand of this.hands) {
      const geo = hand.digits.map((d) => {
        const g = this.digits.get(d) as DigitState;
        const fg = fingerGeom(g.knuckle, g.cur, g.w);
        g.outline.setAttribute('d', fg.outline);
        g.fill.setAttribute('d', fg.fill);
        return { g, fg };
      });
      const [P, , , I, T] = geo as [typeof geo[0], unknown, unknown, typeof geo[0], typeof geo[0]];
      const s = hand.s;
      // Base edge of a finger on the outer (pinky) side / inner (thumb) side of the hand.
      const outerEdge = (x: { fg: { baseL: Pt; baseR: Pt } }) => (s * (x.fg.baseL.x - x.fg.baseR.x) > 0 ? x.fg.baseL : x.fg.baseR);
      const innerEdge = (x: { fg: { baseL: Pt; baseR: Pt } }) => (s * (x.fg.baseL.x - x.fg.baseR.x) > 0 ? x.fg.baseR : x.fg.baseL);
      const pOut = outerEdge(P);
      const iIn = innerEdge(I);
      const u = P.g.w / 0.52;
      const outerMid = { x: pOut.x + s * 0.12 * u, y: pOut.y + (hand.bottom - pOut.y) * 0.35 };
      const wristOuter = { x: pOut.x - s * 0.25 * u, y: hand.bottom };
      const thumbBase = T.g.knuckle;
      const tA = T.fg.baseL;
      const tB = T.fg.baseR;
      const thumbUpper = tA.y < tB.y ? tA : tB;
      const thumbLower = tA.y < tB.y ? tB : tA;
      const wristInner = { x: thumbBase.x + s * 0.45 * u, y: hand.bottom };
      const web = { x: iIn.x - s * 0.05 * u, y: (iIn.y + thumbUpper.y) / 2 };
      hand.outer.setAttribute('d', `M${f(pOut)} Q${f(outerMid)} ${f(wristOuter)}`);
      const lowerCtl = { x: thumbLower.x + s * 0.15 * u, y: thumbLower.y + (hand.bottom - thumbLower.y) * 0.5 };
      hand.inner.setAttribute('d', `M${f(iIn)} Q${f(web)} ${f(thumbUpper)} M${f(thumbLower)} Q${f(lowerCtl)} ${f(wristInner)}`);
      const knuckleLine = geo.slice(0, 4).map((x) => f(x.g.knuckle)).join(' L');
      hand.palmFill.setAttribute('d', `M${f(pOut)} L${knuckleLine} L${f(iIn)} L${f(thumbUpper)} L${f(thumbLower)} L${f(wristInner)} L${f(wristOuter)} Z`);
    }
  }
}
