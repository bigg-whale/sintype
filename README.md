# SinType: personal typing coach

Single-user, browser-only typing trainer. Captures every keystroke, scores weak keys, fingers and bigrams, shows the correct finger for every key, and generates adaptive drills aimed at the weak keys (pinky keys in particular). Specification: [SPEC.md](SPEC.md).

**Live:** https://bigg-whale.github.io/sintype/ (GitHub Pages; redeployed by CI on every push to `main`).

## Run locally

```sh
npm install
npm run dev        # http://localhost:5173
npm run check      # tsc + vitest + vite build (the quality gate)
npm test           # unit tests only
npm run build      # production build to dist/
```

Requires Node 24 (CI uses 24; earlier versions are untested: UNKNOWN).

## Data

History lives in the browser's IndexedDB **for the origin you use**. To never lose it, enable **Data → Free cloud backup**: a private GitHub Gist in your own account, saved after every session and restored on any device (ADR 0004). Manual **Export/Import JSON** also works. Nothing is sent anywhere unless you enable cloud backup.

## Practice text

~10,600 common words (SCOWL) and 9,732 real sentences from public-domain classics (ADR 0005, `src/data/CORPUS_LICENSES.md`). Drills are weighted toward your weakest keys.

## Status

All five SPEC build phases are implemented (see [CHANGELOG.md](CHANGELOG.md)). Deviations from SPEC are listed in [docs/PLAN.md](docs/PLAN.md) §9.

## Documentation

| Doc | Content |
|---|---|
| [docs/PROJECT_MAP.md](docs/PROJECT_MAP.md) | Onboarding: tree, entry points, conventions, invariants |
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | Components, keystroke data flow, trust boundaries |
| [docs/API.md](docs/API.md) | Module contracts |
| [docs/DATA.md](docs/DATA.md) | IndexedDB schema, export format, migrations |
| [docs/SECURITY.md](docs/SECURITY.md) | Risk tier, threat model |
| [docs/TESTING.md](docs/TESTING.md) | Test strategy and manual smoke checklist |
| [docs/adr/](docs/adr/) | Decisions |
| [docs/PLAN.md](docs/PLAN.md) | Planner output |
