#!/usr/bin/env node
/**
 * One-off corpus builder (not part of the app runtime). Regenerates:
 *   src/data/words-common.json  from SCOWL levels 10+20 (npm wordlist-english, MIT; SCOWL notice in src/data/CORPUS_LICENSES.md)
 *   src/data/sentences.json     from public-domain Project Gutenberg plain-text books
 *
 * Usage: node scripts/build-corpus.mjs <wordlist-english dir> <books dir>
 * Books: Gutenberg .txt files (header/footer stripped by the *** START/END markers).
 */
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const [wlDir, booksDir] = process.argv.slice(2);
if (!wlDir || !booksDir) {
  console.error('usage: node scripts/build-corpus.mjs <wordlist-english dir> <books dir>');
  process.exit(1);
}

// Words or substrings unsuitable for a practice app.
const BLOCK = /(fuck|shit|cunt|nigg|fag|slut|whore|bitch|rape|porn|penis|vagin|dick|cock|pussy|anal|sex|nazi|kill|suicid)/;

// ---------------------------------------------------------------- words
const words = new Set();
for (const level of ['10', '20']) {
  for (const dialect of ['english', 'american']) {
    const list = JSON.parse(readFileSync(join(wlDir, `${dialect}-words-${level}.json`), 'utf8'));
    for (const w of list) if (/^[a-z]{2,12}$/.test(w) && !BLOCK.test(w)) words.add(w);
  }
}
words.add('a');
words.add('i');
const wordList = [...words].sort();
writeFileSync('src/data/words-common.json', JSON.stringify(wordList));
console.log(`words: ${wordList.length}`);

// ---------------------------------------------------------------- sentences
const TYPEABLE = /^[A-Za-z0-9 .,;:'"!?\-()]+$/;
const normalize = (s) =>
  s
    .replace(/[‘’ʼ]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[—–]+/g, ' - ')
    .replace(/--+/g, ' - ')
    .replace(/…/g, '...')
    .replace(/_/g, '')
    .replace(/\s+/g, ' ')
    .replace(/ - ([,.;:!?])/g, '$1')
    .trim();

/** Balanced double quotes and parentheses, no dangling quote at either end. */
const balanced = (s) => (s.split('"').length - 1) % 2 === 0 && (s.match(/\(/g) ?? []).length === (s.match(/\)/g) ?? []).length;

const PER_BOOK = 500;
const out = new Set();
/** Deterministic even sample of `k` items. */
const sample = (arr, k) => (arr.length <= k ? arr : Array.from({ length: k }, (_, i) => arr[Math.floor((i * arr.length) / k)]));
for (const file of readdirSync(booksDir).filter((f) => f.endsWith('.txt')).sort()) {
  let text = readFileSync(join(booksDir, file), 'utf8').replace(/\r/g, '');
  const start = text.search(/\*\*\* ?START OF/);
  const end = text.search(/\*\*\* ?END OF/);
  if (start >= 0) text = text.slice(text.indexOf('\n', start) + 1);
  if (end >= 0) text = text.slice(0, text.search(/\*\*\* ?END OF/));
  const bookSentences = [];
  const paragraphs = text.split(/\n\s*\n/).map((p) => normalize(p.replace(/\n/g, ' ')));
  let n = 0;
  for (const p of paragraphs) {
    if (p.length < 40 || /^[A-Z0-9 .,;:'"!?\-()]+$/.test(p)) continue; // skip headings / all caps
    // Split into sentences: end punctuation (optionally closing quote) followed by space and a capital/quote.
    // Protect abbreviations so "Mr. Fogg" is not split into two sentences.
    const guarded = p.replace(/\b(Mr|Mrs|Ms|Dr|St|Mt|Jr|Sr|Messrs|Capt|Col|Gen|Rev|Prof|No|vs|etc|[A-Z])\. /g, '$1.\u0000');
    const parts = guarded.split(/(?<=[.!?]["']?)\s+(?=["']?[A-Z])/);
    for (const raw of parts) {
      const s = raw.replace(/\u0000/g, ' ').trim();
      if (s.length < 45 || s.length > 170) continue;
      if (!TYPEABLE.test(s) || !balanced(s)) continue;
      if (!/^["']?[A-Z]/.test(s) || !/[.!?]["']?$/.test(s)) continue;
      if (/\b(Mr|Mrs|Dr|St|Ch|Vol)\.$/.test(s) || /\b[A-Z]\.$/.test(s)) continue; // split at an abbreviation
      if (/chapter|gutenberg|illustration/i.test(s) || BLOCK.test(s.toLowerCase())) continue;
      // Drop quoted-speech single quotes (keep contractions like don't, o'clock).
      if (/(^|[\s(":])'|'($|[\s,.;:!?)"])/.test(s.replace(/s' /g, 's '))) continue;
      if (/ [-] .* [-] /.test(s)) continue;
      bookSentences.push(s);
      n++;
    }
  }
  const kept = sample([...new Set(bookSentences)], PER_BOOK);
  for (const x of kept) out.add(x);
  console.log(`${file}: ${n} candidates, kept ${kept.length}`);
}
const sentences = [...out];
writeFileSync('src/data/sentences.json', JSON.stringify(sentences));
console.log(`sentences: ${sentences.length}, ${(JSON.stringify(sentences).length / 1024).toFixed(0)} KB`);
