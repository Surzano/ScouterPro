import { describe, expect, it } from 'vitest';
import { clipIndexFor, describeFilm, matchFilm } from '../src/film/match';
import type { Clip } from '../src/film/sources';
import { createSession, gameLabel, nextTagNumber } from '../src/model/session';
import { SessionController } from '../src/state/session-controller';
import { parseSessionFile, sessionFileText, SessionFileError } from '../src/state/storage';
import { tag } from './helpers/fixtures';

const clip = (path: string, size: number): Clip => ({ name: path.split('/').pop()!, path, size, open: async () => new Blob() });

describe('session controller', () => {
  it('undo takes back the last change and says what it was', () => {
    const c = new SessionController(createSession(), { persist: false });
    c.update((s) => ({ tags: [...s.tags, tag({ num: 1 })] }), 'tag #1');
    c.update((s) => ({ tags: [...s.tags, tag({ num: 2 })] }), 'tag #2');
    c.update(() => ({ opponent: 'Riverside' }));
    expect(c.nextUndoLabel()).toBe('tag #2');
    expect(c.undo()).toBe('tag #2');
    expect(c.session.tags.map((t) => t.num)).toEqual([1]);
    expect(c.undo()).toBe('tag #1');
    expect(c.undo()).toBeUndefined();
    expect(c.canUndo()).toBe(false);
  });

  it('loading a session clears undo', () => {
    const c = new SessionController(createSession(), { persist: false });
    c.update(() => ({ opponent: 'A' }), 'x');
    c.load(createSession({ opponent: 'B' }));
    expect(c.canUndo()).toBe(false);
    expect(c.session.opponent).toBe('B');
  });
});

describe('session helpers', () => {
  it('labels games and numbers possessions', () => {
    expect(gameLabel({ opponent: 'Riverside Hawks', gameDate: '2026-12-05' })).toBe('Riverside Hawks 12/5');
    expect(gameLabel({ opponent: '', gameDate: '' })).toBe('Game');
    expect(nextTagNumber([tag({ num: 4 }), tag({ num: 9 })])).toBe(10);
    expect(nextTagNumber([])).toBe(1);
  });

  it('session files round-trip and old files gain new fields', () => {
    const s = { ...createSession({ opponent: 'Riverside' }), tags: [tag({ num: 1 })] };
    const back = parseSessionFile(sessionFileText(s));
    expect(back).toEqual(s);
    const old = parseSessionFile(JSON.stringify({ id: 'abc', opponent: 'X', tags: [] }));
    expect(old.settings).toEqual({ autoPause: true, cutBefore: 10, cutAfter: 3 });
    expect(() => parseSessionFile('not json')).toThrow(SessionFileError);
    expect(() => parseSessionFile('{"hello":1}')).toThrow(SessionFileError);
  });
});

describe('re-opening film', () => {
  const saved = [{ path: 'Riverside.zip/clip_1.mp4', name: 'clip_1.mp4', size: 100 }, { path: 'Riverside.zip/clip_2.mp4', name: 'clip_2.mp4', size: 200 }];

  it('matches by name and size', () => {
    expect(matchFilm([], [clip('a.mp4', 1)]).status).toBe('new');
    expect(matchFilm(saved, [clip('Riverside.zip/clip_1.mp4', 100), clip('Riverside.zip/clip_2.mp4', 200)]).status).toBe('match');
    expect(matchFilm(saved, [clip('Riverside.zip/clip_1.mp4', 101), clip('Riverside.zip/clip_2.mp4', 200)]).status).toBe('size-mismatch');
    expect(matchFilm(saved, [clip('other.mp4', 5)])).toMatchObject({ status: 'different', message: expect.stringContaining('Riverside.zip (2 clips)') });
  });

  it('finds a tag\'s clip by path, then by file name', () => {
    const clips = [clip('Folder/clip_1.mp4', 1), clip('Folder/clip_2.mp4', 2)];
    expect(clipIndexFor(clips, 'Folder/clip_2.mp4')).toBe(1);
    expect(clipIndexFor(clips, 'Riverside.zip/clip_2.mp4')).toBe(1);
    expect(clipIndexFor(clips, 'nope.mp4')).toBe(-1);
    expect(describeFilm([{ path: 'game.mp4', name: 'game.mp4', size: 1 }])).toBe('game.mp4');
  });
});
