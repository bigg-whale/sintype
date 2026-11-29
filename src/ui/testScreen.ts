/**
 * Typing test screen (SPEC §1, §8): renders text, routes key events into
 * Capture, live WPM/accuracy, stop-on-error, Esc restart, Tab next.
 */
import { Capture } from '../engine/capture';
import { computeMetrics } from '../engine/metrics';
import type { SessionKind, SessionRecord, ShiftUsed } from '../engine/types';
import { newUid } from '../storage/db';
import { h } from './dom';
import { Keyboard } from './keyboard';

export interface TestConfig {
  kind: SessionKind;
  label: string;
  text: string;
  timeLimitMs?: number;
  stopOnError: boolean;
  targetKeys?: string[];
  groupId?: string;
}

export interface TestHooks {
  onComplete: (s: SessionRecord) => void;
  /** Tab pressed (skip to next lesson / new text). */
  onNext?: () => void;
  heat?: () => Map<string, number | null>;
}

/** Keys whose browser default would interfere with typing. */
const PREVENT = new Set(["'", '/', ' ', 'Tab', 'Backspace']);

export class TestScreen {
  /** Hands overlay preference (per-viewer convenience, default on). */
  static handsOn: boolean = (() => {
    try { return localStorage.getItem('sintype.hands') !== '0'; } catch { return true; }
  })();
  /** Keyboard + hands visibility preference (default on). */
  static keyboardOn: boolean = (() => {
    try { return localStorage.getItem('sintype.keyboard') !== '0'; } catch { return true; }
  })();
  readonly el: HTMLElement;
  private cap!: Capture;
  private readonly textEl = h('div', { class: 'text' });
  private readonly wpmEl = h('span', { class: 'live-num' }, '0');
  private readonly accEl = h('span', { class: 'live-num' }, '100%');
  private readonly timeEl = h('span', { class: 'live-num' }, '');
  private readonly startHint = h('div', { class: 'start-hint' }, 'Start typing. The timer starts with your first key.');
  private lastScroll = -1;
  private readonly kb: Keyboard;
  private spans: HTMLSpanElement[] = [];
  private readonly held: string[] = [];
  private timer: number | undefined;
  private finished = false;
  private stopOnError: boolean;
  private heatOn = false;
  private readonly cfg: TestConfig;
  private readonly hooks: TestHooks;
  private startedAtWall = 0;
  private readonly onKeyDown = (e: KeyboardEvent) => this.keydown(e);
  private readonly onKeyUp = (e: KeyboardEvent) => this.keyup(e);
  private readonly onBlur = () => (this.held.length = 0);

  constructor(cfg: TestConfig, hooks: TestHooks) {
    this.cfg = cfg;
    this.hooks = hooks;
    this.stopOnError = cfg.stopOnError;
    this.kb = new Keyboard(undefined, { hands: TestScreen.handsOn });
    const save = (k: string, v: boolean) => {
      try { localStorage.setItem(k, v ? '1' : '0'); } catch { /* storage unavailable */ }
    };
    const handsBtn = h('button', { class: 'toggle', type: 'button' });
    const kbBtn = h('button', { class: 'toggle', type: 'button' });
    const paintToggles = () => {
      handsBtn.textContent = `✋ Hands: ${TestScreen.handsOn ? 'On' : 'Off'}`;
      handsBtn.classList.toggle('on', TestScreen.handsOn);
      handsBtn.disabled = !TestScreen.keyboardOn;
      kbBtn.textContent = `⌨ Keyboard: ${TestScreen.keyboardOn ? 'On' : 'Off'}`;
      kbBtn.classList.toggle('on', TestScreen.keyboardOn);
      this.kb.el.style.display = TestScreen.keyboardOn ? '' : 'none';
    };
    handsBtn.addEventListener('click', () => {
      TestScreen.handsOn = !TestScreen.handsOn;
      save('sintype.hands', TestScreen.handsOn);
      this.kb.setHands(TestScreen.handsOn);
      paintToggles();
      handsBtn.blur();
    });
    kbBtn.addEventListener('click', () => {
      TestScreen.keyboardOn = !TestScreen.keyboardOn;
      save('sintype.keyboard', TestScreen.keyboardOn);
      paintToggles();
      kbBtn.blur();
    });
    const soe = h('input', { type: 'checkbox', id: 'soe' }) as HTMLInputElement;
    soe.checked = this.stopOnError;
    soe.addEventListener('change', () => {
      this.stopOnError = soe.checked;
      this.cap.stopOnError = soe.checked;
      soe.blur();
    });
    const heat = h('input', { type: 'checkbox', id: 'heat' }) as HTMLInputElement;
    heat.addEventListener('change', () => {
      this.heatOn = heat.checked;
      this.kb.setHeat(this.heatOn && this.hooks.heat ? this.hooks.heat() : null);
      heat.blur();
    });
    this.el = h(
      'div',
      { class: 'test' },
      h(
        'div',
        { class: 'test-bar' },
        h('span', { class: 'test-label' }, cfg.label),
        h(
          'span',
          { class: 'live' },
          this.wpmEl, h('small', {}, ' wpm '), this.accEl, h('small', {}, ' acc '), this.timeEl,
        ),
      ),
      this.startHint,
      this.textEl,
      h(
        'div',
        { class: 'test-controls' },
        h('label', {}, soe, ' Stop on error'),
        kbBtn,
        handsBtn,
        h('label', {}, heat, ' Heatmap'),
        h('span', { class: 'hint' }, 'Esc restart · Tab next'),
      ),
      this.kb.el,
    );
    paintToggles();
    // A focused link/button would react to Enter/Space while typing.
    (document.activeElement as HTMLElement | null)?.blur?.();
    this.reset();
    document.addEventListener('keydown', this.onKeyDown);
    document.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onBlur);
  }

  destroy(): void {
    document.removeEventListener('keydown', this.onKeyDown);
    document.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.onBlur);
    window.clearInterval(this.timer);
    this.kb.destroy();
  }

  reset(): void {
    window.clearInterval(this.timer);
    this.timer = undefined;
    this.finished = false;
    this.cap = new Capture(this.cfg.text, this.stopOnError);
    this.textEl.replaceChildren();
    this.textEl.scrollTop = 0;
    this.lastScroll = -1;
    this.spans = [...this.cfg.text].map((c) => {
      const s = h('span', { class: 'ch' }, c);
      this.textEl.append(s);
      return s;
    });
    this.wpmEl.textContent = '0';
    this.accEl.textContent = '100%';
    this.timeEl.textContent = this.cfg.timeLimitMs ? `${Math.round(this.cfg.timeLimitMs / 1000)}s` : '';
    this.render();
  }

  private currentShift(): ShiftUsed {
    const last = this.held[this.held.length - 1];
    return last === 'ShiftLeft' || last === 'ShiftRight' ? last : null;
  }

  private keyup(e: KeyboardEvent): void {
    const i = this.held.indexOf(e.code);
    if (i >= 0) this.held.splice(i, 1);
  }

  private keydown(e: KeyboardEvent): void {
    if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') {
      if (!this.held.includes(e.code)) this.held.push(e.code);
      return;
    }
    if (e.ctrlKey && e.key === 'Backspace' && !this.finished) {
      e.preventDefault();
      if (this.cap.deleteWord(performance.now())) this.render();
      return;
    }
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const target = e.target as HTMLElement | null;
    if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA') && (target as HTMLInputElement).type !== 'checkbox') return;
    if (e.key === 'Escape') {
      e.preventDefault();
      this.reset();
      return;
    }
    if (e.key === 'Tab') {
      e.preventDefault();
      this.hooks.onNext?.();
      return;
    }
    if (this.finished) return;
    if (PREVENT.has(e.key)) e.preventDefault();
    if (e.repeat) return;
    const r = this.cap.handle({
      key: e.key,
      code: e.code,
      t: performance.now(),
      shift: e.shiftKey ? (this.currentShift() ?? null) : null,
      capsLock: e.getModifierState?.('CapsLock') ?? false,
    });
    if (r === 'ignored') return;
    if (this.timer === undefined && this.cap.started) {
      this.startedAtWall = Date.now();
      this.timer = window.setInterval(() => this.tick(), 200);
    }
    this.render();
    if (r === 'done') this.finish();
  }

  private tick(): void {
    const now = performance.now();
    const el = this.cap.elapsedMs(now);
    const m = computeMetrics(this.cap.keystrokes, el);
    this.wpmEl.textContent = String(Math.round(m.wpm));
    this.accEl.textContent = `${(m.accuracy * 100).toFixed(0)}%`;
    if (this.cfg.timeLimitMs) {
      const left = Math.max(0, this.cfg.timeLimitMs - el);
      this.timeEl.textContent = `${Math.ceil(left / 1000)}s`;
      if (left <= 0) {
        this.cap.finish(now);
        this.finish();
      }
    }
  }

  private render(): void {
    const { pos, marks, firstErrors } = this.cap;
    for (let i = 0; i < this.spans.length; i++) {
      const s = this.spans[i] as HTMLSpanElement;
      const m = marks[i];
      let cls = 'ch';
      if (m === true) cls += firstErrors.has(i) ? ' ok fixed' : ' ok';
      else if (m === false) cls += ' err';
      if (i === pos) cls += ' cur';
      if (s.className !== cls) s.className = cls;
    }
    // Keep the current line as the 2nd visible line (the box shows 3 lines).
    // Spans are positioned relative to .text (position: relative), so offsetTop is box-relative.
    const cur = this.spans[Math.min(pos, this.spans.length - 1)];
    if (cur) {
      const lineH = parseFloat(getComputedStyle(this.textEl).lineHeight) || cur.offsetHeight;
      const target = Math.max(0, cur.offsetTop - lineH);
      if (target !== this.lastScroll) {
        this.lastScroll = target;
        this.textEl.scrollTop = target;
      }
    }
    this.startHint.style.visibility = this.cap.started ? 'hidden' : 'visible';
    this.kb.highlight(this.cfg.text[pos]);
  }

  private finish(): void {
    if (this.finished) return;
    this.finished = true;
    window.clearInterval(this.timer);
    this.tick();
    const durationMs = this.cap.elapsedMs(performance.now());
    const m = computeMetrics(this.cap.keystrokes, durationMs);
    const rec: SessionRecord = {
      uid: newUid(),
      kind: this.cfg.kind,
      label: this.cfg.label,
      startedAt: this.startedAtWall || Date.now(),
      durationMs,
      text: this.cfg.text,
      typedLength: this.cap.pos,
      keystrokes: this.cap.keystrokes,
      wpm: m.wpm,
      rawWpm: m.rawWpm,
      accuracy: m.accuracy,
      backspaces: this.cap.backspaces,
      ...(this.cfg.targetKeys ? { targetKeys: this.cfg.targetKeys } : {}),
      ...(this.cfg.groupId ? { groupId: this.cfg.groupId } : {}),
    };
    this.hooks.onComplete(rec);
  }
}
