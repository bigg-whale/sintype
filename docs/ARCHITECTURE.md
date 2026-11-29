# ARCHITECTURE

- last_verified: initial commit / 2026-11-29

## Components

```mermaid
flowchart LR
  KB[Browser keydown/keyup] --> TS[ui/testScreen]
  TS --> CAP[engine/capture]
  CAP --> TS
  TS -->|SessionRecord| APP[ui/app]
  APP --> DB[(storage/db IndexedDB)]
  DB --> APP
  APP --> ST[engine/stats analyze]
  ST --> APP
  APP --> LS[engine/lessons]
  LS --> GEN[engine/generate]
  GEN --> DATA[data/words, layout, fingerMap]
  APP --> RP[ui/report, charts, keyboard]
```

| Layer | Responsibility | DOM? |
|---|---|---|
| data | Finger map, ANSI layout, word lists | no |
| engine | Capture state machine, metrics, stats, text generation, lesson planning | no |
| storage | Persistence and export/import validation | no (IndexedDB only) |
| ui | Rendering, routing, sequencing steps | yes |

## Keystroke data flow
1. `TestScreen` listens on `document` keydown/keyup; tracks held Shift keys to attribute `ShiftLeft`/`ShiftRight`.
2. Each keydown becomes a `KeyInput` (`performance.now()` timestamp) passed to `Capture.handle`.
3. `Capture` appends a `Keystroke` (first-attempt flag, latency rule, prevChar) and advances or blocks the cursor (stop-on-error).
4. On completion or time limit, `TestScreen` builds a `SessionRecord` and `App.record` persists it.
5. `analyze(sessions)` recomputes all scores from raw keystrokes (cached by session count).

## Sequencing
`App.runSequence` runs a list of `Step`s (assessment ×10, lesson = drill + mini test, daily = warm-up + 3 lessons + test). After a mini test, `evaluateMini` updates `keyState`.

## Trust boundaries
Single boundary: the JSON import file (untrusted). It is structurally validated in `parseExport` before any write. No network I/O exists.

## NFRs
- Keystroke path does O(text length) class updates per key; acceptable for ≤1,500-char texts (INFERENCE; not profiled).
- `weaknessTimeline` is O(points × total keystrokes); capped at 40 points.

## Consistency model
Single writer (one tab). Sessions are immutable after write; `keyState` is last-write-wins. Multi-tab use is not guarded (UNKNOWN behaviour beyond IndexedDB's own transactional guarantees).
