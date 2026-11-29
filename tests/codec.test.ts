import { describe, expect, it } from 'vitest';
import { compactSession, expandSession, monthKey, packSessions, unpackSessions } from '../src/storage/codec';
import { simulate } from './helpers';

describe('backup codec', () => {
  const s1 = simulate('Hello, World; pop!', { typed: { 3: 'p', 8: ';' }, shift: 'ShiftRight' });
  const s2 = simulate('quiet zebra', { typed: { 0: 'w' }, fix: false });
  s1.targetKeys = ['KeyP'];
  s1.groupId = 'g1';

  it('compact → expand reproduces sessions exactly', () => {
    for (const s of [s1, s2]) expect(expandSession(compactSession(s))).toEqual(s);
  });

  it('gzip+base64 pack/unpack round-trips and is much smaller than JSON', async () => {
    const big = Array.from({ length: 20 }, () => simulate('The quick brown fox jumps over the lazy dog. '.repeat(8)));
    const packed = await packSessions(big);
    expect(await unpackSessions(packed)).toEqual(big);
    expect(packed.length).toBeLessThan(JSON.stringify(big).length / 8);
  });

  it('rejects garbage', async () => {
    await expect(unpackSessions('bm90IGd6aXA=')).rejects.toThrow();
  });

  it('monthKey is YYYY-MM', () => {
    expect(monthKey(Date.UTC(2026, 10, 30))).toBe('2026-11');
  });
});
