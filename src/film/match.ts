import type { FilmRef } from '../model/types';
import type { Clip } from './sources';

export type FilmMatch =
  | { status: 'new' }
  | { status: 'match' }
  | { status: 'size-mismatch'; message: string }
  | { status: 'different'; message: string };

export function filmRefs(clips: readonly Clip[]): FilmRef[] {
  return clips.map((c) => ({ path: c.path, name: c.name, size: c.size }));
}

/** What the coach opened last time, in words: "Riverside vs Central.mp4" or "Riverside.zip (112 clips)". */
export function describeFilm(films: readonly FilmRef[]): string {
  if (films.length === 0) return '';
  if (films.length === 1) return films[0]!.name;
  const top = films[0]!.path.split('/')[0] ?? '';
  const sameTop = top && films.every((f) => f.path.startsWith(`${top}/`));
  return `${sameTop ? top : films[0]!.name} (${films.length} clips)`;
}

/**
 * Compares newly opened film with the film a saved session was tagged on.
 * Browsers can't reopen files by themselves, so the coach picks the file again
 * and we match by name + size.
 */
export function matchFilm(saved: readonly FilmRef[], clips: readonly Clip[]): FilmMatch {
  if (saved.length === 0) return { status: 'new' };
  const byPath = new Map(clips.map((c) => [c.path, c]));
  const byName = new Map(clips.map((c) => [c.name, c]));
  let exact = 0;
  let sizeOff = 0;
  for (const ref of saved) {
    const clip = byPath.get(ref.path) ?? byName.get(ref.name);
    if (!clip) continue;
    if (clip.size === ref.size) exact++;
    else sizeOff++;
  }
  if (exact === saved.length) return { status: 'match' };
  if (exact + sizeOff === saved.length) {
    return {
      status: 'size-mismatch',
      message: "This film has the same name as last time but a different size. If it's the same game, keep going. Tags might be a little off.",
    };
  }
  if (exact + sizeOff > 0) {
    return { status: 'size-mismatch', message: `Some clips from last time are missing (found ${exact + sizeOff} of ${saved.length}). Tags on the missing clips can't be played.` };
  }
  return {
    status: 'different',
    message: `This isn't the film you tagged before (${describeFilm(saved)}). Your tags will point to the wrong spots.`,
  };
}

/** Index of the clip a tag was made on, matching by path then by file name. */
export function clipIndexFor(clips: readonly Clip[], film: string): number {
  const byPath = clips.findIndex((c) => c.path === film);
  if (byPath >= 0) return byPath;
  const name = film.slice(film.lastIndexOf('/') + 1);
  return clips.findIndex((c) => c.name === name);
}
