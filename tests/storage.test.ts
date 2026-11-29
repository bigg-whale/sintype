import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import {
  allSessions,
  exportAll,
  getSetting,
  importAll,
  openStore,
  parseExport,
  saveSession,
  setKeyState,
  setSetting,
} from '../src/storage/db';
import { simulate } from './helpers';

let n = 0;
const fresh = () => openStore(`test-${n++}`);

describe('storage', () => {
  it('saves sessions with raw keystrokes, returns them oldest first', async () => {
    const db = await fresh();
    await saveSession(db, simulate('ab', { startedAt: 20 }));
    await saveSession(db, simulate('cd', { startedAt: 10 }));
    const all = await allSessions(db);
    expect(all.map((s) => s.text)).toEqual(['cd', 'ab']);
    expect(all[0]?.keystrokes).toHaveLength(2);
  });

  it('settings round-trip with fallback', async () => {
    const db = await fresh();
    expect(await getSetting(db, 'numbers', false)).toBe(false);
    await setSetting(db, 'numbers', true);
    expect(await getSetting(db, 'numbers', false)).toBe(true);
  });

  it('export → import merges without duplicates', async () => {
    const a = await fresh();
    await saveSession(a, simulate('hello'));
    await setKeyState(a, { code: 'KeyP', improving: true, updatedAt: 1 });
    const json = JSON.stringify(await exportAll(a));
    const b = await fresh();
    expect(await importAll(b, parseExport(json))).toBe(1);
    expect(await importAll(b, parseExport(json))).toBe(0);
    expect(await allSessions(b)).toHaveLength(1);
  });

  it('rejects invalid import files', () => {
    expect(() => parseExport('nope')).toThrow(/JSON/);
    expect(() => parseExport('{"format":"other"}')).toThrow(/SinType/);
    expect(() => parseExport('{"format":"sintype-export","version":1,"sessions":[{"uid":1}]}')).toThrow(/sessions/);
  });
});
