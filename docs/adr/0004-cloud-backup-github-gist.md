# 0004: Free cloud backup via the user's own GitHub Gist

- Status: accepted (2026-11-30)

## Context
IndexedDB is per browser and per origin; clearing site data (or Brave's "clear on exit") deletes all history. The user requires durable storage at zero cost and long-term use.

## Options
1. Manual JSON export only (relies on discipline).
2. File System Access API auto-save to a local file (not available in Brave/Firefox by default).
3. Hosted backend (Supabase/Firebase): extra account, free-tier limits and a server to trust.
4. Private (secret) GitHub Gist in the user's own account via a classic token with only the `gist` scope.

## Decision
Option 4, plus `navigator.storage.persist()` and manual export kept as fallbacks. Sessions are split into monthly files (`sintype-YYYY-MM.gz.b64`) in a compact, gzip+base64 encoding (`src/storage/codec.ts`); only changed months are uploaded, debounced 2 s after each session. On start-up and on connect, cloud sessions missing locally are merged (de-duplicated by `uid`), and local sessions missing in the cloud are uploaded.

## Consequences
- Free, survives browser resets, works across devices.
- Introduces the app's only network egress (api.github.com, gist.githubusercontent.com) and a stored credential; see SECURITY.md.
- Monthly files keep each upload small (~1.5 KB per 1,000 keystrokes compressed, INFERENCE from test data); gist size limits are not expected to be reached for years of daily use (UNKNOWN exact limit).
