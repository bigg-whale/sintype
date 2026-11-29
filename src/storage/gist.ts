/**
 * Free cloud backup to a private (secret) GitHub Gist owned by the user.
 * Files in the gist:
 *   sintype-meta.json         {format, version, updatedAt, keyState, months}
 *   sintype-YYYY-MM.gz.b64    that month's sessions (codec.packSessions)
 * The only network egress in the app; it happens only after the user saves a
 * token (classic PAT with the `gist` scope). See docs/SECURITY.md.
 */
import type { KeyState, SessionRecord } from '../engine/types';
import { monthKey, packSessions, unpackSessions } from './codec';

const API = 'https://api.github.com';
export const META_FILE = 'sintype-meta.json';
const MONTH_FILE = /^sintype-(\d{4}-\d{2})\.gz\.b64$/;

export interface GistConfig {
  token: string;
  gistId: string;
  login: string;
  lastBackup?: number;
}

interface GistFile {
  filename: string;
  content?: string;
  truncated?: boolean;
  raw_url?: string;
}
interface Gist {
  id: string;
  html_url: string;
  files: Record<string, GistFile>;
}

async function gh<T>(token: string, path: string, init: RequestInit = {}): Promise<T> {
  const r = await fetch(`${API}${path}`, {
    ...init,
    headers: {
      Accept: 'application/vnd.github+json',
      Authorization: `Bearer ${token}`,
      'X-GitHub-Api-Version': '2022-11-28',
      ...(init.body ? { 'Content-Type': 'application/json' } : {}),
    },
  });
  if (!r.ok) {
    const msg = r.status === 401 ? 'token is invalid or expired' : r.status === 404 ? 'not found (does the token have the "gist" scope?)' : (await r.text()).slice(0, 160);
    throw new Error(`GitHub ${r.status}: ${msg}`);
  }
  return (await r.json()) as T;
}

/** Validates the token, then finds the existing SinType gist or creates a secret one. */
export async function connect(token: string): Promise<GistConfig> {
  const user = await gh<{ login: string }>(token, '/user');
  for (let page = 1; page <= 10; page++) {
    const list = await gh<Gist[]>(token, `/gists?per_page=100&page=${page}`);
    const found = list.find((g) => META_FILE in g.files);
    if (found) return { token, gistId: found.id, login: user.login };
    if (list.length < 100) break;
  }
  const created = await gh<Gist>(token, '/gists', {
    method: 'POST',
    body: JSON.stringify({
      description: 'SinType typing-coach backup (managed by the app)',
      public: false,
      files: { [META_FILE]: { content: JSON.stringify({ format: 'sintype-gist', version: 1, keyState: [], months: [] }) } },
    }),
  });
  return { token, gistId: created.id, login: user.login };
}

export function gistUrl(cfg: GistConfig): string {
  return `https://gist.github.com/${cfg.login}/${cfg.gistId}`;
}

/** Uploads the given months (all months when omitted) plus the meta file. */
export async function backup(
  cfg: GistConfig,
  sessions: readonly SessionRecord[],
  keyState: readonly KeyState[],
  months?: readonly string[],
): Promise<void> {
  const byMonth = new Map<string, SessionRecord[]>();
  for (const s of sessions) {
    const m = monthKey(s.startedAt);
    let arr = byMonth.get(m);
    if (!arr) byMonth.set(m, (arr = []));
    arr.push(s);
  }
  const targets = months ? months.filter((m) => byMonth.has(m)) : [...byMonth.keys()];
  const files: Record<string, { content: string }> = {};
  for (const m of targets) files[`sintype-${m}.gz.b64`] = { content: await packSessions(byMonth.get(m) as SessionRecord[]) };
  files[META_FILE] = {
    content: JSON.stringify({ format: 'sintype-gist', version: 1, updatedAt: new Date().toISOString(), keyState, months: [...byMonth.keys()].sort() }),
  };
  await gh(cfg.token, `/gists/${cfg.gistId}`, { method: 'PATCH', body: JSON.stringify({ files }) });
}

async function fileText(cfg: GistConfig, f: GistFile): Promise<string> {
  if (!f.truncated && f.content !== undefined) return f.content;
  if (!f.raw_url) throw new Error(`cannot read ${f.filename}`);
  const r = await fetch(f.raw_url);
  if (!r.ok) throw new Error(`GitHub ${r.status} reading ${f.filename}`);
  void cfg;
  return r.text();
}

/** Downloads every backed-up session and the key states. */
export async function restore(cfg: GistConfig): Promise<{ sessions: SessionRecord[]; keyState: KeyState[] }> {
  const g = await gh<Gist>(cfg.token, `/gists/${cfg.gistId}`);
  const sessions: SessionRecord[] = [];
  let keyState: KeyState[] = [];
  for (const f of Object.values(g.files)) {
    if (MONTH_FILE.test(f.filename)) sessions.push(...(await unpackSessions(await fileText(cfg, f))));
    else if (f.filename === META_FILE) {
      const meta = JSON.parse(await fileText(cfg, f)) as { keyState?: KeyState[] };
      keyState = Array.isArray(meta.keyState) ? meta.keyState.filter((k) => typeof k.code === 'string' && typeof k.improving === 'boolean') : [];
    }
  }
  return { sessions, keyState };
}
