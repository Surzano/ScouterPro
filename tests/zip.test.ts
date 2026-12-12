import { describe, expect, it } from 'vitest';
import { openZipEntry, readZipEntries, ZipError } from '../src/film/zip';
import { buildZip } from './helpers/zip-builder';

const text = async (blob: Blob): Promise<string> => blob.text();
const blobOf = (bytes: Uint8Array<ArrayBuffer>): Blob => new Blob([bytes]);

describe('readZipEntries / openZipEntry', () => {
  it('reads stored and deflated entries', async () => {
    const zip = blobOf(buildZip([
      { name: 'a.mp4', data: 'stored contents' },
      { name: 'b.mp4', data: 'deflated '.repeat(200), deflate: true },
    ]));
    const entries = await readZipEntries(zip);
    expect(entries.map((e) => e.name)).toEqual(['a.mp4', 'b.mp4']);
    expect(await text(await openZipEntry(zip, entries[0]!))).toBe('stored contents');
    expect(await text(await openZipEntry(zip, entries[1]!))).toBe('deflated '.repeat(200));
  });

  it('sets the requested content type', async () => {
    const zip = blobOf(buildZip([{ name: 'a.mp4', data: 'x' }, { name: 'b.mp4', data: 'yy', deflate: true }]));
    const [a, b] = await readZipEntries(zip);
    expect((await openZipEntry(zip, a!, 'video/mp4')).type).toBe('video/mp4');
    expect((await openZipEntry(zip, b!, 'video/mp4')).type).toBe('video/mp4');
  });

  it('skips directory entries and keeps folder paths', async () => {
    const zip = blobOf(buildZip([{ name: 'Game/', data: '' }, { name: 'Game/clip 1.mp4', data: 'x' }]));
    expect((await readZipEntries(zip)).map((e) => e.name)).toEqual(['Game/clip 1.mp4']);
  });

  it('handles an archive comment and local headers with different extra fields', async () => {
    const zip = blobOf(buildZip([{ name: 'a.mp4', data: 'hello' }], { comment: 'Downloaded from Hudl', localExtra: 12 }));
    const [entry] = await readZipEntries(zip);
    expect(await text(await openZipEntry(zip, entry!))).toBe('hello');
  });

  it('reads ZIP64 archives (full-game downloads over 4 GB)', async () => {
    const zip = blobOf(buildZip([
      { name: 'clip_1.mp4', data: 'one' },
      { name: 'clip_2.mp4', data: 'two two', deflate: true },
    ], { zip64: true }));
    const entries = await readZipEntries(zip);
    expect(entries.map((e) => [e.name, e.size])).toEqual([['clip_1.mp4', 3], ['clip_2.mp4', 7]]);
    expect(await text(await openZipEntry(zip, entries[1]!))).toBe('two two');
  });

  it('decodes UTF-8 names', async () => {
    const zip = blobOf(buildZip([{ name: 'Défense – 1.mp4', data: 'x' }]));
    expect((await readZipEntries(zip))[0]?.name).toBe('Défense – 1.mp4');
  });

  it('rejects files that are not ZIPs with a plain message', async () => {
    await expect(readZipEntries(new Blob(['not a zip at all, just some text here']))).rejects.toThrow(ZipError);
    await expect(readZipEntries(new Blob(['tiny']))).rejects.toThrow('not a ZIP');
  });

  it('rejects a truncated download', async () => {
    const full = buildZip([{ name: 'a.mp4', data: 'x'.repeat(500) }]);
    // Drop bytes from the middle so the directory points past the end.
    const cut = new Uint8Array([...full.slice(0, 100), ...full.slice(400)]);
    await expect(readZipEntries(blobOf(cut))).rejects.toThrow(ZipError);
  });
});
