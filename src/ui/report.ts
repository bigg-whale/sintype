/** Report widgets (SPEC §4, §3 finger view, §5 confidence). */
import { FINGER_LABEL, fingerForCode } from '../data/fingerMap';
import { keyForChar } from '../data/layout';
import type { Analysis, Confidence, ItemScore, KeyScore } from '../engine/stats';
import { fixed, h, ms, pct, showChar } from './dom';
import { FINGER_COLOR, Keyboard, heatColor } from './keyboard';

const CONF_DOTS: Record<Confidence, string> = { none: '○○○', low: '●○○', medium: '●●○', high: '●●●' };

export function confidenceBadge(c: Confidence, n: number): HTMLElement {
  return h('span', { class: `conf conf-${c}`, title: `${n} samples (${c} confidence)` }, CONF_DOTS[c]);
}

function weaknessCell(w: number | null): HTMLElement {
  if (w === null) return h('td', { class: 'muted' }, 'not enough data');
  return h('td', {}, h('span', { class: 'wbar', style: `width:${Math.round(w * 60)}px;background:${heatColor(w)}` }), ` ${fixed(w)}`);
}

export function keyTable(keys: readonly KeyScore[], onKey?: (code: string) => void): HTMLElement {
  return h(
    'table',
    { class: 'grid' },
    h('thead', {}, h('tr', {}, ['Key', 'Finger', 'Attempts', 'Error rate', 'Median', 'Slowness', 'Weakness', 'Conf.'].map((t) => h('th', {}, t)))),
    h(
      'tbody',
      {},
      keys.map((k) =>
        h(
          'tr',
          { class: onKey ? 'clickable' : '', onclick: onKey ? () => onKey(k.id) : undefined },
          h('td', { class: 'keycell' }, showChar(k.label)),
          h('td', { style: k.finger ? `color:${FINGER_COLOR[k.finger]}` : '' }, k.finger ? FINGER_LABEL[k.finger] : '–'),
          h('td', {}, String(k.attempts)),
          h('td', {}, pct(k.errorRate)),
          h('td', {}, ms(k.medianLatency)),
          h('td', {}, fixed(k.slowness)),
          weaknessCell(k.weakness),
          h('td', {}, confidenceBadge(k.confidence, k.attempts)),
        ),
      ),
    ),
  );
}

export function bigramTable(bgs: readonly ItemScore[]): HTMLElement {
  if (bgs.length === 0) return h('p', { class: 'muted' }, 'No bigram has 15+ samples yet.');
  return h(
    'table',
    { class: 'grid' },
    h('thead', {}, h('tr', {}, ['Bigram', 'Attempts', 'Error rate', 'Median', 'Weakness'].map((t) => h('th', {}, t)))),
    h(
      'tbody',
      {},
      bgs.map((b) =>
        h('tr', {}, h('td', { class: 'keycell' }, b.label), h('td', {}, String(b.attempts)), h('td', {}, pct(b.errorRate)), h('td', {}, ms(b.medianLatency)), weaknessCell(b.weakness)),
      ),
    ),
  );
}

export function confusionTable(a: Analysis, limit = 12): HTMLElement {
  const rows = a.confusions.slice(0, limit);
  if (rows.length === 0) return h('p', { class: 'muted' }, 'No errors recorded.');
  return h(
    'table',
    { class: 'grid' },
    h('thead', {}, h('tr', {}, ['Expected', 'Typed instead', 'Count', 'Note'].map((t) => h('th', {}, t)))),
    h(
      'tbody',
      {},
      rows.map((c) =>
        h('tr', {}, h('td', { class: 'keycell' }, showChar(c.expected)), h('td', { class: 'keycell' }, showChar(c.typed)), h('td', {}, String(c.count)), h('td', { class: 'muted' }, confusionNote(c.expected, c.typed))),
      ),
    ),
  );
}

/** Human explanation of a confusion pair (e.g. ; for p = pinky reach). */
export function confusionNote(expected: string, typed: string): string {
  const e = keyForChar(expected);
  const t = keyForChar(typed);
  if (!e || !t) return '';
  if (e.code === t.code) return e.shift !== t.shift ? 'Shift timing' : '';
  const fe = fingerForCode(e.code);
  const ft = fingerForCode(t.code);
  if (!fe || !ft) return '';
  if (fe === ft) return `${FINGER_LABEL[fe]} reach (same finger, wrong key)`;
  if (fe[0] === ft[0]) return `wrong finger (${FINGER_LABEL[ft]} instead of ${FINGER_LABEL[fe]})`;
  return 'wrong hand';
}

/** Finger view: accuracy and speed bars per finger. */
export function fingerView(a: Analysis): HTMLElement {
  const lats = a.fingers.map((f) => f.medianLatency).filter((x): x is number => x !== null);
  const maxLat = Math.max(1, ...lats);
  return h(
    'div',
    { class: 'fingers' },
    a.fingers.map((f) => {
      const acc = f.accuracy;
      const accH = acc === null ? 0 : Math.max(0, (acc - 0.8) / 0.2) * 100;
      const speedH = f.medianLatency === null ? 0 : (1 - f.medianLatency / maxLat) * 80 + 20;
      return h(
        'div',
        { class: 'finger' },
        h(
          'div',
          { class: 'finger-bars' },
          h('div', { class: 'fbar', title: `accuracy ${pct(acc)}`, style: `height:${accH}%;background:${FINGER_COLOR[f.finger]}` }),
          h('div', { class: 'fbar speed', title: `median ${ms(f.medianLatency)}`, style: `height:${speedH}%` }),
        ),
        h('div', { class: 'finger-name', style: `color:${FINGER_COLOR[f.finger]}` }, FINGER_LABEL[f.finger]),
        h('div', { class: 'finger-num' }, pct(acc, 1)),
        h('div', { class: 'finger-num muted' }, ms(f.medianLatency)),
      );
    }),
  );
}

export function heatMap(a: Analysis): Map<string, number | null> {
  return new Map(a.keys.map((k) => [k.id, k.weakness]));
}

export function heatKeyboard(a: Analysis, onKey?: (code: string) => void): HTMLElement {
  const kb = new Keyboard(onKey);
  kb.setHeat(heatMap(a));
  return kb.el;
}

/** Full report: weakest keys, bigrams, fingers, confusions, Shift technique. */
export function fullReport(a: Analysis, onKey?: (code: string) => void): HTMLElement {
  const scored = a.keys.filter((k) => k.weakness !== null);
  const unscored = a.keys.filter((k) => k.weakness === null);
  return h(
    'div',
    { class: 'report' },
    h('p', { class: 'muted' }, `${a.sessionsUsed} sessions · overall median latency ${ms(a.overallMedian)} · recent sessions weighted more (half-life 5 sessions).`),
    h('h2', {}, 'Top 8 weakest keys'),
    scored.length ? keyTable(scored.slice(0, 8), onKey) : h('p', { class: 'muted' }, 'No key has 20+ samples yet. Run the assessment.'),
    h('h2', {}, 'Heatmap'),
    h('p', { class: 'muted' }, 'Green = strong, red = weak, dark = not enough data. Click a key for details.'),
    heatKeyboard(a, onKey),
    h('h2', {}, 'Top 10 weakest bigrams'),
    bigramTable(a.bigrams.slice(0, 10)),
    h('h2', {}, 'Fingers'),
    h('p', { class: 'muted' }, 'Coloured bar = accuracy (80–100% scale), grey bar = speed (taller = faster).'),
    fingerView(a),
    h('h2', {}, 'Confusion pairs'),
    confusionTable(a),
    h('h2', {}, 'Shift technique'),
    h(
      'p',
      {},
      `Same-hand Shift used ${a.sameHandShift} times out of ${a.shiftedChars} shifted characters`,
      a.shiftedChars ? ` (${pct(a.sameHandShift / a.shiftedChars)})` : '',
      `. Caps Lock used for ${a.capsLockCapitals} capitals. Rule: use the opposite hand's Shift.`,
    ),
    unscored.length
      ? h('p', { class: 'muted' }, `Not enough data (<20 samples): ${unscored.map((k) => showChar(k.label)).join(' ')}`)
      : null,
  );
}
