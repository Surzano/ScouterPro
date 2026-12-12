import { openZipEntry, readZipEntries, ZipError } from './zip';

/** One playable video: a file on disk or an entry inside a ZIP. */
export interface Clip {
  /** File name without folders, shown to the coach. */
  name: string;
  /** Path used for ordering and for matching a saved session to its film. */
  path: string;
  size: number;
  open(): Promise<Blob>;
}

export interface FilmLoadResult {
  clips: Clip[];
  /** Plain-English problems worth showing, e.g. a damaged ZIP. */
  problems: string[];
}

const VIDEO_TYPES: Record<string, string> = {
  mp4: 'video/mp4',
  m4v: 'video/mp4',
  mov: 'video/quicktime',
};

export const FILM_ACCEPT = '.mp4,.mov,.m4v,.zip,video/mp4,video/quicktime,application/zip';

const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });

/** Orders "clip 2" before "clip 10". */
export function naturalCompare(a: string, b: string): number {
  return collator.compare(a, b);
}

function extension(name: string): string {
  const dot = name.lastIndexOf('.');
  return dot < 0 ? '' : name.slice(dot + 1).toLowerCase();
}

function baseName(path: string): string {
  return path.slice(path.lastIndexOf('/') + 1);
}

/** macOS adds "._name" resource files and "__MACOSX/" folders; they're never real clips. */
function isJunk(path: string): boolean {
  return path.startsWith('__MACOSX/') || path.includes('/__MACOSX/') || baseName(path).startsWith('.');
}

export function videoType(name: string): string | undefined {
  return VIDEO_TYPES[extension(name)];
}

export function isVideoName(name: string): boolean {
  return videoType(name) !== undefined && !isJunk(name);
}

export function isZipName(name: string): boolean {
  return extension(name) === 'zip' && !isJunk(name);
}

function filePath(file: File): string {
  return file.webkitRelativePath || file.name;
}

function clipFromFile(file: File): Clip {
  return { name: file.name, path: filePath(file), size: file.size, open: async () => file };
}

export async function clipsFromZip(zip: File): Promise<Clip[]> {
  const entries = await readZipEntries(zip);
  return entries
    .filter((entry) => isVideoName(entry.name))
    .map((entry) => ({
      name: baseName(entry.name),
      path: `${zip.name}/${entry.name}`,
      size: entry.size,
      open: () => openZipEntry(zip, entry, videoType(entry.name)),
    }));
}

/**
 * Turns whatever the coach picked (one video, many videos, a folder, a ZIP)
 * into a playlist in natural filename order.
 */
export async function loadFilm(files: Iterable<File>): Promise<FilmLoadResult> {
  const clips: Clip[] = [];
  const problems: string[] = [];
  let ignored = 0;

  for (const file of files) {
    const path = filePath(file);
    if (isVideoName(path)) {
      clips.push(clipFromFile(file));
    } else if (isZipName(path)) {
      try {
        const inside = await clipsFromZip(file);
        if (inside.length === 0) problems.push(`"${file.name}" doesn't have any videos inside.`);
        clips.push(...inside);
      } catch (err) {
        const why = err instanceof ZipError ? err.message : 'It could not be read.';
        problems.push(`Couldn't open "${file.name}". ${why}`);
      }
    } else if (!isJunk(path)) {
      ignored++;
    }
  }

  if (clips.length === 0 && problems.length === 0) {
    problems.push(
      ignored > 0
        ? 'No game film found. Pick an MP4, MOV or M4V video, or the ZIP downloaded from Hudl.'
        : 'No files were picked.',
    );
  }

  clips.sort((a, b) => naturalCompare(a.path, b.path));
  return { clips, problems };
}
