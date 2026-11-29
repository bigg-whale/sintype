/**
 * Real English sentences from public-domain Project Gutenberg books
 * (src/data/sentences.json, built by scripts/build-corpus.mjs). Loaded lazily
 * as a separate chunk (~950 KB raw) so the app starts without waiting for it.
 */
let cache: Promise<readonly string[]> | null = null;

export function loadSentences(): Promise<readonly string[]> {
  cache ??= import('./sentences.json').then((m) => m.default as string[]);
  return cache;
}
