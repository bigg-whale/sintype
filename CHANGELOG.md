# Changelog

Format: [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

## [0.10.0] - 2026-11-30

### Added
- Home page "Your weak keys" card (key, finger, weakness, improving marker) with a "Practice my weak keys" button (word drill + real-sentence drill + mini test); first-run card points to the Assessment.
- Lessons page shows the keys being targeted.
- Real sentences: 9,732 from 20 public-domain books, used in Quick test, the daily general test, sentence drills (weighted by weak-key density) and one per assessment test. Lazy-loaded chunk.
- Word list grown from ~1,400 to ~10,600 (SCOWL 10+20).
- Free cloud backup to a private GitHub Gist (auto after each session, restore/merge on start-up and on demand); nav indicator; `navigator.storage.persist()` request; storage usage shown on Data page.
- `scripts/build-corpus.mjs`, `src/storage/codec.ts` (compact gzip+base64 session encoding), `src/storage/gist.ts`; ADRs 0004, 0005.
- Tests: corpus validity, weighted sentence picking, codec round-trip, focus-key filtering (59 total).

### Fixed
- Drills were diluted by barely-weak keys (every scored key added weight, so common letters like "e" drowned out the real weak keys). Drills now focus on keys at least 40% as weak as the weakest (max 5).

## [0.9.0] - 2026-11-30

### Fixed
- Text box never scrolled past the 3rd line: span `offsetTop` is already relative to `.text` (position: relative) but `.text`'s own offset was subtracted. The test kept running on hidden lines while the keyboard still showed the next key. Current line is now kept as the 2nd visible line.
- A wrong final character ended the test in non-stop mode; it now has to be fixed first (Backspace clears it in place).
- Enter while a nav link still had focus could navigate away and reset the test; focus is cleared when a test starts.
- An IndexedDB save failure left the sequence stuck with no result card; the card now shows with a warning.

### Added
- Result card: large "Enter ↵ Next: <step>" prompt; multi-step sessions auto-continue after 5 s (Space pauses, Esc retries). Quick test button reads "New test".
- "Start typing" hint until the first key (timer starts on first key).
- Ctrl+Backspace deletes back to the start of the word (non-stop mode).
- 2 regression tests (wrong final char, Ctrl+Backspace); 46 total.

## [0.8.0] - 2026-11-29

### Changed
- Hands are now see-through outlines drawn over the keyboard (typing-tutor style): fingertips rest on the home row, thumbs on Space, wrists fade out below. Translucent fill keeps key letters readable. The active finger is tinted in its finger colour and glides onto the target key; for capitals the opposite pinky reaches the near end of Shift.

### Added
- "Hands: On/Off" and "Keyboard: On/Off" toggle buttons on the test screen (remembered per browser).

## [0.7.0] - 2026-11-29

### Changed
- Hands redrawn as illustrated hands (palm, tapered fingers, nails, knuckles, thumbs) in a panel **below** the keyboard instead of an overlay, so key letters are never covered. The active finger lights up in its finger colour, tilts/stretches toward the target key relative to its home key (computed from layout key units), and taps; the opposite pinky reaches for Shift on capitals.

## [0.6.0] - 2026-11-29

### Added
- Animated hands overlay on the test-screen keyboard (`src/ui/hands.ts`): fingertips rest on the home row; the finger for the next key glides to it and lights up in its finger colour; the opposite pinky glides to Shift for capitals. "Hands" toggle (default on, remembered in localStorage). Respects `prefers-reduced-motion` for the tap pulse.

### Changed
- Finger text label above the keyboard made smaller (hands are now the primary cue).

## [0.5.0] - 2026-11-29

All SPEC build phases delivered in one change, at the user's request (overrides the SPEC's stop-after-each-phase rule).

### Added
- Phase 1: test screen (dark monospace, current char underlined, errors red, live WPM/accuracy, stop-on-error, Esc restart, Tab next); keystroke capture per SPEC §1; IndexedDB storage of raw keystrokes; finger map; on-screen keyboard with finger colours, next-key highlight, finger label and opposite-hand Shift highlight.
- Phase 2: stats engine (EW-weighted weakness score, bigrams, confusion pairs, same-hand Shift, per-finger stats, confidence); 10-test assessment with guaranteed 25+ occurrences per key; assessment report.
- Phase 3: heatmap keyboard mode; finger view.
- Phase 4: adaptive lessons (isolation, bigram, word, sentence) each followed by a mini test; "improving" key state; daily session.
- Phase 5: progress charts (canvas), per-key detail page, session history, JSON export/import.
- GitHub Pages deployment via GitHub Actions (SHA-pinned actions).
- 44 Vitest unit tests covering capture, metrics, stats, generation, lessons and storage.
