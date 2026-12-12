import { describe, expect, it } from 'vitest';
import { isVideoName, loadFilm, naturalCompare } from '../src/film/sources';
import { zipFile } from './helpers/zip-builder';

function file(path: string, body = 'x'): File {
  const name = path.slice(path.lastIndexOf('/') + 1);
  const f = new File([body], name);
  if (path.includes('/')) Object.defineProperty(f, 'webkitRelativePath', { value: path });
  return f;
}

describe('naturalCompare', () => {
  it('puts clip 2 before clip 10', () => {
    const names = ['clip 10.mp4', 'clip 2.mp4', 'Clip 1.mp4', 'clip_100.mp4', 'clip_11.mp4'];
    expect([...names].sort(naturalCompare)).toEqual(['Clip 1.mp4', 'clip 2.mp4', 'clip 10.mp4', 'clip_11.mp4', 'clip_100.mp4']);
  });
});

describe('isVideoName', () => {
  it('accepts mp4, mov and m4v in any case', () => {
    expect(['a.mp4', 'b.MOV', 'c.m4v'].every(isVideoName)).toBe(true);
  });
  it('rejects other files and macOS junk', () => {
    expect(['a.txt', 'a.zip', 'mp4', '._a.mp4', '__MACOSX/a.mp4', 'Game/.hidden.mp4'].some(isVideoName)).toBe(false);
  });
});

describe('loadFilm', () => {
  it('builds a playlist from a folder in natural order, ignoring other files', async () => {
    const { clips, problems } = await loadFilm([
      file('Game/clip_10.mp4'), file('Game/clip_2.mp4'), file('Game/notes.txt'), file('Game/.DS_Store'), file('Game/clip_1.mov'),
    ]);
    expect(clips.map((c) => c.name)).toEqual(['clip_1.mov', 'clip_2.mp4', 'clip_10.mp4']);
    expect(problems).toEqual([]);
  });

  it('opens a single video', async () => {
    const { clips } = await loadFilm([file('Riverside vs Central.mp4', 'video-bytes')]);
    expect(clips).toHaveLength(1);
    expect(clips[0]?.size).toBe(11);
    expect(await (await clips[0]!.open()).text()).toBe('video-bytes');
  });

  it('opens the clips inside a ZIP without unzipping', async () => {
    const zip = zipFile('Riverside.zip', [
      { name: 'Riverside/clip 10.mp4', data: 'ten' },
      { name: 'Riverside/clip 9.mp4', data: 'nine', deflate: true },
      { name: '__MACOSX/Riverside/._clip 9.mp4', data: 'junk' },
      { name: 'Riverside/readme.txt', data: 'hi' },
    ]);
    const { clips, problems } = await loadFilm([zip]);
    expect(problems).toEqual([]);
    expect(clips.map((c) => c.name)).toEqual(['clip 9.mp4', 'clip 10.mp4']);
    const blob = await clips[0]!.open();
    expect(await blob.text()).toBe('nine');
    expect(blob.type).toBe('video/mp4');
  });

  it('explains a damaged ZIP and still opens the other films', async () => {
    const bad = new File(['this is not really a zip'], 'broken.zip');
    const { clips, problems } = await loadFilm([bad, file('good.mp4')]);
    expect(clips.map((c) => c.name)).toEqual(['good.mp4']);
    expect(problems[0]).toMatch(/Couldn't open "broken.zip"/);
  });

  it('explains a ZIP with no videos', async () => {
    const { problems } = await loadFilm([zipFile('stats.zip', [{ name: 'box.csv', data: 'a,b' }])]);
    expect(problems).toEqual(['"stats.zip" doesn\'t have any videos inside.']);
  });

  it('explains when nothing playable was picked', async () => {
    const { clips, problems } = await loadFilm([file('box score.xlsx')]);
    expect(clips).toEqual([]);
    expect(problems[0]).toMatch(/No game film found/);
  });
});
