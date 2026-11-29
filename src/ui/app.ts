/**
 * Application shell: hash router, views, and step sequencing for the
 * assessment, lessons and daily session.
 */
import { FINGER_LABEL, fingerForCode } from '../data/fingerMap';
import { keyForChar, keyLabel } from '../data/layout';
import { assessmentTexts, generalTest } from '../engine/generate';
import { type LessonType, type Step, buildLesson, dailySession, effectiveWeakness, focusKeys, topWeak, weakKeyPractice } from '../engine/lessons';
import { loadSentences } from '../data/sentences';
import { type GistConfig, backup as gistBackup, connect as gistConnect, gistUrl, restore as gistRestore } from '../storage/gist';
import { monthKey } from '../storage/codec';
import { median } from '../engine/metrics';
import { createRng } from '../engine/rng';
import { type Analysis, analyze, confusionsForKey, evaluateMini, weaknessTimeline, weakestKeys } from '../engine/stats';
import type { KeyState, SessionRecord } from '../engine/types';
import {
  type DB,
  allKeyStates,
  allSessions,
  exportAll,
  getSetting,
  importAll,
  newUid,
  parseExport,
  saveSession,
  setKeyState,
  setSetting,
} from '../storage/db';
import { lineChart } from './charts';
import { fixed, h, ms, pct, showChar } from './dom';
import { FINGER_COLOR } from './keyboard';
import { confidenceBadge, confusionNote, fullReport, heatMap } from './report';
import { TestScreen } from './testScreen';

interface State {
  db: DB;
  sessions: SessionRecord[];
  keyStates: KeyState[];
  numbers: boolean;
}

const SERIES_COLORS = ['#e06c75', '#e5a050', '#d7c55a', '#7fc06b', '#4fb7a8', '#5c9ee6', '#a27be0', '#d36fc0'];

export class App {
  private readonly root: HTMLElement;
  private readonly main = h('main', { class: 'main' });
  private st!: State;
  private cleanup: (() => void) | null = null;
  private cachedAnalysis: { n: number; a: Analysis } | null = null;
  /** Real-sentence corpus, loaded lazily (undefined until loaded). */
  private sentences: readonly string[] | undefined;
  private gist: GistConfig | null = null;
  private readonly syncEl = h('a', { href: '#/data', class: 'sync' });
  private pendingMonths = new Set<string>();
  private syncTimer: number | undefined;

  constructor(root: HTMLElement) {
    this.root = root;
  }

  async start(db: DB): Promise<void> {
    this.st = {
      db,
      sessions: await allSessions(db),
      keyStates: await allKeyStates(db),
      numbers: await getSetting(db, 'numbers', false),
    };
    this.gist = await getSetting<GistConfig | null>(db, 'gist', null);
    void loadSentences().then((x) => (this.sentences = x)).catch(() => undefined);
    // Ask the browser not to evict our IndexedDB data under storage pressure.
    void navigator.storage?.persist?.().catch(() => false);
    const nav = h(
      'nav',
      { class: 'nav' },
      h('a', { href: '#/', class: 'brand' }, 'SinType'),
      ...[
        ['#/daily', 'Daily'],
        ['#/assessment', 'Assessment'],
        ['#/lessons', 'Lessons'],
        ['#/practice', 'Test'],
        ['#/report', 'Report'],
        ['#/progress', 'Progress'],
        ['#/history', 'History'],
        ['#/data', 'Data'],
      ].map(([href, t]) => h('a', { href: href as string }, t as string)),
      this.syncEl,
    );
    this.root.replaceChildren(nav, this.main);
    window.addEventListener('hashchange', () => this.route());
    this.route();
    this.paintSync();
    if (this.gist) void this.pullFromCloud();
  }

  // -------------------------------------------------------------- cloud backup

  private paintSync(text?: string, bad = false): void {
    if (!this.gist) {
      this.syncEl.textContent = '⚠ not backed up';
      this.syncEl.className = 'sync bad';
      this.syncEl.title = 'Data is only in this browser. Click to set up free cloud backup.';
      return;
    }
    this.syncEl.textContent = text ?? (this.gist.lastBackup ? '☁ backed up' : '☁ connected');
    this.syncEl.className = bad ? 'sync bad' : 'sync';
    this.syncEl.title = this.gist.lastBackup ? `Last backup ${new Date(this.gist.lastBackup).toLocaleString()}` : 'Cloud backup connected';
  }

  /** Merges cloud sessions not present locally (other devices / restored browser). */
  private async pullFromCloud(): Promise<number> {
    if (!this.gist) return 0;
    this.paintSync('☁ syncing…');
    try {
      const remote = await gistRestore(this.gist);
      const added = await importAll(this.st.db, { format: 'sintype-export', version: 1, exportedAt: '', sessions: remote.sessions, keyState: remote.keyState });
      if (added > 0) {
        this.st.sessions = await allSessions(this.st.db);
        this.st.keyStates = await allKeyStates(this.st.db);
      }
      // Local sessions the cloud lacks (e.g. typed before connecting) are uploaded.
      const remoteIds = new Set(remote.sessions.map((x) => x.uid));
      for (const x of this.st.sessions) if (!remoteIds.has(x.uid)) this.pendingMonths.add(monthKey(x.startedAt));
      if (this.pendingMonths.size) await this.flushBackup();
      else this.paintSync();
      return added;
    } catch (e) {
      this.paintSync('☁ sync failed', true);
      throw e;
    }
  }

  private scheduleBackup(startedAt: number): void {
    if (!this.gist) return;
    this.pendingMonths.add(monthKey(startedAt));
    window.clearTimeout(this.syncTimer);
    this.syncTimer = window.setTimeout(() => void this.flushBackup().catch(() => undefined), 2000);
  }

  private async flushBackup(): Promise<void> {
    if (!this.gist) return;
    const months = [...this.pendingMonths];
    this.pendingMonths.clear();
    this.paintSync('☁ saving…');
    try {
      await gistBackup(this.gist, this.st.sessions, this.st.keyStates, months.length ? months : undefined);
      this.gist = { ...this.gist, lastBackup: Date.now() };
      await setSetting(this.st.db, 'gist', this.gist);
      this.paintSync();
    } catch (e) {
      for (const m of months) this.pendingMonths.add(m);
      this.paintSync('☁ backup failed', true);
      throw e;
    }
  }

  private analysis(): Analysis {
    if (!this.cachedAnalysis || this.cachedAnalysis.n !== this.st.sessions.length) {
      this.cachedAnalysis = { n: this.st.sessions.length, a: analyze(this.st.sessions) };
    }
    return this.cachedAnalysis.a;
  }

  private show(...nodes: (Node | null)[]): void {
    this.cleanup?.();
    this.cleanup = null;
    this.main.replaceChildren(...nodes.filter((n): n is Node => n !== null));
    window.scrollTo(0, 0);
  }

  private route(): void {
    const hash = location.hash.replace(/^#\/?/, '');
    const [view, arg] = hash.split('/');
    for (const a of this.root.querySelectorAll('nav a')) {
      a.classList.toggle('active', a.getAttribute('href') === `#/${view ?? ''}` && view !== '');
    }
    switch (view) {
      case 'daily': return this.viewDaily();
      case 'assessment': return this.viewAssessment();
      case 'lessons': return this.viewLessons();
      case 'practice': return this.viewPractice();
      case 'report': return this.viewReport();
      case 'progress': return this.viewProgress();
      case 'history': return this.viewHistory();
      case 'key': return this.viewKey(decodeURIComponent(arg ?? ''));
      case 'data': return this.viewData();
      default: return this.viewHome();
    }
  }

  private gotoKey = (code: string) => {
    location.hash = `#/key/${encodeURIComponent(code)}`;
  };

  // -------------------------------------------------------------- persistence

  private async record(s: SessionRecord): Promise<void> {
    await saveSession(this.st.db, s);
    this.st.sessions.push(s);
    this.scheduleBackup(s.startedAt);
  }

  private async markKeys(results: Map<string, boolean | undefined>): Promise<void> {
    for (const [code, improving] of results) {
      if (improving === undefined) continue;
      const ks: KeyState = { code, improving, updatedAt: Date.now() };
      await setKeyState(this.st.db, ks);
      this.st.keyStates = [...this.st.keyStates.filter((k) => k.code !== code), ks];
      this.scheduleBackup(Date.now());
    }
  }

  // -------------------------------------------------------------- sequencing

  /**
   * Runs steps one after another. After each, a result card; Tab/Enter
   * continues, Esc retries. Tab during a step skips it.
   */
  private runSequence(
    title: string,
    steps: Step[],
    onDone: (done: SessionRecord[]) => void,
    opts: { lastLabel?: string } = {},
  ): void {
    const groupId = newUid();
    const done: SessionRecord[] = [];
    let i = 0;
    let screen: TestScreen | null = null;
    let cardKeys: ((e: KeyboardEvent) => void) | null = null;
    let countdown: number | undefined;
    const host = h('div', { class: 'sequence' });
    const header = h('div', { class: 'seq-header' });
    this.show(header, host);
    const clear = () => {
      screen?.destroy();
      screen = null;
      if (cardKeys) document.removeEventListener('keydown', cardKeys);
      cardKeys = null;
      window.clearInterval(countdown);
      countdown = undefined;
    };
    this.cleanup = clear;

    const runStep = () => {
      clear();
      this.cleanup = clear;
      if (i >= steps.length) {
        this.cleanup = null;
        onDone(done);
        return;
      }
      const step = steps[i] as Step;
      header.replaceChildren(h('h1', {}, title), h('div', { class: 'muted' }, `Step ${i + 1} of ${steps.length}`, step.timeLimitMs ? ` · ${step.timeLimitMs / 1000}s limit` : ''));
      screen = new TestScreen(
        { ...step, groupId },
        {
          onComplete: (s) => void complete(step, s),
          onNext: () => {
            i++;
            runStep();
          },
          heat: () => heatMap(this.analysis()),
        },
      );
      host.replaceChildren(screen.el);
    };

    const complete = async (step: Step, s: SessionRecord) => {
      let saveError: string | null = null;
      try {
        await this.record(s);
      } catch (e) {
        saveError = `Could not save this result: ${String(e)}`;
      }
      done.push(s);
      let miniNote: Node | null = null;
      if (step.kind === 'mini' && step.targetKeys) {
        const res = evaluateMini(s, step.targetKeys, this.analysis().overallMedian);
        await this.markKeys(res).catch(() => undefined);
        miniNote = h(
          'ul',
          {},
          [...res].map(([code, ok]) =>
            h('li', {}, `${showChar(keyLabel(code))}: `, ok === undefined ? 'too few samples' : ok ? h('b', { class: 'good' }, 'improving ✓ (share in later lessons drops)') : h('b', { class: 'bad' }, 'not yet (needs ≥96% accuracy at median speed)')),
          ),
        );
      }
      clear();
      this.cleanup = clear;
      const next = () => {
        i++;
        runStep();
      };
      const retry = () => runStep();
      const hasNext = i + 1 < steps.length;
      const nextLabel = hasNext ? `Next: ${(steps[i + 1] as Step).label}` : (opts.lastLabel ?? 'Finish');
      const AUTO_S = 5;
      let left = AUTO_S;
      const auto = h('div', { class: 'muted auto' });
      const stay = () => {
        window.clearInterval(countdown);
        countdown = undefined;
        auto.textContent = 'Auto-continue paused.';
      };
      if (hasNext) {
        auto.textContent = `Continuing in ${left}s… (Space to stay here)`;
        countdown = window.setInterval(() => {
          left--;
          if (left <= 0) next();
          else auto.textContent = `Continuing in ${left}s… (Space to stay here)`;
        }, 1000);
      }
      host.replaceChildren(
        h(
          'div',
          { class: 'card result' },
          h('div', { class: 'muted' }, step.label),
          h('div', { class: 'big' }, `${Math.round(s.wpm)} wpm · ${pct(s.accuracy)} accuracy`),
          h('div', { class: 'muted' }, `raw ${Math.round(s.rawWpm)} wpm · ${s.backspaces} backspaces · ${(s.durationMs / 1000).toFixed(1)}s`),
          saveError ? h('p', { class: 'bad' }, saveError) : null,
          miniNote,
          h('div', { class: 'press-enter' }, h('kbd', {}, 'Enter ↵'), ` ${nextLabel}`),
          hasNext ? auto : null,
          h('div', { class: 'row' }, h('button', { class: 'primary', onclick: next }, `${nextLabel} (Enter)`), h('button', { onclick: retry }, 'Retry (Esc)')),
        ),
      );
      cardKeys = (e: KeyboardEvent) => {
        if (e.key === 'Enter' || e.key === 'Tab') {
          e.preventDefault();
          next();
        } else if (e.key === 'Escape') {
          e.preventDefault();
          retry();
        } else if (e.key === ' ') {
          e.preventDefault();
          stay();
        }
      };
      document.addEventListener('keydown', cardKeys);
    };

    runStep();
  }

  // -------------------------------------------------------------- views

  private weakChips(codes: readonly string[]): HTMLElement[] {
    const a = this.analysis();
    return codes.map((code) => {
      const k = a.keys.find((x) => x.id === code);
      const f = fingerForCode(code);
      return h('a', { class: 'keychip', href: `#/key/${encodeURIComponent(code)}`, style: f ? `border-color:${FINGER_COLOR[f]}` : '' },
        h('b', {}, showChar(keyLabel(code))), ` ${f ? FINGER_LABEL[f] : ''}`, k?.weakness != null ? h('span', { class: 'muted' }, ` ${fixed(k.weakness)}`) : null,
        this.st.keyStates.some((x) => x.code === code && x.improving) ? h('span', { class: 'good' }, ' ↓ improving') : null);
    });
  }

  private startWeakPractice = () => {
    const steps = weakKeyPractice(createRng(), this.analysis(), this.st.keyStates, this.sentences);
    if (!steps) return this.needData();
    this.runSequence('Weak-key practice', steps, (done) => this.sessionSummary('Weak-key practice complete', done));
  };

  private viewHome(): void {
    const weak = topWeak(focusKeys(effectiveWeakness(this.analysis(), this.st.keyStates)), 5);
    const tests = this.st.sessions.filter((s) => s.kind === 'test' || s.kind === 'assessment');
    const last = tests[tests.length - 1];
    const weakCard = weak.length
      ? h(
          'div',
          { class: 'card hero' },
          h('h2', {}, 'Your weak keys'),
          h('p', {}, ...this.weakChips(weak)),
          h('p', { class: 'muted' }, 'Worked out from every keystroke you have typed (recent sessions count more). Drills below are built from these keys.'),
          h('div', { class: 'row' },
            h('button', { class: 'primary', onclick: this.startWeakPractice }, '▶ Practice my weak keys'),
            h('a', { class: 'button', href: '#/daily' }, 'Daily session (~12 min)'),
            h('a', { class: 'button', href: '#/report' }, 'Full report')),
        )
      : h(
          'div',
          { class: 'card hero' },
          h('h2', {}, 'Step 1: find your weak keys'),
          h('p', {}, 'Run the Assessment once (10 short tests, ~12 min). After that, the app knows your weak keys and builds every drill from them.'),
          h('div', { class: 'row' }, h('a', { class: 'button primary', href: '#/assessment' }, '▶ Start assessment')),
        );
    this.show(
      h('h1', {}, 'SinType'),
      h('p', { class: 'muted' }, 'Personal typing coach. Finds weak keys and fingers, then drills them.'),
      weakCard,
      h(
        'div',
        { class: 'cards' },
        h('a', { class: 'card link', href: '#/daily' }, h('h2', {}, 'Daily session'), h('p', {}, 'Warm-up, 3 weak-key lessons, 60 s test. ~12 min.')),
        h('a', { class: 'card link', href: '#/lessons' }, h('h2', {}, 'Lessons'), h('p', {}, 'Pick one drill for your weak keys.')),
        h('a', { class: 'card link', href: '#/practice' }, h('h2', {}, 'Quick test'), h('p', {}, '60 s of real sentences from classic books.')),
        h('a', { class: 'card link', href: '#/assessment' }, h('h2', {}, 'Assessment'), h('p', {}, 'Re-test every key (25+ times each).')),
      ),
      h(
        'div',
        { class: 'card' },
        h('h2', {}, 'Status'),
        h('p', {}, `${this.st.sessions.length} sessions recorded.`, last ? ` Last test: ${Math.round(last.wpm)} wpm, ${pct(last.accuracy)}.` : ''),
        this.gist ? null : h('p', { class: 'bad' }, '⚠ Your history is only stored in this browser. ', h('a', { href: '#/data' }, 'Set up free cloud backup →')),
      ),
    );
  }

  private viewPractice(): void {
    const run = () =>
      this.runSequence('Quick test', [
        { kind: 'test', label: 'General test (60 s)', text: generalTest(createRng(), 600, this.st.numbers, this.sentences), timeLimitMs: 60_000, stopOnError: false },
      ], () => run(), { lastLabel: 'New test' });
    run();
  }

  private viewAssessment(): void {
    const numbers = h('input', { type: 'checkbox' }) as HTMLInputElement;
    numbers.checked = this.st.numbers;
    numbers.addEventListener('change', () => {
      this.st.numbers = numbers.checked;
      void setSetting(this.st.db, 'numbers', numbers.checked);
    });
    const start = () => {
      const texts = assessmentTexts(createRng(), this.st.numbers, this.sentences);
      const steps: Step[] = texts.map((text, i) => ({ kind: 'assessment', label: `Assessment ${i + 1}/10`, text, stopOnError: false }));
      this.runSequence('Assessment', steps, (done) => {
        const a = analyze(done);
        this.show(
          h('h1', {}, 'Assessment report'),
          h('p', {}, h('a', { href: '#/report' }, 'Open the full report (all history) →')),
          fullReport(a, this.gotoKey),
        );
      });
    };
    this.show(
      h('h1', {}, 'Assessment'),
      h('p', {}, '10 tests of about 60 seconds each. Real English words and pangram sentences, with capitals and , . ; \' / - punctuation. Every key appears at least 25 times across the set.'),
      h('p', { class: 'muted' }, 'Type naturally; do not fix mistakes unless you would normally. Tab skips a test, Esc restarts it.'),
      h('label', {}, numbers, ' Include numbers'),
      h('div', { class: 'row' }, h('button', { class: 'primary', onclick: start }, 'Start assessment')),
    );
  }

  private needData(): boolean {
    if (weakestKeys(this.analysis(), 1).length > 0) return false;
    this.show(
      h('h1', {}, 'Not enough data yet'),
      h('p', {}, 'Adaptive lessons need keys with 20+ samples. Run the assessment first.'),
      h('a', { class: 'button primary', href: '#/assessment' }, 'Go to assessment'),
    );
    return true;
  }

  private viewDaily(): void {
    if (this.needData()) return;
    const start = () => {
      const steps = dailySession(createRng(), this.analysis(), this.st.keyStates, this.st.numbers, this.sentences);
      this.runSequence('Daily session', steps, (done) => this.sessionSummary('Daily session complete', done));
    };
    const weak = topWeak(focusKeys(effectiveWeakness(this.analysis(), this.st.keyStates)), 3);
    this.show(
      h('h1', {}, 'Daily session'),
      h('p', {}, '2 min warm-up → isolation, bigram and sentence lessons (each with a mini test) → 60 s general test. About 12 minutes.'),
      h('p', {}, 'Today\'s target keys: ', weak.map((c) => showChar(keyLabel(c))).join('  ')),
      h('button', { class: 'primary', onclick: start }, 'Start daily session'),
    );
  }

  private sessionSummary(title: string, done: SessionRecord[]): void {
    this.show(
      h('h1', {}, title),
      h(
        'table',
        { class: 'grid' },
        h('thead', {}, h('tr', {}, ['Step', 'WPM', 'Accuracy'].map((t) => h('th', {}, t)))),
        h('tbody', {}, done.map((s) => h('tr', {}, h('td', {}, s.label), h('td', {}, String(Math.round(s.wpm))), h('td', {}, pct(s.accuracy))))),
      ),
      h('p', {}, h('a', { href: '#/report' }, 'See the updated report →'), '  ', h('a', { href: '#/progress' }, 'Progress →')),
    );
  }

  private viewLessons(): void {
    if (this.needData()) return;
    const types: [LessonType, string, string][] = [
      ['isolation', 'Isolation drill', 'Your weakest key with its home-row neighbours, 30 s, stop on error.'],
      ['bigram', 'Bigram drill', 'Weakest bigrams repeated inside short real words.'],
      ['word', 'Word drill', '~60% words with weak keys, 40% normal words.'],
      ['sentence', 'Sentence test', 'Real sentences from classic books, picked because they contain your weak keys.'],
    ];
    const run = (t: LessonType, name: string) => {
      const steps = buildLesson(t, createRng(), this.analysis(), this.st.keyStates, this.sentences);
      if (!steps) return this.needData();
      this.runSequence(name, steps, (done) => this.sessionSummary(`${name} complete`, done));
    };
    const weak = topWeak(focusKeys(effectiveWeakness(this.analysis(), this.st.keyStates)), 3);
    this.show(
      h('h1', {}, 'Lessons'),
      h('p', {}, 'Targeting your weakest keys: ', ...this.weakChips(weak)),
      h('p', { class: 'muted' }, 'Each lesson ends with a mini test on the same keys. ≥96% accuracy at your median speed marks a key "improving".'),
      h('div', { class: 'cards' }, types.map(([t, name, desc]) => h('button', { class: 'card link', onclick: () => run(t, name) }, h('h2', {}, name), h('p', {}, desc)))),
    );
  }

  private viewReport(): void {
    this.show(h('h1', {}, 'Report'), fullReport(this.analysis(), this.gotoKey));
  }

  private viewProgress(): void {
    const ss = this.st.sessions;
    const scoreable = ss.filter((s) => ['test', 'assessment', 'warmup', 'sentence', 'word'].includes(s.kind));
    const top = weakestKeys(this.analysis(), 8).map((k) => k.id);
    const timeline = weaknessTimeline(ss, top);
    this.show(
      h('h1', {}, 'Progress'),
      lineChart([{ label: 'WPM', color: '#5c9ee6', points: scoreable.map((s) => ({ x: s.startedAt, y: s.wpm })) }], { title: 'WPM (tests, warm-ups, word and sentence drills)', yMin: 0 }),
      lineChart([{ label: 'Accuracy', color: '#7fc06b', points: scoreable.map((s) => ({ x: s.startedAt, y: s.accuracy * 100 })) }], { title: 'Accuracy %', yMax: 100, yFormat: (v) => `${v.toFixed(0)}%` }),
      lineChart(
        top.map((code, i) => ({ label: showChar(keyLabel(code)), color: SERIES_COLORS[i % SERIES_COLORS.length] as string, points: timeline.map((p) => ({ x: p.t, y: p.values[code] ?? null })) })),
        { title: 'Weakness of current top-8 weak keys (lower is better)', yMin: 0, yMax: 1, yFormat: (v) => v.toFixed(2) },
      ),
    );
  }

  private viewHistory(): void {
    const rows = [...this.st.sessions].reverse();
    this.show(
      h('h1', {}, 'History'),
      rows.length === 0
        ? h('p', { class: 'muted' }, 'No sessions yet.')
        : h(
            'table',
            { class: 'grid' },
            h('thead', {}, h('tr', {}, ['Date', 'Kind', 'Label', 'WPM', 'Raw', 'Accuracy', 'Chars', 'Time'].map((t) => h('th', {}, t)))),
            h(
              'tbody',
              {},
              rows.map((s) =>
                h('tr', {}, h('td', {}, new Date(s.startedAt).toLocaleString()), h('td', {}, s.kind), h('td', {}, s.label), h('td', {}, String(Math.round(s.wpm))), h('td', {}, String(Math.round(s.rawWpm))), h('td', {}, pct(s.accuracy)), h('td', {}, String(s.typedLength)), h('td', {}, `${(s.durationMs / 1000).toFixed(0)}s`)),
              ),
            ),
          ),
    );
  }

  private viewKey(code: string): void {
    const a = this.analysis();
    const k = a.keys.find((x) => x.id === code);
    const finger = fingerForCode(code);
    const timeline = weaknessTimeline(this.st.sessions, [code]);
    const perSession = this.st.sessions
      .map((s) => {
        const ks = s.keystrokes.filter((x) => x.first && keyForChar(x.expected)?.code === code);
        const lat = ks.filter((x) => x.correct && x.latency !== null).map((x) => x.latency as number);
        return { t: s.startedAt, n: ks.length, err: ks.filter((x) => !x.correct).length, med: median(lat) };
      })
      .filter((r) => r.n > 0);
    const state = this.st.keyStates.find((s) => s.code === code);
    this.show(
      h('h1', {}, `Key ${showChar(keyLabel(code))}`, finger ? h('span', { class: 'muted', style: `color:${FINGER_COLOR[finger]}` }, ` · ${FINGER_LABEL[finger]}`) : null),
      k
        ? h(
            'div',
            { class: 'card' },
            h('p', {}, `Attempts: ${k.attempts} · errors: ${k.errors} · error rate (weighted): ${pct(k.errorRate)} · median latency: ${ms(k.medianLatency)} · slowness: ${fixed(k.slowness)}`),
            h('p', {}, 'Weakness: ', k.weakness === null ? 'not enough data' : fixed(k.weakness), ' ', confidenceBadge(k.confidence, k.attempts), state ? ` · ${state.improving ? 'improving' : 'not improving yet'}` : ''),
          )
        : h('p', { class: 'muted' }, 'No data for this key yet.'),
      lineChart([{ label: 'weakness', color: '#e06c75', points: timeline.map((p) => ({ x: p.t, y: p.values[code] ?? null })) }], { title: 'Weakness trend', yMin: 0, yMax: 1, yFormat: (v) => v.toFixed(2) }),
      lineChart(
        [
          { label: 'error rate %', color: '#e5a050', points: perSession.map((r) => ({ x: r.t, y: (100 * r.err) / r.n })) },
        ],
        { title: 'Error rate per session (%)', yMin: 0, yFormat: (v) => `${v.toFixed(0)}%` },
      ),
      h('h2', {}, 'Common confusions'),
      (() => {
        const cs = confusionsForKey(a, code).slice(0, 10);
        return cs.length
          ? h('ul', {}, cs.map((c) => h('li', {}, `expected ${showChar(c.expected)}, typed ${showChar(c.typed)} × ${c.count}  `, h('span', { class: 'muted' }, confusionNote(c.expected, c.typed)))))
          : h('p', { class: 'muted' }, 'None recorded.');
      })(),
    );
  }

  private viewData(): void {
    const status = h('p', { class: 'muted' });
    const doExport = async () => {
      const data = await exportAll(this.st.db);
      const blob = new Blob([JSON.stringify(data)], { type: 'application/json' });
      const a = h('a', { href: URL.createObjectURL(blob), download: `sintype-${new Date().toISOString().slice(0, 10)}.json` });
      a.click();
      URL.revokeObjectURL(a.href);
      status.textContent = `Exported ${data.sessions.length} sessions.`;
    };
    const file = h('input', { type: 'file', accept: 'application/json,.json' }) as HTMLInputElement;
    file.addEventListener('change', async () => {
      const f = file.files?.[0];
      if (!f) return;
      try {
        const parsed = parseExport(await f.text());
        const added = await importAll(this.st.db, parsed);
        this.st.sessions = await allSessions(this.st.db);
        this.st.keyStates = await allKeyStates(this.st.db);
        for (const x of parsed.sessions) this.scheduleBackup(x.startedAt);
        status.textContent = `Imported ${added} new sessions (${parsed.sessions.length - added} already present).`;
      } catch (e) {
        status.textContent = `Import failed: ${(e as Error).message}`;
      }
      file.value = '';
    });
    const numbers = h('input', { type: 'checkbox' }) as HTMLInputElement;
    numbers.checked = this.st.numbers;
    numbers.addEventListener('change', () => {
      this.st.numbers = numbers.checked;
      void setSetting(this.st.db, 'numbers', numbers.checked);
    });

    const persistEl = h('p', { class: 'muted' }, 'Checking browser storage…');
    void (async () => {
      const persisted = (await navigator.storage?.persisted?.()) ?? false;
      const est = await navigator.storage?.estimate?.();
      const used = est?.usage !== undefined ? ` · using ${(est.usage / 1e6).toFixed(1)} MB` : '';
      persistEl.textContent = persisted
        ? `✓ Browser storage is marked persistent (won't be auto-cleared for space)${used}.`
        : `Browser storage is not marked persistent; the browser may clear it under storage pressure${used}. Cloud backup protects you either way.`;
    })();

    const cloud = h('div', { class: 'card' });
    const cloudStatus = h('p', { class: 'muted' });
    const renderCloud = () => {
      if (this.gist) {
        const g = this.gist;
        cloud.replaceChildren(
          h('h2', {}, '☁ Cloud backup: on'),
          h('p', {}, `Connected to GitHub as ${g.login}. Every session is saved automatically to a private gist. `, h('a', { href: gistUrl(g), target: '_blank', rel: 'noopener' }, 'View backup gist')),
          h('p', { class: 'muted' }, g.lastBackup ? `Last backup: ${new Date(g.lastBackup).toLocaleString()}` : 'No backup yet.'),
          h('div', { class: 'row' },
            h('button', { class: 'primary', onclick: async () => {
              cloudStatus.textContent = 'Backing up…';
              try { await gistBackup(g, this.st.sessions, this.st.keyStates); this.gist = { ...g, lastBackup: Date.now() }; await setSetting(this.st.db, 'gist', this.gist); this.paintSync(); cloudStatus.textContent = `Backed up ${this.st.sessions.length} sessions.`; renderCloud(); }
              catch (e) { cloudStatus.textContent = `Backup failed: ${(e as Error).message}`; }
            } }, 'Back up now'),
            h('button', { onclick: async () => {
              cloudStatus.textContent = 'Restoring…';
              try { const added = await this.pullFromCloud(); cloudStatus.textContent = `Restored ${added} sessions from the cloud.`; }
              catch (e) { cloudStatus.textContent = `Restore failed: ${(e as Error).message}`; }
            } }, 'Restore from cloud'),
            h('button', { onclick: async () => {
              if (!confirm('Disconnect cloud backup on this browser? Your gist and local data are kept.')) return;
              this.gist = null; await setSetting(this.st.db, 'gist', null); this.paintSync(); renderCloud();
            } }, 'Disconnect')),
          cloudStatus,
        );
        return;
      }
      const tokenIn = h('input', { type: 'password', placeholder: 'paste token (ghp_…)', class: 'token', autocomplete: 'off', spellcheck: 'false' }) as HTMLInputElement;
      cloud.replaceChildren(
        h('h2', {}, '☁ Free cloud backup (GitHub)'),
        h('p', {}, 'Saves every session to a private gist in your own GitHub account, free. Survives clearing the browser, and restores on any device. Nothing is sent anywhere else.'),
        h('ol', {},
          h('li', {}, h('a', { href: 'https://github.com/settings/tokens/new?scopes=gist&description=SinType%20backup', target: '_blank', rel: 'noopener' }, 'Open GitHub: new token'), ' (sign in; the "gist" box is already ticked).'),
          h('li', {}, 'Set Expiration to "No expiration", click "Generate token", and copy it.'),
          h('li', {}, 'Paste it here and press Connect. Only use this on your own computer.')),
        h('div', { class: 'row' }, tokenIn, h('button', { class: 'primary', onclick: async () => {
          const token = tokenIn.value.trim();
          if (!token) return;
          cloudStatus.textContent = 'Connecting…';
          try {
            this.gist = await gistConnect(token);
            await setSetting(this.st.db, 'gist', this.gist);
            const added = await this.pullFromCloud();
            if (!this.gist.lastBackup) await this.flushBackup().catch(() => undefined);
            cloudStatus.textContent = `Connected. ${added ? `Restored ${added} sessions from an earlier backup. ` : ''}Backup is on.`;
            renderCloud();
          } catch (e) {
            this.gist = null;
            cloudStatus.textContent = `Could not connect: ${(e as Error).message}`;
          }
        } }, 'Connect')),
        cloudStatus,
      );
    };
    renderCloud();

    this.show(
      h('h1', {}, 'Data'),
      cloud,
      h('h2', {}, 'This browser'),
      persistEl,
      h('p', {}, 'Manual backup file (works offline too). Import merges sessions without duplicates.'),
      h('div', { class: 'row' }, h('button', { onclick: () => void doExport() }, 'Export JSON'), h('label', { class: 'button' }, 'Import JSON', file)),
      status,
      h('h2', {}, 'Settings'),
      h('label', {}, numbers, ' Include numbers in assessment and tests'),
    );
  }
}
