/**
 * IndexedDB persistence via idb (SPEC tech constraints). Schema: docs/DATA.md.
 * Raw keystrokes are stored per session so stats can be recomputed.
 */
import { type DBSchema, type IDBPDatabase, openDB } from 'idb';
import type { KeyState, SessionRecord } from '../engine/types';

export const DB_NAME = 'sintype';
export const DB_VERSION = 1;
export const EXPORT_FORMAT = 'sintype-export';
export const EXPORT_VERSION = 1;

interface Schema extends DBSchema {
  sessions: { key: string; value: SessionRecord; indexes: { startedAt: number } };
  keyState: { key: string; value: KeyState };
  settings: { key: string; value: { key: string; value: unknown } };
}

export type DB = IDBPDatabase<Schema>;

export function openStore(name = DB_NAME): Promise<DB> {
  return openDB<Schema>(name, DB_VERSION, {
    upgrade(db) {
      const s = db.createObjectStore('sessions', { keyPath: 'uid' });
      s.createIndex('startedAt', 'startedAt');
      db.createObjectStore('keyState', { keyPath: 'code' });
      db.createObjectStore('settings', { keyPath: 'key' });
    },
  });
}

export async function saveSession(db: DB, s: SessionRecord): Promise<void> {
  await db.put('sessions', s);
}

/** All sessions, oldest first. */
export async function allSessions(db: DB): Promise<SessionRecord[]> {
  return db.getAllFromIndex('sessions', 'startedAt');
}

export async function allKeyStates(db: DB): Promise<KeyState[]> {
  return db.getAll('keyState');
}

export async function setKeyState(db: DB, st: KeyState): Promise<void> {
  await db.put('keyState', st);
}

export async function getSetting<T>(db: DB, key: string, fallback: T): Promise<T> {
  const r = await db.get('settings', key);
  return r === undefined ? fallback : (r.value as T);
}

export async function setSetting(db: DB, key: string, value: unknown): Promise<void> {
  await db.put('settings', { key, value });
}

export interface ExportFile {
  format: typeof EXPORT_FORMAT;
  version: number;
  exportedAt: string;
  sessions: SessionRecord[];
  keyState: KeyState[];
}

export async function exportAll(db: DB): Promise<ExportFile> {
  return {
    format: EXPORT_FORMAT,
    version: EXPORT_VERSION,
    exportedAt: new Date().toISOString(),
    sessions: await allSessions(db),
    keyState: await allKeyStates(db),
  };
}

const isObj = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null;

function isSession(x: unknown): x is SessionRecord {
  return (
    isObj(x) &&
    typeof x.uid === 'string' &&
    typeof x.kind === 'string' &&
    typeof x.startedAt === 'number' &&
    typeof x.text === 'string' &&
    Array.isArray(x.keystrokes) &&
    x.keystrokes.every(
      (k) =>
        isObj(k) &&
        typeof k.expected === 'string' &&
        typeof k.typed === 'string' &&
        typeof k.correct === 'boolean' &&
        typeof k.first === 'boolean' &&
        (k.latency === null || typeof k.latency === 'number'),
    )
  );
}

function isKeyState(x: unknown): x is KeyState {
  return isObj(x) && typeof x.code === 'string' && typeof x.improving === 'boolean';
}

/** Validates an export file; throws Error with a reason when invalid. */
export function parseExport(json: string): ExportFile {
  let data: unknown;
  try {
    data = JSON.parse(json);
  } catch {
    throw new Error('File is not valid JSON.');
  }
  if (!isObj(data) || data.format !== EXPORT_FORMAT) throw new Error('Not a SinType export file.');
  if (typeof data.version !== 'number' || data.version > EXPORT_VERSION)
    throw new Error(`Unsupported export version ${String(data.version)}.`);
  if (!Array.isArray(data.sessions) || !data.sessions.every(isSession)) throw new Error('Invalid sessions data.');
  const keyState = Array.isArray(data.keyState) ? data.keyState.filter(isKeyState) : [];
  return {
    format: EXPORT_FORMAT,
    version: data.version,
    exportedAt: typeof data.exportedAt === 'string' ? data.exportedAt : '',
    sessions: data.sessions,
    keyState,
  };
}

/** Merges an export into the DB (sessions de-duplicated by uid). Returns count of new sessions. */
export async function importAll(db: DB, file: ExportFile): Promise<number> {
  const tx = db.transaction(['sessions', 'keyState'], 'readwrite');
  const sessions = tx.objectStore('sessions');
  let added = 0;
  for (const s of file.sessions) {
    if ((await sessions.get(s.uid)) === undefined) {
      await sessions.put(s);
      added++;
    }
  }
  for (const k of file.keyState) await tx.objectStore('keyState').put(k);
  await tx.done;
  return added;
}

export function newUid(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}
