# SinType — Personal Typing Coach

## Goal
A personal typing trainer that only I use. It runs lots of tests, works out which keys and fingers are weak (the pinky keys in particular), shows the correct finger for every key, and then builds lessons and tests aimed at those weak keys. It keeps tracking progress over time.

My current speed is about 50–60 WPM. Speed isn't the main issue. Accuracy and hesitation on certain keys are, mostly the pinky keys.

## Tech constraints
- Frontend only: **Vite + TypeScript + vanilla DOM** (no React, no backend, no login).
- Runs locally with `npm install && npm run dev`.
- All data lives in **IndexedDB** (use the `idb` package). Add **Export / Import JSON** so my history can be backed up.
- No LLM or API calls. The "AI" part is statistics plus adaptive text generation, all in code.
- Keep the code modular: `src/engine/` (stats, generation), `src/ui/`, `src/data/` (word lists, finger map), `src/storage/`.
- Write unit tests (Vitest) for the stats and generation engine.

## 1. Keystroke capture (the most important part)
For every keystroke, record:
- `expected` char, `typed` char, `event.code` (physical key), timestamp (`performance.now()`)
- `correct` (bool, first attempt only; a fix with Backspace still counts as an error)
- `latency` = time since the previous keystroke
- `prevChar` (for bigram stats)
- whether Shift was used, and which Shift (`ShiftLeft` / `ShiftRight`)

Rules:
- Ignore the first keystroke of each test for latency, since it includes reaction time.
- Discard latencies over 2000 ms as pauses rather than slowness.
- Store raw keystrokes per session so stats can be recomputed later if the formulas change.

## 2. Finger map
Standard touch-typing assignment on a QWERTY layout:
- **L pinky:** ` 1 q a z, Tab, Caps, LShift
- **L ring:** 2 w s x
- **L middle:** 3 e d c
- **L index:** 4 5 r t f g v b
- **R index:** 6 7 y u h j n m
- **R middle:** 8 i k ,
- **R ring:** 9 o l .
- **R pinky:** 0 - = p [ ] \ ; ' / Enter, Backspace, RShift
- **Thumbs:** Space

Shift rule: capitals should use the **opposite-hand Shift** (for "P", LShift + right pinky). Flag same-hand Shift use as a technique error.

## 3. On-screen keyboard
- Render a QWERTY keyboard under the text. Colour each key by its finger, using 8 distinct colours plus one for the thumbs.
- Highlight the next key to press and show a label like "R pinky".
- Add a toggle for a **heatmap mode** that colours keys by weakness score (green → red).
- Add a **finger view**: 10 bars showing accuracy and average speed per finger.

## 4. Diagnostic phase ("Assessment")
- 10 tests of about 60 seconds each, chosen so **every key appears at least 25 times** over the set (include capitals, common punctuation `, . ; ' / -`, and an optional numbers toggle).
- Use real English words plus pangram-style sentences. Don't use random gibberish for the assessment.
- After the set, show a report:
  - Top 8 weakest keys and top 10 weakest bigrams
  - Per-finger stats
  - **Confusion pairs**: which key I hit instead of the right one (for example, `;` typed when `p` was expected means a pinky reach problem)
  - Same-hand Shift count

## 5. Weakness score
For each key (and each bigram with at least 15 samples):
```
errorRate  = errors / attempts
slowness   = median latency of key / my overall median latency
weakness   = 0.6 * normalize(errorRate) + 0.4 * normalize(slowness)
```
- Only score keys with at least 20 samples. Mark the rest as "not enough data" rather than guessing.
- Use an **exponentially weighted** history (recent sessions count more, half-life of about 5 sessions) so improvement actually shows up.
- Show a confidence indicator next to each score based on sample count.

## 6. Adaptive lessons
Generate lessons from the current weakness scores:
1. **Isolation drill**: the weak key with its home-row neighbours (for example, `;p;p p;p lpl ;l;`). 30 seconds.
2. **Bigram drill**: the weakest bigrams repeated inside short real words.
3. **Word drill**: real words from a ~5k common-English word list, sampled with probability weighted by how many weak keys each word contains (about 60% weak-key words, 40% normal words so it doesn't get unnatural).
4. **Sentence test**: sentences built from weighted words, with capitals and punctuation that force pinky Shift and pinky punctuation.

Each lesson ends with a **mini test** on the same keys. If accuracy on the target keys is at least 96% and speed is no slower than my median, that key is marked "improving" and its share of later lessons drops.

Add a **Daily session** button: 2 min warm-up, then 3 adaptive lessons, then 1 general 60 s test. About 12 minutes total.

## 7. Progress tracking
- Line charts (use a small library like `uplot` or plain canvas) for WPM, accuracy, and the weakness score of each of my top-8 keys over time.
- A per-key detail page: attempts, error rate, median latency, trend, and common confusions.
- A session history list.

## 8. Test screen UX
- Monkeytype-style minimal look: dark theme, monospace font, the current character underlined, errors in red.
- Live WPM and accuracy display.
- A toggle for **Stop on error** (on by default during drills) so each mistake has to be fixed.
- `Esc` restarts, `Tab` goes to the next lesson.

## Build order
Build one phase at a time, run the tests, and stop for me to try it before moving on.
1. Test screen, keystroke capture, IndexedDB storage, finger map, and on-screen keyboard with next-key highlight
2. Stats engine (weakness score, bigrams, confusions) with unit tests, plus the assessment flow and report
3. Heatmap and finger view
4. Adaptive lesson generator and daily session
5. Progress charts, per-key page, and export/import

## Definition of done
- I can run the assessment, see my weakest keys with the right fingers, follow a daily session of generated drills, and watch my pinky-key weakness scores fall over a couple of weeks.
- All engine logic is covered by Vitest tests, and `npm run build` passes with no TypeScript errors.
