# 0001: Vite + TypeScript + vanilla DOM, hosted on GitHub Pages

- Status: accepted (2026-11-29)

## Context
SPEC fixes a frontend-only Vite + TypeScript + vanilla DOM stack. The user also needs the app reachable from a stable URL independent of any Claude subscription.

## Options
1. Local only (`npm run dev`).
2. GitHub Pages via GitHub Actions.
3. Other static hosts (Netlify, Vercel): extra accounts.

## Decision
Option 2 in addition to local dev. Public repo, Pages built by `.github/workflows/deploy.yml` with SHA-pinned actions; `base: './'` in Vite.

## Consequences
- Free, persistent URL tied to the user's GitHub account.
- Source code is public; user data is not (IndexedDB stays in the browser).
- Live site and localhost have separate histories; export/import bridges them.
