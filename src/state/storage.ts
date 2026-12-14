/**
 * Autosave to IndexedDB (via idb-keyval) plus session-file export/import.
 * Film never goes in here, only tags, stats and settings.
 */

import { createStore, del, get, set, type UseStore } from 'idb-keyval';
import { normalizeSession } from '../model/session';
import type { Session } from '../model/types';

export const MAX_SESSIONS = 20;

export interface SessionSummary {
  id: string;
  opponent: string;
  gameDate: string;
  updatedAt: string;
  tagCount: number;
  filmNames: string[];
}

const INDEX_KEY = 'index';
let db: UseStore | undefined;
const store = (): UseStore => (db ??= createStore('film-room', 'sessions'));

export function summarize(session: Session): SessionSummary {
  return {
    id: session.id,
    opponent: session.opponent,
    gameDate: session.gameDate,
    updatedAt: session.updatedAt,
    tagCount: session.tags.length,
    filmNames: [...new Set(session.films.map((f) => f.path.split('/')[0] ?? f.name))].slice(0, 3),
  };
}

export async function listSessions(): Promise<SessionSummary[]> {
  try {
    const index = (await get<SessionSummary[]>(INDEX_KEY, store())) ?? [];
    return [...index].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  } catch {
    return [];
  }
}

export async function loadSession(id: string): Promise<Session | undefined> {
  const raw = await get<Session>(`session:${id}`, store());
  return raw ? normalizeSession(raw) : undefined;
}

// Saves are queued so a fast run of taps can't write out of order.
let queue: Promise<unknown> = Promise.resolve();

export function saveSession(session: Session): Promise<void> {
  const job = queue.then(async () => {
    await set(`session:${session.id}`, session, store());
    const index = (await get<SessionSummary[]>(INDEX_KEY, store())) ?? [];
    const next = [summarize(session), ...index.filter((s) => s.id !== session.id)]
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    const keep = next.slice(0, MAX_SESSIONS);
    for (const old of next.slice(MAX_SESSIONS)) await del(`session:${old.id}`, store());
    await set(INDEX_KEY, keep, store());
  });
  queue = job.catch(() => undefined);
  return job;
}

export async function deleteSession(id: string): Promise<void> {
  const job = queue.then(async () => {
    await del(`session:${id}`, store());
    const index = (await get<SessionSummary[]>(INDEX_KEY, store())) ?? [];
    await set(INDEX_KEY, index.filter((s) => s.id !== id), store());
  });
  queue = job.catch(() => undefined);
  return job;
}

// ---------- files ----------

export function downloadText(fileName: string, text: string, type: string): void {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

export const SESSION_FILE_VERSION = 1;

export function sessionFileText(session: Session): string {
  return JSON.stringify({ app: 'film-room', version: SESSION_FILE_VERSION, session }, null, 2);
}

export class SessionFileError extends Error {
  override name = 'SessionFileError';
}

export function parseSessionFile(text: string): Session {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new SessionFileError("This isn't a session file from this app.");
  }
  const wrapped = data as { app?: string; session?: Partial<Session> };
  const raw = wrapped.app === 'film-room' ? wrapped.session : (data as Partial<Session>);
  if (!raw || typeof raw !== 'object' || !Array.isArray(raw.tags)) {
    throw new SessionFileError("This isn't a session file from this app.");
  }
  return normalizeSession(raw);
}
