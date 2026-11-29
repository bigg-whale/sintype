# PLAN: SinType

- plan_revision: 2
- last_verified: initial commit / 2026-11-29
- planner_model_requested: `opus` alias (no Opus older than 5.5 is selectable through the Agent tool)
- planner_model_actual: claude-opus-5-5 (subagent self-report; VERIFIED as self-report only)
- trivial_exemption: NOT APPLICABLE (non-trivial; failing conditions: >2 files, adds dependencies, persistent data model)

Evidence labels: VERIFIED (deterministic evidence) / INFERENCE (reasoned) / UNKNOWN (not determined).

## 1. Classification

| Field | Value | Label | Evidence |
|---|---|---|---|
| Project type | Local single-user web app (browser SPA served by Vite) | VERIFIED | SPEC.md "Tech constraints" |
| Risk tier | T1 | INFERENCE | Persistent personal keystroke history in IndexedDB; JSON import parses files. No auth, network, payments, LLM, multi-tenancy |
| Stack | TypeScript, Vite, vanilla DOM, idb, Vitest | VERIFIED | package.json |
| Deployment target | local `npm run dev` + GitHub Pages (rev 2, user request) | VERIFIED | user request 2026-11-29; ADR 0001 |

Tier-raising signals considered: PII (keystroke timing is personal but never leaves the machine), file import (input surface). Provisional assumptions: US ANSI physical layout (SPEC finger map places `\` and `'` on the right pinky, consistent with ANSI).

## 2. Lifecycle phases

| Phase | Verdict | Basis | Reason |
|---|---|---|---|
| Intake, Requirements, Implementation, Code review, Release prep, Deployment | REQUIRED | T0 default | Deployment is reduced to "`npm install && npm run dev` works" |
| Problem definition, Tech research (ADR), Planning, Architecture, QA, Security assessment (passive), CI/CD, Maintenance | REQUIRED | T1 default | CI/CD is met by local `npm run check` (no remote exists) |
| Domain research, Feasibility, Risk analysis, Tech spec, UX research, UI/design system, Dev planning, Integration, Performance validation, Refactoring, Upgrades | CONDITIONAL | judgement | SPEC.md fixes most decisions; keydown handler cost matters for latency accuracy |
| Observability, Incident mgmt | NOT APPLICABLE | detection | No server; SPEC forbids network calls |
| Deprecation | NOT APPLICABLE | detection | Greenfield |

## 3. Audit capabilities

| Capability | Verdict | Basis | Reason |
|---|---|---|---|
| Secrets scan | REQUIRED | T1 passive | Cheap grep before any commit |
| SCA | REQUIRED | package.json present | `npm audit` |
| SAST | CONDITIONAL | judgement | Grep for `innerHTML` / `eval` with data |
| IaC / container | NOT APPLICABLE | detection | None present |
| Authn/z | NOT APPLICABLE | detection | SPEC: "no login" |
| API contract | NOT APPLICABLE | detection | No HTTP surface; module contracts in docs/API.md |
| DAST | NOT APPLICABLE | detection | No server target |
| Licence / SBOM | CONDITIONAL | judgement | Not distributed; Phase 4 word list source must be licence-checked |
| Accessibility | CONDITIONAL | judgement | Finger colours always paired with text labels |
| Performance | CONDITIONAL | judgement | Keystroke-path cost; stored session size |
| Privacy | CONDITIONAL | judgement | Confirm no egress (no fetch, no CDN fonts) |
| Prompt-injection | NOT APPLICABLE | detection | No LLM |

## 4. Documents

| Document | Verdict | Reason |
|---|---|---|
| README.md | REQUIRED | Run/test/build, phase status |
| docs/PROJECT_MAP.md | REQUIRED | Agent onboarding |
| docs/ARCHITECTURE.md | REQUIRED | Layering and keystroke data flow |
| docs/adr/ | REQUIRED | 0001 stack, 0002 storage model |
| docs/API.md | REQUIRED (recommended by planner as CONDITIONAL; adopted) | Module contracts reused by Phases 2–5 |
| docs/DATA.md | REQUIRED | IndexedDB schema and migration policy |
| docs/SECURITY.md | REQUIRED (short) | Local-only, no egress, import validation |
| docs/RUNBOOK.md | NOT APPLICABLE | No service to operate; run and backup steps live in README |
| docs/TESTING.md | REQUIRED (short) | Vitest layout and manual smoke checklist |
| CHANGELOG.md | REQUIRED | One entry per SPEC build phase |

## 5. Tasks (Phase 1 of SPEC build order)

Implementation is done inline in the main session (planner recommendation: ~15 tightly coupled files sharing types; per-file subagents would re-load context at higher total cost). Independent review is a separate subagent.

| ID | Task | Role | Model | Files owned |
|---|---|---|---|---|
| P1-0 | Scaffold | builder | main session | package.json, tsconfig.json, vite.config.ts, index.html |
| P1-2 | Finger map, layout, words | builder | main session | src/data/* |
| P1-3 | Capture engine, metrics, text gen | builder | main session | src/engine/* |
| P1-4 | IndexedDB storage | builder | main session | src/storage/* |
| P1-5 | Test screen, keyboard UI | builder | main session | src/ui/*, src/main.ts |
| P1-6 | Docs set | docs | main session | README.md, CHANGELOG.md, docs/* |
| P1-7 | QA: `npm run check`, `npm audit`, egress grep, browser smoke | QA | main session | none |
| P1-8 | Independent review against SPEC §1–3, §8 | reviewer | Opus subagent, read-only | none |

## 6. Human approval points

| Point | Trigger | Approver |
|---|---|---|
| Phase gate | End of each SPEC build phase: user tries the app before the next phase | user |
| Schema change | Any IndexedDB version bump (migration safety) | user |
| Dependency | New dependency (uplot in Phase 5, any word-list package) | user |
| Commits | `git init` and any commit | user |
| Risk acceptance | Any unresolved review finding accepted | user |

## 7. Quality gates

`npm run check` (tsc + vitest + vite build) must pass; independent review before each phase gate; docs updated in the same change. Enforced only by convention (no CI, no hooks): UNKNOWN enforcement.

## 8. Open questions

| # | Question | Default assumed |
|---|---|---|
| 1 | Physical layout US ANSI or UK ISO? | US ANSI |
| 2 | Caps Lock capitals: technique error? | Recorded (`capsLock` field), flagged as technique error in Phase 2 stats |
| 3 | WPM definition | Net = correctly typed chars / 5 / minutes; raw = all typed chars / 5 / minutes |
| 4 | Source/licence of ~5k word list (Phase 4) | UNKNOWN |
| 5 | Colour-vision needs for 9 finger colours | UNKNOWN; text labels provided |

## 9. Revision 2 (2026-11-29): user decisions and SPEC deviations

| # | Item | Decision | Source |
|---|---|---|---|
| 1 | Phase gates | All 5 SPEC phases built in one change; per-phase stop waived | user: "read md and build it" |
| 2 | Hosting | Public GitHub repo + GitHub Pages via Actions (SHA-pinned); `git init`, commit and push approved | user: "should be in the github with a link" |
| 3 | Word list size | ~1,400 hand-compiled words instead of ~5k (no third-party list, avoids licence question, open question 4 closed) | deviation |
| 4 | `normalize()` | Fixed-scale, ADR 0003 | deviation (SPEC undefined) |
| 5 | Charts | Plain canvas, no uPlot (no new dependency) | SPEC allows either |
| 6 | Independent review (P1-8) | Not run in this change: NOT DONE; recommended before relying on scores | gap |

## 10. Revision 3 (2026-11-30)

| # | Item | Decision | Source |
|---|---|---|---|
| 1 | Corpus | SCOWL 10+20 words + 9.7k public-domain sentences, built offline (ADR 0005); closes rev 2 item 3 | user: "more random lines" |
| 2 | Durable storage | Secret GitHub Gist backup + storage.persist() (ADR 0004); network egress now exists, opt-in | user: "store data and not lose it, without paying" |
| 3 | Risk tier | Stays T1: opt-in egress to user's own account; token risk accepted in SECURITY.md | INFERENCE |
| 4 | Dependencies | No new runtime deps; `wordlist-english` used only offline in a scratch folder | verified |
