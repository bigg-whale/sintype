# PROJECT_MAP

- last_verified: initial commit / 2026-11-29

## Purpose
Single-user typing coach (SPEC.md). Browser-only SPA; no backend, no network calls, no LLM.

## Tree
```
index.html               Vite entry HTML
src/main.ts              Bootstrap: opens IndexedDB, starts App
src/data/                Static data: fingerMap.ts (code→finger, Shift rule), layout.ts (ANSI rows, char→key), words.ts
src/engine/              Pure logic, no DOM: types, capture, metrics, rng, stats, generate, lessons
src/storage/db.ts        idb wrapper: sessions, keyState, settings; export/import
src/storage/codec.ts     compact gzip+base64 session encoding (cloud backup)
src/storage/gist.ts      GitHub Gist backup client (only network code)
src/data/sentences.*     9.7k public-domain sentences (lazy chunk); words-common.json = SCOWL 10+20
scripts/build-corpus.mjs offline corpus builder (needs downloaded sources)
src/ui/                  DOM: app (router + views + step sequencing), testScreen, keyboard, hands (see-through hand outlines over the keyboard), report, charts, dom helper, styles.css
tests/                   Vitest suites (+ helpers.ts keystroke simulator)
.github/workflows/       deploy.yml: check + GitHub Pages deploy
docs/                    This documentation set
```

## Entry points and commands
- Dev: `npm run dev`. Gate: `npm run check`. Tests: `npm test`.
- Routes (hash): `#/`, `#/daily`, `#/assessment`, `#/lessons`, `#/practice`, `#/report`, `#/progress`, `#/history`, `#/key/<KeyboardEvent.code>`, `#/data`.

## Conventions
- Keys are identified by `KeyboardEvent.code` (physical key), never by character. Capitals map to the same key as their lowercase.
- `src/engine` must stay DOM-free so it is unit-testable in Node.
- UI writes text with `textContent` only (`h()` helper); no `innerHTML`.
- Generators take an `Rng` (seeded in tests).

## Invariants
- Stats count only `first === true` keystrokes; a Backspace-fixed error remains an error.
- `latency` is null for the first keystroke of a test and for gaps > 2000 ms.
- Raw keystrokes are stored per session; any score can be recomputed from them.
- Weakness is null below 20 samples (keys) / 15 (bigrams).

## Gotchas
- Drills use `focusKeys()`: only keys ≥40% as weak as the weakest; do not weight by all scored keys.
- Some source files may have CRLF endings from git autocrlf; patch scripts should normalise.
- `localStorage` holds only the per-viewer `sintype.hands` / `sintype.keyboard` toggles; all real data is in IndexedDB.
- IndexedDB is per origin: localhost and the GitHub Pages site hold separate histories.
- `vite.config.ts` uses `base: './'` so the build works under `/<repo>/`.
- A wrong final character never ends a test (must be fixed), in both modes.
- `.text` is `position: relative`: span `offsetTop` is box-relative; scrolling relies on this.

## Glossary
- **First attempt**: the first keystroke aimed at a text position.
- **Slowness**: key median latency / overall median latency.
- **Improving**: key state set by a mini test (≥96% accuracy, median ≤ overall median); halves the key's lesson weight.
