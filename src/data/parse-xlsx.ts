/** Reads .xlsx spreadsheets without a library: it's a ZIP of XML files. */

import { openZipEntry, readZipEntries, type ZipEntry } from '../film/zip';
import { parseXml, textOf, walk, type XmlNode } from './xml-text';

export interface Sheet {
  name: string;
  rows: string[][];
}

function columnIndex(ref: string): number {
  const letters = /^[A-Z]+/i.exec(ref)?.[0].toUpperCase() ?? 'A';
  let n = 0;
  for (const ch of letters) n = n * 26 + (ch.charCodeAt(0) - 64);
  return n - 1;
}

function child(node: XmlNode, name: string): XmlNode | undefined {
  return node.children.find((c) => c.name === name);
}

function sharedStrings(xml: string | undefined): string[] {
  if (!xml) return [];
  const root = parseXml(xml);
  const sst = [...walk(root)].find((n) => n.name === 'sst');
  if (!sst) return [];
  // Rich text has several <t>s inside <r>s; phonetic hints (<rPh>) are skipped.
  const strip = (n: XmlNode): string =>
    n.name === 'rPh' ? '' : n.name === 't' ? textOf(n) : n.children.map(strip).join('');
  return sst.children.filter((c) => c.name === 'si').map(strip);
}

function formatNumber(raw: string): string {
  const n = Number(raw);
  if (!Number.isFinite(n)) return raw;
  // Excel stores 0.1 + 0.2 style floats; round away binary noise.
  return String(Math.round(n * 1e9) / 1e9);
}

function readSheet(xml: string, strings: string[]): string[][] {
  const root = parseXml(xml);
  const data = [...walk(root)].find((n) => n.name === 'sheetData');
  const rows: string[][] = [];
  if (!data) return rows;
  let nextRow = 0;
  for (const rowNode of data.children) {
    if (rowNode.name !== 'row') continue;
    const r = rowNode.attrs.r ? Number(rowNode.attrs.r) - 1 : nextRow;
    nextRow = r + 1;
    const row: string[] = [];
    let nextCol = 0;
    for (const c of rowNode.children) {
      if (c.name !== 'c') continue;
      const col = c.attrs.r ? columnIndex(c.attrs.r) : nextCol;
      nextCol = col + 1;
      const type = c.attrs.t ?? 'n';
      const v = child(c, 'v');
      let value = '';
      if (type === 's') value = strings[Number(v ? textOf(v) : -1)] ?? '';
      else if (type === 'inlineStr') value = (child(c, 'is') && textOf(child(c, 'is')!)) || '';
      else if (type === 'b') value = v && textOf(v) === '1' ? 'TRUE' : 'FALSE';
      else if (type === 'str' || type === 'e') value = v ? textOf(v) : '';
      else value = v ? formatNumber(textOf(v)) : '';
      while (row.length < col) row.push('');
      row[col] = value.trim();
    }
    rows[r] = row;
  }
  return Array.from(rows, (row) => row ?? []).filter((row) => row.some((cell) => cell !== ''));
}

/** Every sheet in the workbook, in tab order. */
export async function parseXlsx(file: Blob): Promise<Sheet[]> {
  const entries = await readZipEntries(file);
  const byName = new Map<string, ZipEntry>(entries.map((e) => [e.name.replace(/^\//, ''), e]));
  const read = async (path: string): Promise<string | undefined> => {
    const entry = byName.get(path);
    return entry ? (await openZipEntry(file, entry)).text() : undefined;
  };

  const strings = sharedStrings(await read('xl/sharedStrings.xml'));
  const workbook = await read('xl/workbook.xml');
  const rels = await read('xl/_rels/workbook.xml.rels');

  const targets = new Map<string, string>();
  if (rels) {
    for (const rel of walk(parseXml(rels))) {
      if (rel.name === 'Relationship' && rel.attrs.Id && rel.attrs.Target) {
        const target = rel.attrs.Target.replace(/^\/?xl\//, '').replace(/^\//, '');
        targets.set(rel.attrs.Id, `xl/${target}`);
      }
    }
  }

  const sheets: { name: string; path: string }[] = [];
  if (workbook) {
    for (const node of walk(parseXml(workbook))) {
      if (node.name !== 'sheet') continue;
      const path = targets.get(node.attrs.id ?? '');
      if (path) sheets.push({ name: node.attrs.name ?? `Sheet ${sheets.length + 1}`, path });
    }
  }
  if (sheets.length === 0) {
    // No workbook info: fall back to sheet files in number order.
    for (const name of [...byName.keys()].filter((n) => /^xl\/worksheets\/sheet\d+\.xml$/.test(n)).sort((a, b) => a.localeCompare(b, undefined, { numeric: true }))) {
      sheets.push({ name: `Sheet ${sheets.length + 1}`, path: name });
    }
  }

  const out: Sheet[] = [];
  for (const sheet of sheets) {
    const xml = await read(sheet.path);
    if (xml) out.push({ name: sheet.name, rows: readSheet(xml, strings) });
  }
  return out;
}
