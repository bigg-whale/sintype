# 0003: Fixed-scale normalisation for the weakness score

- Status: accepted (2026-11-29)

## Context
SPEC §5 defines `weakness = 0.6·normalize(errorRate) + 0.4·normalize(slowness)` without defining `normalize`. Min-max across keys would always make the weakest key 1.0, so scores could never fall over time, contradicting the Definition of Done ("watch my pinky-key weakness scores fall").

## Options
1. Min-max across scored keys (relative).
2. Fixed scale (absolute).

## Decision
Option 2: `normErr = clamp(errorRate / 0.10)`, `normSlow = clamp((slowness − 0.8) / 1.0)` (0.8 → 0, 1.8 → 1). Constants in `src/engine/stats.ts`.

## Consequences
Scores are comparable across time and fall as a key improves. A key with ≥10% errors and ≥1.8× median latency scores 1.0. Constants may need tuning after real use.
