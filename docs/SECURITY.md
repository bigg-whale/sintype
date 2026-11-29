# SECURITY

- last_verified: initial commit / 2026-11-29
- Risk tier: T1 (see PLAN.md)

## Threat model (STRIDE, abridged)
| Threat | Surface | Mitigation | Status |
|---|---|---|---|
| Tampering / XSS via import | JSON import | Structural validation; all rendering via `textContent` (grep: no `innerHTML`/`eval`) | VERIFIED by grep |
| Information disclosure | Keystroke timing history | Stored only in the browser's IndexedDB; no network calls (grep: no `fetch`) ; no external fonts/CDNs | VERIFIED by grep |
| Supply chain | npm deps, GitHub Actions | Exact versions in package.json + lockfile; actions pinned to commit SHA | VERIFIED |
| Repudiation, DoS, EoP | – | Not applicable: no server, no auth | N/A |

## Assumptions
The GitHub repository is public (needed for free GitHub Pages); it contains code only, never user data.

## Secrets
None used. CI uses the built-in `GITHUB_TOKEN` with `pages: write`, `id-token: write` only.

## Dependency policy
Runtime: `idb` only. Dev: typescript, vite, vitest, fake-indexeddb. New dependencies require user approval.
