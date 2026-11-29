# TESTING

- last_verified: initial commit / 2026-11-29 (46 tests passing)

## Strategy
- Unit tests (Vitest, Node environment) for all engine logic and storage (`fake-indexeddb`).
- `tests/helpers.ts#simulate` drives the real `Capture` to build realistic sessions (errors, Backspace fixes, latencies, Shift side).
- Generator guarantees are tested over several seeds (assessment coverage, word-drill 60/40 ratio within ±5%).
- UI is not unit-tested; covered by the manual smoke checklist below.

## Run
`npm test` (unit) · `npm run check` (types + tests + build; CI runs this).

## Manual smoke checklist
1. Assessment: start, type a test, result card appears, Enter continues; after 10 tests the report shows weakest keys, bigrams, fingers, confusions, Shift count.
2. Test screen: text scrolls so the cursor stays on the 2nd line through a full test; errors red, current char underlined, next key and finger label highlighted, Shift highlight for capitals; Esc restarts; stop-on-error blocks.
3. Daily/Lessons: require scored keys; mini test shows improving / not yet.
4. Progress, History, Key detail render; Export then Import reports 0 new sessions.

## Known gaps
UI behaviour with real human typing was smoke-tested with synthetic key events only (UNKNOWN for real-device edge cases such as IME or non-US layouts).
