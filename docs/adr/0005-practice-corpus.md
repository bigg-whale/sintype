# 0005: Practice corpus: SCOWL words + public-domain sentences

- Status: accepted (2026-11-30); supersedes the ~1,400-word list deviation in PLAN rev 2

## Context
The user practises long-term and wants more variety. Generated sentences from a 1.4k-word list read as nonsense and repeat.

## Decision
- Words: SCOWL levels 10+20 (~10.6k, permissive licence, notice in `src/data/CORPUS_LICENSES.md`) merged after the hand-compiled core list.
- Sentences: 9,732 real sentences from 20 public-domain Gutenberg books (≈500 each, 45–170 chars, typeable on US ANSI, quotes balanced, speech single-quotes removed, abbreviation-safe splitting).
- Both generated offline by `scripts/build-corpus.mjs`; not runtime dependencies. Sentences load lazily as a separate ~366 KB (gzip) chunk.
- Sentence drills pick ~60% of sentences weighted by squared weak-key density; general tests pick uniformly. The assessment keeps generated text (coverage guarantee) plus one real sentence per test.

## Consequences
Effectively unlimited variety. Vocabulary is older literary English (19th-century books). Rebuilding needs the downloaded sources (not committed).
