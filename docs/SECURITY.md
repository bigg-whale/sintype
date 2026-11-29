# SECURITY

- last_verified: initial commit / 2026-11-29
- Risk tier: T1 (see PLAN.md)

## Threat model (STRIDE, abridged)
| Threat | Surface | Mitigation | Status |
|---|---|---|---|
| Tampering / XSS via import | JSON import | Structural validation; all rendering via `textContent` (grep: no `innerHTML`/`eval`) | VERIFIED by grep |
| Information disclosure | Keystroke timing history | Stored in IndexedDB; leaves the browser only if the user enables cloud backup, and then only to their own **secret** gist (api.github.com). No other network calls; no external fonts/CDNs | VERIFIED by grep (`fetch` only in src/storage/gist.ts) |
| Credential exposure | GitHub token (classic PAT, `gist` scope) stored in IndexedDB settings | Scope limited to gists; password input; user instructed to use only on their own computer; any script on the `bigg-whale.github.io` origin could read it (shared origin across that user's Pages sites) | ACCEPTED RISK (T1, single user) |
| Tampering via cloud restore | Gist content | Decoded through the same codec; sessions de-duplicated by uid; key states type-checked | INFERENCE |
| Supply chain | npm deps, GitHub Actions | Exact versions in package.json + lockfile; actions pinned to commit SHA | VERIFIED |
| Repudiation, DoS, EoP | – | Not applicable: no server, no auth | N/A |

## Assumptions
The GitHub repository is public (needed for free GitHub Pages); it contains code only, never user data.

## Secrets
The only secret is the user's optional GitHub token, entered by the user in the Data page and stored locally. It is never logged or exported in the JSON export. CI uses the built-in `GITHUB_TOKEN` with `pages: write`, `id-token: write` only.

## Dependency policy
Runtime: `idb` only. Dev: typescript, vite, vitest, fake-indexeddb. New dependencies require user approval.
