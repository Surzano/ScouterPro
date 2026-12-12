/**
 * Minimal read-only ZIP reader that works on a File/Blob without unzipping it.
 *
 * Only the central directory is read up front; an entry's bytes are read when
 * it's opened. Stored entries (the usual case for video — it's already
 * compressed) are returned as a zero-copy `Blob.slice`. Deflated entries are
 * inflated with the browser's `DecompressionStream`. ZIP64 is supported so
 * full-game downloads larger than 4 GB open too.
 */

export interface ZipEntry {
  /** Full path inside the archive, e.g. "Game/clip_001.mp4". */
  name: string;
  /** 0 = stored, 8 = deflated. */
  method: number;
  compressedSize: number;
  size: number;
  localHeaderOffset: number;
}

export class ZipError extends Error {
  override name = 'ZipError';
}

const SIG_EOCD = 0x06054b50;
const SIG_ZIP64_LOCATOR = 0x07064b50;
const SIG_ZIP64_EOCD = 0x06064b50;
const SIG_CENTRAL = 0x02014b50;
const SIG_LOCAL = 0x04034b50;

const EOCD_SIZE = 22;
const MAX_COMMENT = 0xffff;
const U16_MAX = 0xffff;
const U32_MAX = 0xffffffff;

export const METHOD_STORED = 0;
export const METHOD_DEFLATED = 8;

async function readView(blob: Blob, start: number, end: number): Promise<DataView> {
  const buf = await blob.slice(start, end).arrayBuffer();
  return new DataView(buf);
}

function u64(view: DataView, offset: number): number {
  const value = view.getBigUint64(offset, true);
  if (value > BigInt(Number.MAX_SAFE_INTEGER)) throw new ZipError('ZIP entry is too large.');
  return Number(value);
}

interface Directory {
  offset: number;
  size: number;
  count: number;
}

async function findDirectory(blob: Blob): Promise<Directory> {
  if (blob.size < EOCD_SIZE) throw new ZipError('This file is not a ZIP file.');

  // The end-of-central-directory record sits at the very end, after an optional comment.
  const tailStart = Math.max(0, blob.size - EOCD_SIZE - MAX_COMMENT);
  const tail = await readView(blob, tailStart, blob.size);
  let eocd = -1;
  for (let i = tail.byteLength - EOCD_SIZE; i >= 0; i--) {
    if (tail.getUint32(i, true) === SIG_EOCD) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) throw new ZipError('This file is not a ZIP file, or it is damaged.');

  let count = tail.getUint16(eocd + 10, true);
  let size = tail.getUint32(eocd + 12, true);
  let offset = tail.getUint32(eocd + 16, true);

  if (count === U16_MAX || size === U32_MAX || offset === U32_MAX) {
    const locatorAt = tailStart + eocd - 20;
    if (locatorAt < 0) throw new ZipError('This ZIP file is damaged.');
    const locator = await readView(blob, locatorAt, locatorAt + 20);
    if (locator.getUint32(0, true) !== SIG_ZIP64_LOCATOR) throw new ZipError('This ZIP file is damaged.');
    const recordAt = u64(locator, 8);
    const record = await readView(blob, recordAt, recordAt + 56);
    if (record.getUint32(0, true) !== SIG_ZIP64_EOCD) throw new ZipError('This ZIP file is damaged.');
    count = u64(record, 32);
    size = u64(record, 40);
    offset = u64(record, 48);
  }

  if (offset + size > blob.size) throw new ZipError('This ZIP file is incomplete. Try downloading it again.');
  return { offset, size, count };
}

/** Lists the file entries in a ZIP (directories are skipped). */
export async function readZipEntries(blob: Blob): Promise<ZipEntry[]> {
  const dir = await findDirectory(blob);
  const view = await readView(blob, dir.offset, dir.offset + dir.size);
  const utf8 = new TextDecoder('utf-8');
  const entries: ZipEntry[] = [];

  let p = 0;
  for (let i = 0; i < dir.count; i++) {
    if (p + 46 > view.byteLength || view.getUint32(p, true) !== SIG_CENTRAL) {
      throw new ZipError('This ZIP file is damaged.');
    }
    const method = view.getUint16(p + 10, true);
    let compressedSize = view.getUint32(p + 20, true);
    let size = view.getUint32(p + 24, true);
    const nameLen = view.getUint16(p + 28, true);
    const extraLen = view.getUint16(p + 30, true);
    const commentLen = view.getUint16(p + 32, true);
    let localHeaderOffset = view.getUint32(p + 42, true);

    const name = utf8.decode(new Uint8Array(view.buffer, view.byteOffset + p + 46, nameLen));

    // ZIP64 extra field: only the values that overflowed are present, in this order.
    let e = p + 46 + nameLen;
    const extraEnd = e + extraLen;
    while (e + 4 <= extraEnd) {
      const id = view.getUint16(e, true);
      const len = view.getUint16(e + 2, true);
      if (id === 0x0001) {
        let q = e + 4;
        if (size === U32_MAX) { size = u64(view, q); q += 8; }
        if (compressedSize === U32_MAX) { compressedSize = u64(view, q); q += 8; }
        if (localHeaderOffset === U32_MAX) { localHeaderOffset = u64(view, q); }
      }
      e += 4 + len;
    }

    if (!name.endsWith('/')) entries.push({ name, method, compressedSize, size, localHeaderOffset });
    p = extraEnd + commentLen;
  }
  return entries;
}

/** Returns the uncompressed contents of one entry. */
export async function openZipEntry(blob: Blob, entry: ZipEntry, type = ''): Promise<Blob> {
  const header = await readView(blob, entry.localHeaderOffset, entry.localHeaderOffset + 30);
  if (header.getUint32(0, true) !== SIG_LOCAL) throw new ZipError('This ZIP file is damaged.');
  // The local header's name/extra lengths can differ from the central directory's.
  const dataStart = entry.localHeaderOffset + 30 + header.getUint16(26, true) + header.getUint16(28, true);
  const raw = blob.slice(dataStart, dataStart + entry.compressedSize, type);

  if (entry.method === METHOD_STORED) return raw;
  if (entry.method === METHOD_DEFLATED) {
    const stream = raw.stream().pipeThrough(new DecompressionStream('deflate-raw'));
    const data = await new Response(stream).blob();
    return type ? new Blob([data], { type }) : data;
  }
  throw new ZipError(`"${entry.name}" uses a kind of compression this app can't open.`);
}
