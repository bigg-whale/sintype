# DATA

- last_verified: initial commit / 2026-11-29

## IndexedDB `sintype`, version 1

| Store | keyPath | Indexes | Value |
|---|---|---|---|
| sessions | `uid` | `startedAt` | `SessionRecord` |
| keyState | `code` | – | `{code, improving, updatedAt}` |
| settings | `key` | – | `{key, value}` (`numbers: boolean`) |

`SessionRecord` (src/engine/types.ts): `uid, kind, label, startedAt (epoch ms), durationMs, text, typedLength, keystrokes[], wpm, rawWpm, accuracy, backspaces, targetKeys?, groupId?`.

`Keystroke`: `pos, expected, typed, code, t (performance.now), correct, first, latency|null, prevChar|null, shift ('ShiftLeft'|'ShiftRight'|null), capsLock`.

Size: ~120 bytes per keystroke as JSON (INFERENCE); a 12-minute daily session is ~3,500 keystrokes ≈ 0.4 MB.

## Export format
`{format: 'sintype-export', version: 1, exportedAt, sessions[], keyState[]}`. Import rejects other formats and versions > 1; merges sessions by `uid`.

## Cloud backup (secret GitHub Gist)
- `sintype-meta.json`: `{format: 'sintype-gist', version: 1, updatedAt, keyState[], months[]}`.
- `sintype-YYYY-MM.gz.b64`: that UTC month's sessions, `codec.packSessions` = JSON of compact sessions → gzip → base64. Compact keystroke row `[pos, typed|0, latency|-1, shift 0/1/2, caps 0/1, code|0, dt]`; expected, prevChar, first and correct are re-derived from text and row order. Latency and t are rounded to 0.1 ms.
- Settings key `gist`: `{token, gistId, login, lastBackup?}`.

## Migrations
Expand-then-contract: add fields as optional, bump `DB_VERSION`, handle old shape in readers; never drop raw keystrokes. Any version bump needs user approval (PLAN §6).

## Retention
Unlimited, local only. User deletes by clearing site data.
