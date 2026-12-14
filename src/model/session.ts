import { newId } from '../util/id';
import { DEFAULT_SETTINGS, type Session, type Tag } from './types';

export function createSession(init: Partial<Pick<Session, 'opponent' | 'gameDate'>> = {}): Session {
  const now = new Date().toISOString();
  return {
    id: newId(),
    opponent: init.opponent ?? '',
    gameDate: init.gameDate ?? '',
    createdAt: now,
    updatedAt: now,
    films: [],
    roster: [],
    stats: null,
    statsView: 'season',
    tags: [],
    checklist: {},
    settings: { ...DEFAULT_SETTINGS },
    plays: [],
    defenses: [],
    reportEdits: {},
  };
}

/** Fills in fields added after a session file was saved, so old files still open. */
export function normalizeSession(raw: Partial<Session> & { id?: string }): Session {
  const base = createSession();
  return {
    ...base,
    ...raw,
    id: raw.id || base.id,
    settings: { ...DEFAULT_SETTINGS, ...(raw.settings ?? {}) },
    tags: (raw.tags ?? []).map((t) => ({ ...t })),
    checklist: { ...(raw.checklist ?? {}) },
    reportEdits: { ...(raw.reportEdits ?? {}) },
  };
}

/** "Riverside Hawks 12/5" — used as the GAME column and in file names. */
export function gameLabel(session: Pick<Session, 'opponent' | 'gameDate'>): string {
  const parts: string[] = [];
  if (session.opponent.trim()) parts.push(session.opponent.trim());
  const m = /^\d{4}-(\d{2})-(\d{2})$/.exec(session.gameDate);
  if (m) parts.push(`${Number(m[1])}/${Number(m[2])}`);
  return parts.join(' ') || 'Game';
}

export function nextTagNumber(tags: readonly Tag[]): number {
  return tags.reduce((max, t) => Math.max(max, t.num), 0) + 1;
}

/** Possession counts by side, for summaries. */
export function tagCounts(tags: readonly Tag[]): { total: number; offense: number; defense: number } {
  const offense = tags.filter((t) => t.side === 'O').length;
  return { total: tags.length, offense, defense: tags.length - offense };
}

export function fileSafe(name: string): string {
  return name.replace(/[\\/:*?"<>|]+/g, '-').replace(/\s+/g, ' ').trim() || 'film-room';
}
