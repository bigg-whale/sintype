/**
 * Compact, lossless encoding of sessions for cloud backup (docs/DATA.md).
 * A Keystroke is stored as a row [pos, typed|0, latency|-1, shift, caps, code|0, dt];
 * expected, prevChar, first and correct are re-derived from text + row order.
 * The JSON is then gzip-compressed and base64-encoded.
 */
import { keyForChar } from '../data/layout';
import type { Keystroke, SessionKind, SessionRecord } from '../engine/types';

type Row = [number, string | 0, number, 0 | 1 | 2, 0 | 1, string | 0, number];

interface CompactSession {
  u: string;
  k: SessionKind;
  l: string;
  s: number;
  d: number;
  x: string;
  n: number;
  w: number;
  r: number;
  a: number;
  b: number;
  tk?: string[];
  g?: string;
  t0: number;
  ks: Row[];
}

const SHIFT_CODE = [null, 'ShiftLeft', 'ShiftRight'] as const;

export function compactSession(s: SessionRecord): CompactSession {
  const t0 = s.keystrokes[0]?.t ?? 0;
  let prevT = t0;
  const ks: Row[] = s.keystrokes.map((k) => {
    const natural = keyForChar(k.typed)?.code;
    const row: Row = [
      k.pos,
      k.typed === k.expected ? 0 : k.typed,
      k.latency === null ? -1 : Math.round(k.latency * 10) / 10,
      k.shift === 'ShiftLeft' ? 1 : k.shift === 'ShiftRight' ? 2 : 0,
      k.capsLock ? 1 : 0,
      k.code === natural ? 0 : k.code,
      Math.round((k.t - prevT) * 10) / 10,
    ];
    prevT = k.t;
    return row;
  });
  return {
    u: s.uid, k: s.kind, l: s.label, s: s.startedAt, d: s.durationMs, x: s.text, n: s.typedLength,
    w: s.wpm, r: s.rawWpm, a: s.accuracy, b: s.backspaces,
    ...(s.targetKeys ? { tk: s.targetKeys } : {}),
    ...(s.groupId ? { g: s.groupId } : {}),
    t0, ks,
  };
}

export function expandSession(c: CompactSession): SessionRecord {
  const seen = new Set<number>();
  let t = c.t0;
  const keystrokes: Keystroke[] = c.ks.map(([pos, typedOr0, lat, sh, caps, codeOr0, dt], i) => {
    const expected = c.x[pos] ?? '';
    const typed = typedOr0 === 0 ? expected : typedOr0;
    const first = !seen.has(pos);
    seen.add(pos);
    if (i > 0) t += dt;
    return {
      pos,
      expected,
      typed,
      code: codeOr0 === 0 ? (keyForChar(typed)?.code ?? 'Unknown') : codeOr0,
      t,
      correct: first && typed === expected,
      first,
      latency: lat < 0 ? null : lat,
      prevChar: pos > 0 ? (c.x[pos - 1] ?? null) : null,
      shift: SHIFT_CODE[sh],
      capsLock: caps === 1,
    };
  });
  return {
    uid: c.u, kind: c.k, label: c.l, startedAt: c.s, durationMs: c.d, text: c.x, typedLength: c.n,
    keystrokes, wpm: c.w, rawWpm: c.r, accuracy: c.a, backspaces: c.b,
    ...(c.tk ? { targetKeys: c.tk } : {}),
    ...(c.g ? { groupId: c.g } : {}),
  };
}

async function pipe(data: Uint8Array, stream: CompressionStream | DecompressionStream): Promise<Uint8Array> {
  const out = new Blob([data as BlobPart]).stream().pipeThrough(stream);
  return new Uint8Array(await new Response(out).arrayBuffer());
}

function toBase64(bytes: Uint8Array): string {
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}

function fromBase64(b64: string): Uint8Array {
  const bin = atob(b64.trim());
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

/** Sessions → gzip → base64 text. */
export async function packSessions(sessions: readonly SessionRecord[]): Promise<string> {
  const json = JSON.stringify(sessions.map(compactSession));
  return toBase64(await pipe(new TextEncoder().encode(json), new CompressionStream('gzip')));
}

/** Inverse of packSessions. Throws on malformed input. */
export async function unpackSessions(packed: string): Promise<SessionRecord[]> {
  const json = new TextDecoder().decode(await pipe(fromBase64(packed), new DecompressionStream('gzip')));
  const arr = JSON.parse(json) as CompactSession[];
  if (!Array.isArray(arr)) throw new Error('backup file is not a session list');
  return arr.map(expandSession);
}

/** "YYYY-MM" (UTC) of a session, used to split backups into monthly files. */
export function monthKey(startedAt: number): string {
  return new Date(startedAt).toISOString().slice(0, 7);
}
