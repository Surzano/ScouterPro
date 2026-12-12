import { deflateRawSync } from 'node:zlib';

export interface TestEntry {
  name: string;
  data: Uint8Array | string;
  deflate?: boolean;
}

export interface BuildOptions {
  /** Write ZIP64 records even though the archive is small. */
  zip64?: boolean;
  comment?: string;
  /** Padding in each local header's extra field, to differ from the central directory. */
  localExtra?: number;
}

const enc = new TextEncoder();

class Writer {
  bytes: number[] = [];
  get length(): number { return this.bytes.length; }
  u16(v: number): void { this.bytes.push(v & 0xff, (v >>> 8) & 0xff); }
  u32(v: number): void { this.u16(v & 0xffff); this.u16((v >>> 16) & 0xffff); }
  u64(v: number): void { this.u32(v % 2 ** 32); this.u32(Math.floor(v / 2 ** 32)); }
  raw(data: Uint8Array): void { for (const b of data) this.bytes.push(b); }
}

/** Builds a ZIP in memory (CRCs are left as 0; the reader doesn't check them). */
export function buildZip(entries: TestEntry[], options: BuildOptions = {}): Uint8Array<ArrayBuffer> {
  const out = new Writer();
  const central = new Writer();
  const max32 = 0xffffffff;
  const localExtra = options.localExtra ?? 0;

  for (const entry of entries) {
    const name = enc.encode(entry.name);
    const data = typeof entry.data === 'string' ? enc.encode(entry.data) : entry.data;
    const stored = entry.deflate ? new Uint8Array(deflateRawSync(data)) : data;
    const method = entry.deflate ? 8 : 0;
    const offset = out.length;

    out.u32(0x04034b50); out.u16(20); out.u16(0x0800); out.u16(method); out.u16(0); out.u16(0);
    out.u32(0); out.u32(stored.length); out.u32(data.length);
    out.u16(name.length); out.u16(localExtra);
    out.raw(name); out.raw(new Uint8Array(localExtra)); out.raw(stored);

    central.u32(0x02014b50); central.u16(45); central.u16(20); central.u16(0x0800); central.u16(method);
    central.u16(0); central.u16(0); central.u32(0);
    central.u32(options.zip64 ? max32 : stored.length);
    central.u32(options.zip64 ? max32 : data.length);
    central.u16(name.length); central.u16(options.zip64 ? 28 : 0); central.u16(0);
    central.u16(0); central.u16(0); central.u32(0);
    central.u32(options.zip64 ? max32 : offset);
    central.raw(name);
    if (options.zip64) {
      central.u16(0x0001); central.u16(24);
      central.u64(data.length); central.u64(stored.length); central.u64(offset);
    }
  }

  const cdOffset = out.length;
  out.raw(new Uint8Array(central.bytes));
  const cdSize = out.length - cdOffset;

  if (options.zip64) {
    const recordAt = out.length;
    out.u32(0x06064b50); out.u64(44); out.u16(45); out.u16(45); out.u32(0); out.u32(0);
    out.u64(entries.length); out.u64(entries.length); out.u64(cdSize); out.u64(cdOffset);
    out.u32(0x07064b50); out.u32(0); out.u64(recordAt); out.u32(1);
  }

  const comment = enc.encode(options.comment ?? '');
  out.u32(0x06054b50); out.u16(0); out.u16(0);
  out.u16(options.zip64 ? 0xffff : entries.length);
  out.u16(options.zip64 ? 0xffff : entries.length);
  out.u32(options.zip64 ? max32 : cdSize);
  out.u32(options.zip64 ? max32 : cdOffset);
  out.u16(comment.length); out.raw(comment);

  return new Uint8Array(out.bytes);
}

export function zipFile(name: string, entries: TestEntry[], options?: BuildOptions): File {
  return new File([buildZip(entries, options)], name, { type: 'application/zip' });
}
