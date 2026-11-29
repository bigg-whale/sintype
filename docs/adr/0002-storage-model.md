# 0002: Store raw keystrokes per session; derive all stats

- Status: accepted (2026-11-29)

## Context
SPEC §1 requires raw keystrokes so stats can be recomputed if formulas change.

## Options
1. Store aggregates only (small, but formulas are frozen).
2. Store raw keystrokes per session and recompute on load.

## Decision
Option 2. One IndexedDB record per session holding its keystroke array; `analyze()` recomputes everything; only the `improving` flag is stored as derived state.

## Consequences
Recompute cost grows linearly with history (fine for months of daily use, INFERENCE). Formula changes apply retroactively.
