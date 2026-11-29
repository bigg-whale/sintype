# API (module contracts)

- last_verified: initial commit / 2026-11-29

No HTTP surface. Contracts of the exported modules:

## engine/capture
`new Capture(text, stopOnError)`; `handle(KeyInput): 'ignored'|'typed'|'error-blocked'|'backspace'|'done'`.
- Pre: `key` is `KeyboardEvent.key`; only single-char keys and `Backspace` are processed.
- Post: one `Keystroke` per processed char key; `latency` null for first key or > `PAUSE_MS` (2000).
- Backspace: counted; in non-stop mode clears a blocked final error in place, otherwise moves back one.
- A wrong keystroke on the final position returns `error-blocked` in both modes.
- `deleteWord(t)` (Ctrl+Backspace): moves back to the word start in non-stop mode; counted as a backspace.
- `finish(t)` force-ends (time limit).

## engine/metrics
`computeMetrics(keystrokes, elapsedMs) → {wpm, rawWpm, accuracy}` (net = first-attempt-correct/5/min). `median`, `weightedMedian` return null on empty input.

## engine/stats
- `analyze(sessions) → Analysis`: keys (sorted weakest first, weakness null below 20 samples), bigrams (≥15 samples, letters/punctuation, no space), confusions, fingers, sameHandShift, shiftedChars, capsLockCapitals, overallMedian.
- `weaknessScore(errorRate, slowness)` = `0.6·clamp(err/0.10) + 0.4·clamp((slow−0.8)/1.0)` (ADR 0003).
- `sessionWeights(n)`: `0.5^((n−1−i)/5)`.
- `weaknessTimeline(sessions, codes, maxPoints=40)`; `evaluateMini(session, targets, overallMedian) → Map<code, boolean|undefined>` (undefined below 3 samples).

## engine/generate
All take an `Rng`. `assessmentTexts(rng, numbers)` → 10 strings; guarantee: every `assessmentKeys(numbers)` code ≥25 and ≥25 capitals (tested over seeds). `isolationDrill(rng, code)` throws for Space. `bigramDrill(rng, bigrams)` throws on empty. `wordDrill`, `sentenceTest`, `miniTest`, `warmupText`, `generalTest`.

## engine/lessons
`buildLesson(type, rng, analysis, keyStates) → Step[] | null` (null when no scored key). `dailySession(...) → Step[]`. `effectiveWeakness` halves improving keys and excludes Space.

## storage/db
`openStore(name?)`, `saveSession`, `allSessions` (oldest first), `allKeyStates`, `setKeyState`, `getSetting/setSetting`, `exportAll`, `parseExport(json)` (throws `Error` with a user-readable reason), `importAll(db, file) → number added` (de-duplicated by `uid`).
